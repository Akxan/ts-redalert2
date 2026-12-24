import * as THREE from 'three';
import { Coords } from '@/game/Coords';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { dirtOf } from '@/engine/vfx/traffic/Dirt';
import type { Figure } from '../model/Figure';
import type { Cover } from './Cover';
import { FigureTarget } from './FigureTarget';
import { berths } from './Fittings';
import { Grime } from './Grime';
import { hideFire, Wear } from './look';
import { findAircraftScale } from './proportions';
import { findRotors, type RotorDrive } from './Rotors';
import { FigureSkin, type Moment, type Wardrobe } from './Skin';
import { TickValue } from './TickValue';
import { findWings, type Wings } from './Wings';
const DEGREE = Math.PI / 180;
const MODEL_TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
const angles = new THREE.Euler(0, 0, 0, 'YXZ');
const size = new THREE.Vector3();
const own = new THREE.Quaternion();
const ahead = new THREE.Vector3();
/** Planes, helicopters and rockets that fly by themselves. */
export class AircraftSkin extends FigureSkin {
    private readonly yaw = new TickValue(360);
    private readonly pitch = new TickValue(360);
    private readonly roll = new TickValue(360);
    private readonly wear = new Wear();
    private readonly cover: Cover;
    private readonly target = new FigureTarget(() => this.figure);
    private readonly grime = new Grime();
    private readonly image: string;
    private rotors?: RotorDrive;
    private wings?: Wings;
    /** Seconds of the match at which its parts have been set for the last time. */
    private posedAt?: number;
    /** World units above the ground where it stands. Undefined as soon as its rotors carry it. */
    private stood?: number;
    /** Where the match has a rocket start. */
    private readonly start = new THREE.Vector3();
    private readonly groundAt = (x: number, z: number): number => this.wardrobe.terrain.reliefAt(x, z);
    constructor(wardrobe: Wardrobe, private readonly unit: any, private readonly drawn: any) {
        super(wardrobe);
        this.image = unit.art.imageName.toUpperCase();
        this.cover = wardrobe.expose(unit, false, 0.85);
        wardrobe.covers.resume(unit, this.wear);
    }
    override dispose(): void {
        this.wardrobe.forget(this.unit, this.cover);
        super.dispose();
    }
    protected get color(): number {
        return this.unit.owner.color.asHex();
    }
    protected findName(): string | undefined {
        return this.wardrobe.has(this.image) ? this.image : undefined;
    }
    protected showPicture(isShown: boolean): void {
        this.drawn.tiltObj.visible = isShown;
        this.target.hangOn(this.drawn, !isShown);
    }
    protected dress(figure: Figure, moment: Moment): void {
        const { unit, drawn } = this, isFlying = unit.zone === ZoneType.Air, height = Coords.tileHeightToWorld(unit.tileElevation);
        const rotors = this.rotors = findRotors(figure.model.def, this.rotors);
        rotors.run(isFlying && !unit.isCrashing ? 1 : 0, moment.dt);
        // A wreck shows it while it falls.
        // A rocket is a part of its launcher until it flies, but it is there already for what burns behind it.
        const isRocket = !!unit.missileSpawnTrait, isSeen = drawn.get3DObject().visible && drawn.poseObj.visible;
        figure.isVisible = isSeen && (isFlying || !isRocket);
        this.cover.update(moment.dt, isFlying ? { speed: Infinity, warmth: 0.3 } : undefined);
        if (!isSeen) {
            return;
        }
        figure.opacity = unit.warpedOutTrait.isActive() || unit.cloakableTrait?.isCloaked() ? 0.5 : 1;
        figure.team = this.wardrobe.figures.team(this.color);
        figure.isAfloat = true;
        const health = unit.healthTrait?.health ?? 100;
        this.wear.update(figure, health, moment, this.cover);
        figure.mud = dirtOf(unit);
        this.grime.soften(figure, moment.dt);
        this.cover.apply(figure);
        figure.state = health <= 50 ? 'damaged' : '';
        const { poseObj } = drawn;
        poseObj.updateWorldMatrix(true, false);
        poseObj.matrixWorld.decompose(figure.place, figure.turn, size);
        figure.scale = findAircraftScale(figure.model, height);
        if (!isFlying) {
            this.stood = height;
        }
        else if (this.stood !== undefined) {
            figure.place.y -= Math.max(0, height - this.stood) * (1 - rotors.lift);
            this.stood = rotors.lift < 1 ? this.stood : undefined;
        }
        angles.set(this.pitch.at(unit.pitch, moment) * DEGREE, this.yaw.at(unit.yaw, moment) * DEGREE, this.roll.at(unit.roll, moment) * DEGREE);
        figure.turn.multiply(own.setFromEuler(angles)).multiply(MODEL_TURN);
        if (isRocket) {
            this.launch(figure, isFlying);
        }
        this.move(figure, moment, rotors);
    }
    /** It leaves its launcher where it lay, and is on the way that the match has for it when it has flown its own length. The match means its rear end. */
    private launch({ place, turn, scale, model: { def: { points, bounds } } }: Figure, isFlying: boolean): void {
        const berth = berths.get(this.unit), length = (bounds[3] - bounds[0]) * scale;
        if (!isFlying) {
            this.start.copy(place);
        }
        if (berth) {
            const share = Math.max(0, 1 - place.distanceTo(this.start) / length);
            place.addScaledVector(ahead.copy(berth).sub(this.start), share);
        }
        place.add(ahead.set(-(points?.exhaust?.at[0][0] ?? 0) * scale, 0, 0).applyQuaternion(turn));
    }
    private move(figure: Figure, { time, dt }: Moment, rotors: RotorDrive): void {
        const { model: { def }, pose } = figure;
        if (!def.anims || !figure.isInView && dt > 0 && figure.slot >= 0) {
            return;
        }
        const wings = this.wings = findWings(def, this.wings);
        wings.watch(figure, this.unit, time - (this.posedAt ?? time));
        this.posedAt = time;
        pose.reset();
        pose.animate({ time, way: 0 });
        rotors.turn(pose);
        wings.apply(pose);
        hideFire(figure);
        pose.compute();
        if (this.wardrobe.rotors) {
            rotors.show(figure, this.wardrobe.rotors, this.groundAt);
        }
    }
}
