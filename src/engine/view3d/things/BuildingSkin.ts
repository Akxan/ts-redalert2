import * as THREE from 'three';
import { AnimationType } from '@/engine/renderable/entity/building/AnimationType';
import { DamageType } from '@/engine/renderable/entity/building/DamageType';
import { FactoryStatus } from '@/game/gameobject/trait/FactoryTrait';
import { BoxIntersectObject3D } from '@/engine/renderable/entity/BoxIntersectObject3D';
import { Coords } from '@/game/Coords';
import type { Outfit } from '../garrison/Outfit';
import type { Figure } from '../model/Figure';
import type { ModelDef } from '../model/ModelPack';
import type { Cover } from './Cover';
import { hash } from './hash';
import { Wear } from './look';
import { FigureSkin, type Moment, type Wardrobe } from './Skin';
import { TickValue } from './TickValue';
const DEGREE = Math.PI / 180;
/** Moves only while the building works. */
const WORK = /^(cutter|conveyor|pour|spark|field|mixer|saw)/;
/** Doors open for what comes out, lids for what flies out. Gates are opened by nobody in this game. */
const DOOR = /^(GAWEAP|NAWEAP)_/;
const LID = /^NAMISL_/;
const GATE = /^(G|N)AGATE/;
const DOOR_TIME = 0.9;
const LID_TIME = 2.2;
/** Moves without power as well. */
const FREE = /^(flag|cups|exhaust)/;
const TURRET = /^turret\d?$/;
/** Sandbags and boards that soldiers put into the windows when they move in. */
const GARRISON = 'garrison';
/** Seconds in which most of the way to the next picture of the construction is done. */
const RISING = 9;
/** Buildings of the map have stood there for a long time. */
const OLD = 2600;
/** Houses the model packs have for buildings nobody has built a model of. */
const LARGEST_HOUSE = 5;
const HOUSES = 3;
const LAMPS = [['lamp', 420, 0xffc070, 0.8], ['beacon', 260, 0xff5030, 0.5], ['window', 210, 0xffd9a0, 0.4]] as const;
const MOST_LAMPS = 5;
const place = new THREE.Vector3();
export class BuildingSkin extends FigureSkin {
    /** What people have done to it. */
    outfit?: Outfit;
    private outfitVersion = -1;
    private readonly wear: Wear;
    private readonly cover: Cover;
    private readonly aim = new TickValue(360);
    private readonly image: string;
    private readonly house?: string;
    private readonly picked: THREE.Object3D;
    private pictureTargets?: unknown;
    private built = 0;
    private door = 0;
    private lid = 0;
    private isPosed = false;
    /** Are there soldiers in it who one can see? */
    private isManned = false;
    /** @param unit Building of the match, @param drawn its renderable */
    constructor(wardrobe: Wardrobe, private readonly unit: any, private readonly drawn: any) {
        super(wardrobe);
        const { width, height } = unit.getFoundation(), { tile } = unit;
        this.image = unit.art.imageName.toUpperCase();
        if (width <= LARGEST_HOUSE && height <= LARGEST_HOUSE && !unit.wallTrait) {
            this.house = `HOUSE_${width}x${height}_${1 + Math.floor(hash(tile.rx, tile.ry) * HOUSES)}`;
        }
        this.wear = new Wear(unit.owner.isNeutral ? OLD * (0.5 + hash(tile.ry, tile.rx)) : 0);
        // What somebody builds is clean at first, and rooms that are heated melt some of the snow above them.
        this.cover = wardrobe.expose(unit, unit.owner.isNeutral || wardrobe.isBeginning, unit.owner.isNeutral ? 1 : 0.8 + hash(tile.rx, tile.ry, 5) * 0.14);
        this.picked = this.createTarget(width, height, Math.max(1, unit.art.height ?? 2));
    }
    override update(moment: Moment): void {
        const { figure, outfit } = this, model = outfit?.model ?? figure?.model.whole;
        if (figure && model && model !== figure.model && model.name === figure.model.name) {
            this.exchange(model);
            this.isPosed = false;
        }
        super.update(moment);
    }
    override dispose(): void {
        this.wardrobe.forget(this.unit, this.cover);
        super.dispose();
    }
    protected get color(): number {
        return this.unit.owner.color.asHex();
    }
    protected findName(): string | undefined {
        const { unit, wardrobe, image, house } = this;
        const name = unit.wallTrait ? `${image}_${unit.wallTrait.wallType & 15}` : image;
        return wardrobe.has(name) ? name : house && wardrobe.has(house) ? house : undefined;
    }
    protected showPicture(isShown: boolean): void {
        const { drawn } = this;
        drawn.spriteWrap.visible = isShown;
        const placeholder = drawn.placeholderObj?.get3DObject();
        if (placeholder) {
            placeholder.visible = isShown;
        }
        if (isShown) {
            this.picked.removeFromParent();
            drawn.intersectTarget = this.pictureTargets ?? drawn.intersectTarget;
            this.pictureTargets = undefined;
        }
        else {
            this.pictureTargets ??= drawn.intersectTarget;
            drawn.get3DObject().add(this.picked);
            drawn.intersectTarget = [this.picked];
        }
        this.isPosed = false;
    }
    protected dress(figure: Figure, moment: Moment): void {
        const { unit, drawn } = this, { model: { def } } = figure;
        const damage: DamageType = drawn.computeDamageType(unit.healthTrait.health);
        const isRuin = damage === DamageType.DESTROYED;
        figure.isVisible = drawn.get3DObject().visible && (!isRuin || !!def.states?.ruin);
        if (!figure.isVisible) {
            return;
        }
        figure.state = isRuin ? 'ruin' : damage !== DamageType.NORMAL ? 'damaged' : unit.garrisonTrait?.isOccupied() && !this.outfit ? 'occupied' : '';
        figure.opacity = unit.warpedOutTrait.isActive() || unit.cloakableTrait?.isCloaked() ? 0.5 : 1;
        figure.team = this.wardrobe.figures.team(this.color);
        figure.hasPower = drawn.powered && !isRuin && !this.outfit?.isDark;
        this.wear.update(figure, isRuin ? 30 : unit.healthTrait.health, moment, this.cover);
        drawn.poseObj.updateWorldMatrix(true, false);
        figure.place.setFromMatrixPosition(drawn.poseObj.matrixWorld);
        this.build(figure, moment.dt);
        this.cover.update(moment.dt, { isSheltered: this.built < 1, warmth: isRuin ? 0 : figure.state === 'damaged' ? 0.3 : figure.hasPower && !unit.owner.isNeutral ? 0.1 : 0 });
        this.cover.apply(figure);
        this.move(figure, moment, isRuin);
        this.light(figure, moment, isRuin);
    }
    /** Follows the pictures of the construction, but without their steps. */
    private build(figure: Figure, dt: number): void {
        const { currentAnimType, animObjects, animations } = this.drawn;
        let goal = 1;
        if (currentAnimType === AnimationType.BUILDUP || currentAnimType === AnimationType.UNBUILD) {
            const animation = animations.get(animObjects.get(currentAnimType)?.[0]);
            if (animation) {
                const { start, end } = animation.props, last = Math.max(1, end - start);
                goal = Math.min(1, Math.max(0, (animation.getCurrentFrame() - start + 1) / last));
                goal = currentAnimType === AnimationType.UNBUILD ? 1 - goal : goal;
            }
        }
        else if (!this.isPosed && this.built === 0) {
            this.built = 1;
        }
        this.built += (goal - this.built) * (1 - Math.exp(-dt * RISING));
        if (Math.abs(goal - this.built) < 0.004) {
            this.built = goal;
        }
        figure.built = this.built;
    }
    private move(figure: Figure, moment: Moment, isRuin: boolean): void {
        const { unit, drawn, outfit } = this, { model: { def, tops }, pose } = figure, { dt } = moment;
        const isDelivering = unit.factoryTrait?.status === FactoryStatus.Delivering;
        this.door = approach(this.door, isDelivering ? 1 : 0, dt / DOOR_TIME);
        this.lid = approach(this.lid, drawn.lastSuperWeaponAlmostCharged ? 1 : 0, dt / LID_TIME);
        const isManned = !isRuin && !outfit && !!unit.garrisonTrait?.isOccupied(), version = outfit?.version ?? -1;
        if (isManned !== this.isManned || version !== this.outfitVersion) {
            this.isManned = isManned;
            this.outfitVersion = version;
            this.isPosed = false;
        }
        const isMoving = !!def.anims || !!unit.turretTrait || this.built < 1;
        if (this.isPosed && (!isMoving || !figure.isInView && this.built === 1)) {
            return;
        }
        const type: AnimationType = drawn.currentAnimType;
        const isWorking = isDelivering || type !== AnimationType.IDLE && type !== undefined;
        pose.reset();
        if (def.anims) {
            pose.animate({ time: moment.time, way: 0 }, (name) =>
                !isRuin && (figure.hasPower || FREE.test(name)) && (isWorking || !WORK.test(name)));
            this.openDoors(def, figure);
        }
        def.parts.forEach(({ name }, part) => name === GARRISON && pose.show(part, isManned));
        if (unit.turretTrait) {
            const turned = (this.aim.at(unit.turretTrait.facing, moment) + 90) * DEGREE;
            def.parts.forEach(({ name }, part) => {
                if (TURRET.test(name)) {
                    pose.turn(part, 0, 1, 0, turned);
                }
            });
        }
        outfit?.pose(pose);
        if (this.built < 1) {
            pose.raise(tops, this.built);
        }
        pose.compute();
        this.isPosed = true;
    }
    private openDoors({ anims }: ModelDef, { pose }: Figure): void {
        for (const [name, { kind }] of Object.entries(anims!)) {
            if (kind === 'slide') {
                const share = DOOR.test(name) ? this.door : LID.test(name) ? this.lid : GATE.test(name) ? 0 : undefined;
                if (share !== undefined) {
                    pose.slide(name, share * share * (3 - 2 * share));
                }
            }
        }
    }
    /** Lamps when it is dark, and the fires of a damaged building at any time. */
    private light(figure: Figure, { time }: Moment, isRuin: boolean): void {
        const { wardrobe: { lamps, night }, built } = this;
        if (!figure.isInView || built < 1) {
            return;
        }
        const { points } = figure.model.def;
        if (night > 0.05 && figure.hasPower) {
            for (const [name, reach, color, strength] of LAMPS) {
                const count = Math.min(MOST_LAMPS, points?.[name]?.at.length ?? 0);
                for (let i = 0; i < count; i++) {
                    if (figure.locate(name, place, i)) {
                        lamps.add(place.x, place.y + 6, place.z, reach, color, strength * night);
                    }
                }
            }
        }
        if (figure.state === 'damaged' && !isRuin) {
            const count = Math.min(3, points?.fire?.at.length ?? 0);
            for (let i = 0; i < count; i++) {
                if (figure.locate('fire', place, i)) {
                    const flicker = 0.75 + 0.25 * Math.sin(time * 11 + i * 2.1) * Math.sin(time * 7.3 + i);
                    lamps.add(place.x, place.y + 20, place.z, 330, 0xff8a34, 0.8 * flicker);
                }
            }
        }
    }
    /** What the mouse meets in place of the pictures. */
    private createTarget(width: number, height: number, levels: number): THREE.Object3D {
        const size = new THREE.Vector3(width, levels * 0.42, height).multiplyScalar(Coords.LEPTONS_PER_TILE);
        const target = new BoxIntersectObject3D(size);
        target.position.copy(size).multiplyScalar(0.5);
        target.matrixAutoUpdate = false;
        target.updateMatrix();
        return target;
    }
}
function approach(from: number, to: number, step: number): number {
    return from + Math.max(-step, Math.min(step, to - from));
}
