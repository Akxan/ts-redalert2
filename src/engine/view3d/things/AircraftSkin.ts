import * as THREE from 'three';
import { Coords } from '@/game/Coords';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import type { Figure } from '../model/Figure';
import type { Cover } from './Cover';
import { RAISING } from './Fittings';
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
/** Planes, helicopters and rockets that fly by themselves. */
export class AircraftSkin extends FigureSkin {
    private readonly yaw = new TickValue(360);
    private readonly pitch = new TickValue(360);
    private readonly roll = new TickValue(360);
    private readonly wear = new Wear();
    private readonly cover: Cover;
    private readonly image: string;
    private rotors?: RotorDrive;
    private wings?: Wings;
    /** Seconds of the match at which its parts have been set for the last time. */
    private posedAt?: number;
    /** World units above the ground where it stands. Undefined as soon as its rotors carry it. */
    private stood?: number;
    /** Radians that a rocket is raised on its cradle. Undefined for everything else, and as soon as it stands as the match has it. */
    private raised?: number;
    private readonly groundAt = (x: number, z: number): number => this.wardrobe.terrain.reliefAt(x, z);
    constructor(wardrobe: Wardrobe, private readonly unit: any, private readonly drawn: any) {
        super(wardrobe);
        this.image = unit.art.imageName.toUpperCase();
        this.cover = wardrobe.expose(unit, false, 0.85);
        this.raised = unit.missileSpawnTrait ? 0 : undefined;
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
    }
    protected dress(figure: Figure, moment: Moment): void {
        const { unit, drawn } = this, isFlying = unit.zone === ZoneType.Air, height = Coords.tileHeightToWorld(unit.tileElevation);
        const rotors = this.rotors = findRotors(figure.model.def, this.rotors);
        rotors.run(isFlying && !unit.isCrashing ? 1 : 0, moment.dt);
        // A wreck shows it while it falls.
        figure.isVisible = drawn.get3DObject().visible && drawn.poseObj.visible;
        if (!figure.isVisible) {
            return;
        }
        figure.opacity = unit.warpedOutTrait.isActive() || unit.cloakableTrait?.isCloaked() ? 0.5 : 1;
        figure.team = this.wardrobe.figures.team(this.color);
        const health = unit.healthTrait?.health ?? 100;
        this.wear.update(figure, health, moment, this.cover);
        this.cover.update(moment.dt, isFlying ? { speed: Infinity, warmth: 0.3 } : undefined);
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
        angles.set(this.raise(this.pitch.at(unit.pitch, moment) * DEGREE, moment.dt), this.yaw.at(unit.yaw, moment) * DEGREE, this.roll.at(unit.roll, moment) * DEGREE);
        figure.turn.multiply(own.setFromEuler(angles)).multiply(MODEL_TURN);
        this.move(figure, moment.time, rotors);
    }
    /** The match has a rocket raised a little from the start, but it lies flat until it is launched. */
    private raise(pitch: number, dt: number): number {
        const raised = this.raised === undefined ? pitch : Math.min(pitch, this.raised + dt * RAISING);
        this.raised = raised < pitch ? raised : undefined;
        return raised;
    }
    private move(figure: Figure, time: number, rotors: RotorDrive): void {
        const { model: { def }, pose } = figure;
        if (!def.anims) {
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
