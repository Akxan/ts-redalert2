import * as THREE from 'three';
import type { Figure } from '@/engine/view3d/model/Figure';
import type { AnimDef, ModelDef } from '@/engine/view3d/model/ModelPack';
import { getMudOnHouse } from '@/engine/view3d/model/mud';
import type { Lamps } from '@/engine/view3d/light/Lamps';
import { ClipPlayer } from '@/engine/view3d/things/ClipPlayer';
import { findAircraftScale, findPersonScale, findTreeScale, findVehicleScale } from '@/engine/view3d/things/proportions';
import { RotorDrive, type Rotors } from '@/engine/view3d/things/Rotors';
import type { Piece } from './exhibits';
import {
    AIR_CLIP, BARREL, DEPLOYED_CLIP, FALLING_CLIP, FIRE_CLIP, isBody, isDoor, isMachine, isWork, TURRET,
} from './movements';
import { PuffKind, type PuffPlan, type Puffs } from './Puffs';
/** What the visitor has chosen for the exhibits. */
export interface StandSettings {
    color: number;
    state: string;
    clip: string;
    /** All 0..1. */
    rust: number;
    soot: number;
    mud: number;
    works: boolean;
    fires: boolean;
}
/** What is the same for all exhibits of the moment. */
export interface StageMoment {
    dt: number;
    /** Seconds, for all that moves on its own. */
    clock: number;
    /** Share of their full speed that rotors and propellers are asked for. They take their time. */
    spin: number;
    /** World units gone, those per second right now, and the share of the usual speed. */
    way: number;
    speed: number;
    thrust: number;
    /** All 0..1: aircraft off the ground, doors open, turrets looking around, construction done. */
    lift: number;
    door: number;
    aim: number;
    built: number;
    /** Brightness of lamps, 0..1. */
    lamps: number;
}
/** How a thing gets along: radius of its circle, world units per second, and height of the flight. */
export interface Course {
    radius: number;
    speed: number;
    height: number;
}
const CRUISE = 700;
const GRAVITY = 9.81 * 51.2;
const HELICOPTER = /^(SHAD|HIND|SCHP|SCHD)$/;
const SLOW_FLYER = /^(ZEP|DISK)$/;
/** Weapons that fire without a pause. */
const QUICK = /^(HTK|YTNK|CAOS|MTNK2|FTRK|HARV|SMIN|CAOUTP|GAPILL|NASAM|NAFLAK)$/;
/** Weapons without powder: what leaves them is light. */
const BEAMS: readonly (readonly [RegExp, number])[] = [
    [/^(TTNK|SHK|NATSLA)$/, 0x8fd0ff], [/^(SREF|GAPRIS|CLEG)$/, 0xe9e2ff], [/^(LTNK|NALASR|YHVR)$/, 0xff5a48], [/^(DESO|CAOS|VIRUS)$/, 0x9cff5c],
    [/^(MIND|YURI|YURIPR|INIT|PTROOP|DISK)$/, 0xc98aff], [/^(ROBO)$/, 0x9fe0ff],
];
const GUN_FLASH = 0xffc46a;
const POWDER: PuffPlan = { kind: PuffKind.Smoke, size: 12, growth: 3.4, seconds: 1.1, color: 0xc9c4b8, strength: 0.75 };
const FUMES: PuffPlan = { kind: PuffKind.Smoke, size: 5, growth: 3.2, seconds: 1, color: 0x6a6764, strength: 0.34 };
const SMOULDER: PuffPlan = { kind: PuffKind.Smoke, size: 13, growth: 4, seconds: 2.6, color: 0x35322f, strength: 0.72 };
const FIRE: PuffPlan = { kind: PuffKind.Flame, size: 15, growth: 0.45, seconds: 0.7, color: 0 };
/** Seconds that a body lies still before it falls once more, and between two shots. */
const REST_FALLEN = 1.7, REST_FIRED = 0.55, REST = 0.9;
/** The show room has a level floor. */
const groundAt = (): number => 0;
const angles = new THREE.Euler(0, 0, 0, 'YZX');
const spot = new THREE.Vector3();
const ahead = new THREE.Vector3();
/** Their lowest point is in the ground. All other loose things lie on it. */
const BURIED = /^(ROCK|SHORE|STUMP|PC_(GRAVE|CROSS|EMBERS|HEAP|FIR))/;
/** One model on show and everything it does. */
export class Stand {
    readonly home = new THREE.Vector3();
    /** Direction it looks in while it stands at home. */
    look = 0;
    /** Ship on whose deck somebody stands. */
    carrier?: Stand;
    /** The only movement of somebody who shows how large the others are. */
    pastime = 'Ready';
    readonly def: ModelDef;
    readonly scale: number;
    /** How high its pivot is above the ground, so that nothing of it is below. */
    readonly rise: number;
    private readonly player?: ClipPlayer;
    private readonly rotors: RotorDrive;
    private clip = '';
    private rest = 0;
    private wait: number;
    private recoil = 0;
    private shots = 0;
    private flash = 0;
    private height = 0;
    private fumes = 0;
    private turned = 0;
    /**
     * @param phase 0..1, so that not all of them move alike
     * @param isCompanion Somebody who only shows how large the others are
     */
    constructor(readonly figure: Figure, readonly piece: Piece, private readonly phase: number, readonly isCompanion: boolean, isWater: boolean) {
        const { name, def } = figure.model, { kind, bounds: [, low], anims } = def;
        this.def = def;
        this.scale = kind === 'person' || kind === 'animal' ? findPersonScale(figure.model) : kind === 'vehicle' || kind === 'ship' ? findVehicleScale(figure.model)
            : kind === 'aircraft' ? findAircraftScale(figure.model, CRUISE) : kind === 'tree' ? findTreeScale(figure.model) : 1;
        const isLoose = !isWater && low < 0 && !BURIED.test(name) && (kind === 'projectile' || kind === 'prop' || kind === 'aircraft');
        this.rise = isLoose ? -low * this.scale + (anims?.flicker ? 46 : 0) : 0;
        this.player = def.rig || def.clips ? new ClipPlayer(phase) : undefined;
        this.rotors = new RotorDrive(def);
        this.wait = 0.4 + phase * 0.5;
    }
    get isBody(): boolean {
        return isBody(this.def);
    }
    /** Height of its lowest point above the ground, everything at rest. */
    get lowest(): number {
        return this.home.y + this.rise + this.def.bounds[1] * this.scale;
    }
    /** From its middle to its farthest side. */
    get reach(): number {
        const { def: { bounds: [x0, , z0, x1, , z1] }, scale } = this;
        return Math.max(-x0, x1, -z0, z1) * scale;
    }
    /** The way it takes while it drives, sails or flies. */
    get course(): Course {
        const { def: { kind }, figure: { model: { name } } } = this;
        if (kind === 'aircraft') {
            return HELICOPTER.test(name) ? { radius: 2600, speed: 520, height: 420 } : SLOW_FLYER.test(name) ? { radius: 2400, speed: 230, height: 520 } : { radius: 4200, speed: 1050, height: 560 };
        }
        return kind === 'ship' ? { radius: 2600, speed: 230, height: 0 } : { radius: 1150, speed: 300, height: 0 };
    }
    /** World units per second at which this body moves on in a movement, 0 if it stays where it is. */
    paceOf(clip: string): number {
        const { model } = this.figure, movement = model.clip(clip);
        if (!movement || this.isCompanion) {
            return 0;
        }
        return movement.way ? movement.way / movement.seconds * this.scale : clip === 'Fly' ? 380 : clip === 'Walk' && !this.isBody ? 235 : 0;
    }
    /**
     * @param course Way that all exhibits take together
     * @param blades Draws those that turn too fast for a model
     */
    update(moment: StageMoment, settings: StandSettings, course: Course, puffs: Puffs, lamps: Lamps, blades: Rotors): void {
        const { figure, def, phase, player } = this, { place, pose, model } = figure, { dt, clock } = moment;
        const machine = isMachine(def), clip = this.isCompanion ? this.pastime : settings.clip, isFlyer = AIR_CLIP.test(clip) && !!player && this.isBody;
        figure.state = this.findState(settings, clip);
        figure.scale = this.scale;
        const wear = this.isCompanion ? 0 : 1;
        figure.rust = settings.rust * wear;
        figure.soot = settings.soot * wear;
        figure.mud = def.kind === 'building' ? getMudOnHouse(model, settings.mud * wear) : settings.mud * wear * (machine || this.isBody ? 1 : 0.5);
        figure.built = def.kind === 'building' ? moment.built : 1;
        const isGoing = !this.isCompanion && moment.way > 0 && (machine || !!player);
        const turn = isGoing ? moment.way / course.radius : 0;
        this.height += ((isFlyer ? 250 : 0) - this.height) * (1 - Math.exp(-dt * 2.4));
        if (this.carrier?.figure.locate('hatch', place)) {
            this.turned = this.look + this.carrier.turned;
        }
        else {
            place.copy(this.home);
            place.x += Math.sin(turn) * course.radius;
            place.z += (Math.cos(turn) - 1) * course.radius;
            place.y += this.rise + this.height + (def.kind === 'aircraft' ? ease(moment.lift) * course.height : 0);
            this.turned = this.look + turn;
        }
        this.lean(moment, course, isGoing);
        pose.reset();
        if (player) {
            this.perform(clip, moment, puffs);
            player.apply(figure);
        }
        if (def.anims) {
            this.runAnims(moment, settings, isGoing ? moment.way / this.scale : 0, course);
        }
        this.aim(moment);
        this.fire(moment, settings, puffs);
        if (def.kind === 'building' && moment.built < 1) {
            pose.raise(model.tops, moment.built);
        }
        pose.compute();
        this.rotors.show(figure, blades, groundAt);
        if (this.recoil > 0 || this.flash > 0) {
            this.recoil = Math.max(0, this.recoil - dt / 0.5);
            this.flash = Math.max(0, this.flash - dt / 0.11);
        }
        this.shine(moment, clock + phase * 7, lamps);
        this.smoke(moment, puffs);
    }
    private findState({ state }: StandSettings, clip: string): string {
        const { piece, def } = this;
        if (this.isBody) {
            return DEPLOYED_CLIP.test(clip) ? 'deployed' : def.states?.[state] ? state : '';
        }
        if (this.isCompanion) {
            return '';
        }
        return state === 'damaged' && piece.damaged !== undefined ? piece.damaged : state && def.states?.[state] ? state : piece.state ?? '';
    }
    /** Direction, and how it leans into curves, on waves and after a shot. */
    private lean({ clock, lift, thrust }: StageMoment, course: Course, isGoing: boolean): void {
        const { def: { kind }, figure, phase } = this, name = figure.model.name;
        let roll = 0, pitch = 0;
        if (kind === 'aircraft' && !SLOW_FLYER.test(name)) {
            const speed = course.speed * thrust;
            roll = -Math.atan(speed * speed / course.radius / GRAVITY) * 1.15 * lift;
            pitch = HELICOPTER.test(name) ? -0.13 * thrust * lift : 0.09 * Math.sin(Math.PI * Math.min(1, lift)) * (thrust > 0.1 ? 1 : 0);
        }
        else if (kind === 'ship') {
            roll = Math.sin(clock * 0.8 + phase * 5) * 0.013 + (isGoing ? thrust * 0.02 : 0);
            pitch = Math.sin(clock * 0.63 + phase * 3) * 0.009 + (isGoing ? thrust * 0.012 : 0);
            figure.place.y += Math.sin(clock * 0.9 + phase * 4) * 2;
        }
        else if (kind === 'vehicle' && isGoing) {
            roll = thrust * 0.012;
            pitch = Math.sin(clock * 7 + phase * 5) * 0.0035 * thrust;
        }
        const kick = this.recoil * this.recoil;
        pitch += kind === 'vehicle' ? Math.sin(kick * Math.PI) * 0.028 : 0;
        figure.turn.setFromEuler(angles.set(roll, this.turned, pitch));
    }
    /** Movements that end begin again after a rest. */
    private perform(clip: string, { dt, speed }: StageMoment, puffs: Puffs): void {
        const { player, figure } = this;
        const isNew = clip !== this.clip;
        if (isNew) {
            this.clip = clip;
            this.rest = 0;
            this.wait = 0;
        }
        else if (player!.isOver) {
            this.rest += dt;
        }
        const isAgain = this.rest > (FALLING_CLIP.test(clip) ? REST_FALLEN : FIRE_CLIP.test(clip) ? REST_FIRED : REST) * (0.8 + this.phase * 0.4);
        if (isAgain) {
            this.rest = 0;
        }
        player!.play(figure, clip, isAgain);
        player!.step(dt, speed / this.scale * dt);
        if (FIRE_CLIP.test(clip) && figure.count('muzzle')) {
            // The shot falls a moment after the arm has come up.
            this.wait = isNew || isAgain ? 0.26 : this.wait - dt;
            if (this.wait <= 0 && this.wait > -dt) {
                this.shoot(puffs, 0.24);
            }
        }
    }
    private runAnims(moment: StageMoment, settings: StandSettings, way: number, course: Course): void {
        const { def, figure: { pose }, phase, rotors } = this, { dt, clock, door, lift, spin } = moment;
        const half = Math.max(20, (def.bounds[5] - def.bounds[2]) / 2 - 22), slip = half * this.scale / course.radius;
        const isWorking = settings.works && !this.isCompanion;
        pose.animate({ time: clock + phase * 3, way, wayLeft: way * (1 - slip), wayRight: way * (1 + slip) }, (name) =>
            !isDoor(name) && (isWork(name) ? isWorking || isBody(def) : !name.startsWith('screw') || moment.thrust > 0.05));
        rotors.run(spin, dt);
        rotors.turn(pose);
        for (const [name, anim] of Object.entries(def.anims!)) {
            if (isDoor(name)) {
                this.open(name, anim, ease(door));
            }
            else if (anim.kind === 'slide' && name === 'gear') {
                pose.slide(name, ease(lift));
            }
            else if (anim.kind === 'slide' && name === 'load') {
                pose.slide(name, isWorking ? 0.5 + 0.5 * Math.cos(clock * 0.6) : 0);
            }
            else if (name === 'turretNo') {
                pose.choose(name, Math.floor(clock / 3.2));
            }
        }
        this.steer(moment, course);
    }
    private open(name: string, anim: AnimDef, share: number): void {
        const { pose } = this.figure;
        if (anim.kind === 'slide') {
            pose.slide(name, share);
        }
        else if (anim.kind === 'swing') {
            const [x, y, z] = anim.axis, length = Math.hypot(x, y, z) || 1;
            pose.turn(anim.part, x / length, y / length, z / length, anim.angle * share);
        }
    }
    /** Front wheels follow the curve, rudders and flaps as well. */
    private steer({ thrust, clock }: StageMoment, { radius }: Course): void {
        const { def, figure: { pose } } = this, isAircraft = def.kind === 'aircraft';
        def.parts.forEach(({ name }, part) => {
            if (/^steer/.test(name)) {
                pose.turn(part, 0, 1, 0, Math.atan((def.bounds[3] - def.bounds[0]) * this.scale * 0.6 / radius) * thrust);
            }
            else if (isAircraft && /^(aileron|flap|elevator)/.test(name)) {
                const side = name.endsWith('L') ? -1 : 1;
                pose.turn(part, 0, 0, 1, (name.startsWith('aileron') ? 0.22 * side : 0.12) * thrust * (0.7 + 0.3 * Math.sin(clock * 1.3)));
            }
            else if (isAircraft && name.startsWith('rudder')) {
                pose.turn(part, 0, 1, 0, 0.16 * thrust);
            }
        });
    }
    private aim({ clock, aim }: StageMoment): void {
        if (this.isCompanion || this.isBody) {
            return;
        }
        const { def, figure: { pose }, phase } = this, recoil = this.recoil ** 3;
        const swing = Math.sin(clock * 0.62 + phase), around = aim * swing * (1.35 - 0.35 * swing * swing) * 1.25;
        const raised = aim * (0.09 + 0.12 * Math.sin(clock * 0.9 + phase * 4));
        const back = recoil * Math.min(26, (def.bounds[3] - def.bounds[0]) * 0.055);
        def.parts.forEach(({ name }, part) => {
            if (TURRET.test(name)) {
                pose.turn(part, 0, 1, 0, around);
            }
            else if (BARREL.test(name)) {
                pose.turn(part, 0, 0, 1, raised);
                pose.shift(part, -back * Math.cos(raised), -back * Math.sin(raised), 0);
            }
        });
    }
    private fire({ dt }: StageMoment, { fires }: StandSettings, puffs: Puffs): void {
        if (!fires || this.isCompanion || this.player || !this.def.points?.muzzle) {
            return;
        }
        const isQuick = QUICK.test(this.figure.model.name);
        this.wait -= dt;
        if (this.wait <= 0) {
            this.wait = isQuick ? 0.13 : 2 + this.phase * 0.5;
            this.shoot(puffs, isQuick ? 0.5 : 1);
            this.recoil = isQuick ? 0.45 : 1;
        }
    }
    /** @param strength 1 = gun of a tank */
    private shoot(puffs: Puffs, strength: number): void {
        const { figure, def } = this, name = def.points?.muzzle ? 'muzzle' : '';
        const number = this.shots++, point = def.points?.[name];
        if (!point || !figure.locate(name, spot, number)) {
            return;
        }
        this.flash = 1;
        const m = figure.pose.matrices, row = point.part * 12;
        ahead.set(m[row], m[row + 4], m[row + 8]).normalize().applyQuaternion(figure.turn);
        const beam = BEAMS.find(([pattern]) => pattern.test(figure.model.name))?.[1];
        const size = def.kind === 'ship' || def.kind === 'building' ? 1.5 : 1, reach = 78 * strength * size;
        spot.addScaledVector(ahead, reach * 0.35);
        puffs.add({ kind: PuffKind.Flash, size: reach, growth: 1.25, seconds: beam ? 0.22 : 0.12, color: beam ?? GUN_FLASH, strength: 1 }, spot);
        for (let i = 0, count = beam ? 0 : Math.round(9 * strength); i < count; i++) {
            const far = (i + Math.random()) / count, speed = 430 * strength * far;
            const plan = { ...POWDER, size: POWDER.size * size * (0.45 + strength * 0.7) * (0.7 + Math.random() * 0.6) };
            puffs.add(plan, spot, ahead.x * speed + (Math.random() - 0.5) * 70, ahead.y * speed + Math.random() * 40, ahead.z * speed + (Math.random() - 0.5) * 70);
        }
    }
    /** Lamps, windows and the flash of the last shot. */
    private shine({ lamps: night, clock }: StageMoment, time: number, lamps: Lamps): void {
        const { figure, def } = this, { points } = def;
        if (!points || this.isCompanion) {
            return;
        }
        if (this.flash > 0 && figure.locate('muzzle', spot, this.shots - 1)) {
            const color = BEAMS.find(([pattern]) => pattern.test(figure.model.name))?.[1] ?? GUN_FLASH;
            lamps.add(spot.x, spot.y, spot.z, this.isBody ? 150 : 420, color, this.flash * 1.4);
        }
        const isDark = figure.state === 'ruin' || figure.state === 'wreck';
        if (night > 0.02 && !isDark) {
            for (const [name, reach, color, strength] of LIGHTS) {
                const count = Math.min(6, points[name]?.at.length ?? 0);
                for (let i = 0; i < count; i++) {
                    if (figure.locate(name, spot, i)) {
                        const blinks = name === 'beacon' ? 0.35 + 0.65 * Math.max(0, Math.sin(time * 3.4 + i * 2)) : 1;
                        lamps.add(spot.x, spot.y + 6, spot.z, reach, color, strength * night * blinks);
                    }
                }
            }
        }
        if (figure.state === 'damaged' && points.fire) {
            points.fire.at.slice(0, 5).forEach((_, i) => {
                if (figure.locate('fire', spot, i)) {
                    lamps.add(spot.x, spot.y + 24, spot.z, def.kind === 'building' ? 330 : 200, 0xff8a34, 0.55 + 0.25 * Math.sin(clock * 19 + i * 2.3) * Math.sin(clock * 7.3 + i));
                }
            });
        }
    }
    /** Damaged things burn and smoke, engines leave fumes. */
    private smoke({ dt, thrust }: StageMoment, puffs: Puffs): void {
        const { figure, def } = this, { points } = def, { state } = figure;
        if (!points || this.isCompanion || this.isBody) {
            return;
        }
        this.fumes += dt;
        if (this.fumes < 0.085) {
            return;
        }
        this.fumes = 0;
        if (state === 'damaged') {
            const isBuilding = def.kind === 'building', size = isBuilding ? 1.7 : 1;
            points.fire?.at.slice(0, 5).forEach((_, i) => {
                if (figure.locate('fire', spot, i)) {
                    spot.x += (Math.random() - 0.5) * 16 * size;
                    spot.z += (Math.random() - 0.5) * 16 * size;
                    puffs.add({ ...FIRE, size: FIRE.size * size * (0.7 + Math.random() * 0.6) }, spot, 0, 70 + Math.random() * 50, 0);
                    if (Math.random() < 0.5) {
                        spot.y += 30 * size;
                        puffs.add({ ...SMOULDER, size: SMOULDER.size * size }, spot, 0, 90, 0);
                    }
                }
            });
            if (!isBuilding && Math.random() < 0.7 && figure.locate('smoke', spot)) {
                puffs.add(SMOULDER, spot, 0, 80, 0);
            }
        }
        else if (state !== 'wreck' && points.exhaust && thrust > 0.1 && (def.kind === 'vehicle' || def.kind === 'ship')) {
            const number = Math.floor(Math.random() * points.exhaust.at.length);
            if (Math.random() < 0.55 && figure.locate('exhaust', spot, number)) {
                puffs.add(FUMES, spot, 0, 46, 0);
            }
        }
    }
}
/** Name of the point, reach in world units, colour and strength at night. */
const LIGHTS = [['lamp', 420, 0xffc070, 0.8], ['beacon', 260, 0xff5030, 0.5], ['window', 210, 0xffd9a0, 0.4], ['light', 420, 0xffd090, 0.8]] as const;
function ease(t: number): number {
    return t * t * (3 - 2 * t);
}
