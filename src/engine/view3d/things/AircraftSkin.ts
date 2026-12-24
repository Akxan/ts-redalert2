import * as THREE from 'three';
import { Coords } from '@/game/Coords';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { dirtOf } from '@/engine/vfx/traffic/Dirt';
import type { Figure } from '../model/Figure';
import type { Cover } from './Cover';
import { FigureTarget } from './FigureTarget';
import { Grime } from './Grime';
import { hideFire, Wear } from './look';
import { findAircraftScale } from './proportions';
import { findRotors, type RotorDrive } from './Rotors';
import { FigureSkin, type Moment, type Wardrobe } from './Skin';
import { TickValue } from './TickValue';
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
    private readonly target = new FigureTarget(() => this.figure);
    private readonly grime = new Grime();
    private readonly image: string;
    /** How far the undercarriage is drawn in, 0..1. */
    private lift?: number;
    private rotors?: RotorDrive;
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
        const { unit, drawn } = this;
        // A wreck shows it while it falls.
        figure.isVisible = drawn.get3DObject().visible && drawn.poseObj.visible;
        this.cover.update(moment.dt, unit.zone === ZoneType.Air ? { speed: Infinity, warmth: 0.3 } : undefined);
        if (!figure.isVisible) {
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
        figure.scale = findAircraftScale(figure.model, Coords.tileHeightToWorld(unit.tileElevation));
        angles.set(this.pitch.at(unit.pitch, moment) * DEGREE, this.yaw.at(unit.yaw, moment) * DEGREE, this.roll.at(unit.roll, moment) * DEGREE);
        figure.turn.multiply(own.setFromEuler(angles)).multiply(MODEL_TURN);
        this.move(figure, moment);
    }
    private move(figure: Figure, { time, dt }: Moment): void {
        const { model: { def }, pose } = figure, isFlying = this.unit.zone === ZoneType.Air, goal = isFlying ? 1 : 0;
        this.lift ??= goal;
        this.lift += Math.sign(goal - this.lift) * Math.min(Math.abs(goal - this.lift), dt / 1.2);
        if (!def.anims) {
            return;
        }
        const rotors = this.rotors = findRotors(def, this.rotors);
        pose.reset();
        pose.animate({ time, way: 0 }, (name) => !rotors.drives(name));
        rotors.turn(pose, goal, dt);
        for (const [name, { kind }] of Object.entries(def.anims)) {
            if (kind === 'slide') {
                pose.slide(name, name === 'gear' ? this.lift : 0);
            }
        }
        hideFire(figure);
        pose.compute();
        if (this.wardrobe.rotors) {
            rotors.show(figure, this.wardrobe.rotors, this.groundAt);
        }
    }
}
