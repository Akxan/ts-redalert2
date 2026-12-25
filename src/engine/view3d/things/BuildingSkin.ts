import * as THREE from 'three';
import { DamageType } from '@/engine/renderable/entity/building/DamageType';
import { FactoryStatus } from '@/game/gameobject/trait/FactoryTrait';
import { sweptRuins } from '@/engine/vfx/core/sweptRuins';
import { Coords } from '@/game/Coords';
import { landPoison } from '@/engine/vfx/terrain/paint/LandPoison';
import type { Outfit } from '../garrison/Outfit';
import type { Figure } from '../model/Figure';
import type { ModelDef } from '../model/ModelPack';
import { getSurface } from '../model/ModelSurface';
import { Aging } from './Aging';
import type { Cover } from './Cover';
import { FigureTarget } from './FigureTarget';
import { hash } from './hash';
import { Scorch, Wear } from './look';
import { FigureSkin, type Moment, type Wardrobe } from './Skin';
import { TickValue } from './TickValue';
import { Construction } from './site/Construction';
import { approach, ease } from './WorkClock';
import { Works } from './Works';
const DEGREE = Math.PI / 180;
const HALF_TILE = Coords.LEPTONS_PER_TILE / 2;
/** Doors open for what drives out, the roof for what flies out, lids for a great rocket. Gates are opened by nobody in this game. */
const DOOR = /^(GA|NA)WEAP_2/;
const ROOF = /^(GAWEAP_3|NAWEAP_4)/;
const LID = /^NAMISL_/;
const GATE = /^(G|N)AGATE/;
/** A barrier goes up now and then, and never down into the road. */
const BAR = /^CAGRD1_A/;
const BAR_SECONDS = 18;
const BAR_ANGLE = 1.2;
const DOOR_TIME = 0.9;
const LID_TIME = 2.2;
const TURRET = /^turret\d?$/;
const BARREL = /^barrel\d?$/;
/** Sandbags and boards that soldiers put into the windows when they move in. */
const GARRISON = 'garrison';
/** Buildings of the map have stood there for a long time. */
const OLD = 2600;
/** Houses the model packs have for buildings nobody has built a model of. */
const LARGEST_HOUSE = 5;
const HOUSES = 3;
const LAMPS = [['lamp', 420, 0xffc070, 0.8], ['beacon', 260, 0xff5030, 0.5], ['window', 210, 0xffd9a0, 0.4]] as const;
const MOST_LAMPS = 5;
/** World units. Something flat is still easy to hit with the mouse. */
const LOWEST_TARGET = 40;
const place = new THREE.Vector3();
export class BuildingSkin extends FigureSkin {
    /** What people have done to it. */
    outfit?: Outfit;
    private outfitVersion = -1;
    private readonly wear: Wear;
    private readonly scorch: Scorch;
    private readonly cover: Cover;
    private readonly aging: Aging;
    private readonly aim = new TickValue(360);
    private readonly image: string;
    private readonly house?: string;
    private readonly target = new FigureTarget(() => this.figure);
    private pictureTargets?: unknown;
    /** What goes on there while it goes up or comes down. */
    readonly work: Construction;
    /** Share of it that stands, 1 = it is finished. */
    private built = 1;
    private door = 0;
    private roof = 0;
    private lid = 0;
    private works?: Works;
    private isPosed = false;
    /** Seconds of the match at which its parts have been set for the last time. */
    private posedAt?: number;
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
        // A yard is as rusty as the truck that it was.
        wardrobe.covers.resume(unit, this.wear);
        this.scorch = new Scorch(unit);
        // What somebody builds is clean at first, and rooms that are heated melt some of the snow above them.
        this.cover = wardrobe.expose(unit, unit.owner.isNeutral || wardrobe.isBeginning, unit.owner.isNeutral ? 1 : 0.8 + hash(tile.rx, tile.ry, 5) * 0.14);
        this.aging = new Aging(wardrobe.surroundings, { rx: tile.rx, ry: tile.ry, width, height }, undefined, unit);
        this.wear.tiles = width * height;
        this.work = new Construction(wardrobe, unit, drawn);
    }
    override update(moment: Moment): void {
        this.work.read(moment);
        const { figure, outfit } = this, model = outfit?.model ?? figure?.model.whole;
        if (figure && model && model !== figure.model && model.name === figure.model.name) {
            this.exchange(model);
            this.isPosed = false;
        }
        super.update(moment);
        this.work.dropVehicle();
    }
    override dispose(): void {
        this.wardrobe.forget(this.unit, this.cover);
        this.work.dispose();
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
        const { drawn, target, figure } = this;
        drawn.spriteWrap.visible = isShown;
        drawn.pipOverlay?.setRoof(!isShown && figure ? getSurface(figure.model, '', true).roof : undefined);
        const placeholder = drawn.placeholderObj?.get3DObject();
        if (placeholder) {
            placeholder.visible = isShown;
        }
        if (isShown) {
            target.removeFromParent();
            drawn.intersectTarget = this.pictureTargets ?? drawn.intersectTarget;
            this.pictureTargets = undefined;
        }
        else {
            this.pictureTargets ??= drawn.intersectTarget;
            drawn.get3DObject().add(target);
            drawn.intersectTarget = [target];
        }
        this.isPosed = false;
    }
    /** Whatever goes up, comes down or lets something out is looked after in every frame. */
    protected override canWait(figure: Figure): boolean {
        const { unit, drawn, built, work } = this;
        return built === 1 && !work.site && this.isPosed && unit.factoryTrait?.status !== FactoryStatus.Delivering && !unit.isDestroyed && this.isFar(figure, drawn);
    }
    protected dress(figure: Figure, moment: Moment): void {
        const { unit, drawn } = this, { model: { def } } = figure;
        const damage: DamageType = drawn.computeDamageType(unit.healthTrait.health);
        const isRuin = damage === DamageType.DESTROYED;
        figure.isVisible = drawn.get3DObject().visible && (!isRuin || !!def.states?.ruin && !sweptRuins.has(unit));
        if (!figure.isVisible) {
            return;
        }
        figure.state = isRuin ? 'ruin' : damage !== DamageType.NORMAL ? 'damaged' : unit.garrisonTrait?.isOccupied() && !this.outfit ? 'occupied' : '';
        figure.opacity = unit.warpedOutTrait.isActive() || unit.cloakableTrait?.isCloaked() ? 0.5 : 1;
        figure.team = this.wardrobe.figures.team(this.color);
        // Around a shipyard there is only water: neither snow nor earth piles up against it.
        figure.isAfloat = !!unit.rules.waterBound;
        figure.hasPower = drawn.powered && !isRuin && !this.outfit?.isDark;
        this.wear.update(figure, isRuin ? 30 : unit.healthTrait.health, moment, this.cover);
        this.scorch.update(figure, moment.dt, unit.healthTrait.health);
        drawn.poseObj.updateWorldMatrix(true, false);
        figure.place.setFromMatrixPosition(drawn.poseObj.matrixWorld);
        figure.taint = landPoison.isHot ? -1 : 0;
        this.build(figure, moment.dt);
        this.cover.update(moment.dt, { isSheltered: this.built < 1, warmth: isRuin ? 0 : figure.state === 'damaged' ? 0.3 : figure.hasPower && !unit.owner.isNeutral ? 0.1 : 0 });
        this.cover.apply(figure);
        this.move(figure, moment, isRuin);
        this.light(figure);
        this.aging.update(figure, moment, unit.healthTrait.health);
    }
    /** Puts it up piece by piece. */
    private build(figure: Figure, dt: number): void {
        const { unit, work, work: { site } } = this;
        if (unit.wallTrait && !figure.model.def.foundation) {
            // Some walls have their origin in the middle of the cell, all others in the corner of their foundation.
            figure.place.x += HALF_TILE;
            figure.place.z += HALF_TILE;
        }
        this.built = figure.built = work.update(figure, dt, this.isPosed);
        if (work.site !== site) {
            this.isPosed = false;
        }
        figure.hasPower &&= work.isLit;
    }
    private move(figure: Figure, moment: Moment, isRuin: boolean): void {
        const { unit, drawn, outfit } = this, { model: { def, tops }, pose } = figure, { time, dt } = moment;
        const factory = unit.factoryTrait, isDelivering = factory?.status === FactoryStatus.Delivering, flies = !!factory?.deliveringUnit?.rules.consideredAircraft;
        this.door = approach(this.door, isDelivering && !flies ? 1 : 0, dt / DOOR_TIME);
        this.roof = approach(this.roof, isDelivering && flies ? 1 : 0, dt / DOOR_TIME);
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
        pose.reset();
        if (def.anims && !this.work.site) {
            if (!isRuin) {
                const works = this.works ??= this.startWorks(time);
                works.run(time, time - (this.posedAt ?? time), figure.hasPower);
                pose.animate({ time, way: 0, timeOf: works.timeOf }, works.runs);
            }
            this.openDoors(def, figure);
            figure.guide?.(pose);
        }
        this.posedAt = time;
        def.parts.forEach(({ name }, part) => name === GARRISON && pose.show(part, isManned));
        if (unit.turretTrait) {
            const turned = (this.aim.at(unit.turretTrait.facing, moment) + 90) * DEGREE;
            def.parts.forEach(({ name }, part) => {
                if (TURRET.test(name)) {
                    pose.turn(part, 0, 1, 0, turned);
                }
                else if (BARREL.test(name)) {
                    pose.shift(part, -(drawn.recoil ?? 0) / figure.scale, 0, 0);
                }
            });
        }
        outfit?.pose(pose);
        if (this.built < 1 && !this.work.pose()) {
            pose.raise(tops, this.built);
        }
        pose.compute();
        this.work.show();
        this.isPosed = true;
    }
    /** Its machines run already, or gather speed if it was built a moment ago. */
    private startWorks(time: number): Works {
        const works = new Works(this.unit, this.drawn);
        if (this.work.findTime(time) !== time) {
            works.run(time, 0, false);
        }
        return works;
    }
    private openDoors({ anims }: ModelDef, { pose }: Figure): void {
        for (const [name, anim] of Object.entries(anims!)) {
            if (anim.kind === 'swing' && BAR.test(name) && this.works) {
                const { part, axis: [x, y, z] } = anim;
                pose.turn(part, x, y, z, ease(Math.sin(this.works.timeOf(name) / BAR_SECONDS * Math.PI * 2) * 4 - 2) * BAR_ANGLE);
            }
            if (anim.kind === 'slide') {
                const share = DOOR.test(name) ? this.door : ROOF.test(name) ? this.roof : LID.test(name) ? this.lid : GATE.test(name) ? 0 : undefined;
                if (share !== undefined) {
                    pose.slide(name, ease(share));
                }
            }
        }
    }
    /** Lamps when it is dark. The fires of a damaged building bring their own light, see `HouseFires`. */
    private light(figure: Figure): void {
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
    }
}
