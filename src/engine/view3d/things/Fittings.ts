import * as THREE from 'three';
import { GameSpeed } from '@/game/GameSpeed';
import { EvacuateTransportTask } from '@/game/gameobject/task/EvacuateTransportTask';
import { HarvesterStatus } from '@/game/gameobject/trait/HarvesterTrait';
import type { Figure } from '../model/Figure';
import type { ModelDef } from '../model/ModelPack';
import type { Pose } from '../model/Pose';
import { hash } from './hash';
import { approach, ease, WorkClock } from './WorkClock';
/** What lets an animation of a vehicle run. Screws of ships stand still while the ship does. */
const DIGGING = /^(cutter|harvest|conveyor)/;
const POURING = /^(pour|unload|conveyor)/;
const MOVING = /^screw/;
const WHIRLING = /^(fan|saw)/;
/** Share of their speed at which the fans of a hovercraft and the saws of a drone turn on while it stands. */
const IDLING = 0.3;
/** Seconds that they go on from picture to picture at most: a third of the way to the next blade or tooth. With all of it they would seem to stand still. */
const FAN_STEP = 1 / 45;
const SAW_STEP = 1 / 90;
/** Radians that front wheels turn at most, and the time constant in seconds until they stand in the curve. */
const LOCK = 0.55;
const STEERING_SECONDS = 0.1;
/** Model units in one frame that are too little to say where the wheels point to. */
const STILL = 0.01;
/** Radians from a closed ramp until it lies on the skirt. */
const RAMP = 1.2;
const RAMP_SECONDS = 1.3;
/** Radians that the bin of a miner rises, and that its flap opens against it. */
const BIN = 0.42;
const FLAP = 1.2;
const BIN_SECONDS = 1;
/** Seconds in which a full load runs out, and in which it would come up from nothing. */
const POURING_SECONDS = 1.8;
const FILLING_SECONDS = 4;
/** The ore of the models only sinks to the middle of the bin, so it goes on for so many times its way, down to the floor. */
const EMPTY = 1.4;
/** Radians to both sides that a gun on a ship turns without the hull: behind it stands the bridge. */
const AIM = 2.3;
/** Seconds of a lift between the hangar and the deck. */
const LIFT_SECONDS = 3;
/** Radians per second that a rocket is raised at most, and that its empty cradle sinks. */
const RAISING = 0.6;
const SINKING = 0.35;
/** Seconds in which a rocket follows the steps in which the match raises it. */
const RAISING_SECONDS = 0.15;
/** Rear ends of rockets on their launchers, as places in their parts. They are raised around them. */
const TAILS: Readonly<Record<string, readonly [x: number, y: number, z: number]>> = { rocket: [0, 0, 0], spawn1: [-102, 0, 0], spawn0: [-102, 0, -89.6] };
/** Where the rear end of a rocket lies in the world that is about to fly. The match lets it start a little beside its launcher. */
export const berths = new WeakMap<object, THREE.Vector3>();
const DEGREE = Math.PI / 180;
const FULL_TURN = Math.PI * 2;
/** Parts of one model, by what they do. */
interface Fitted {
    readonly def: ModelDef;
    /** Steered axles with their share of the lock. Those behind the middle turn the other way. */
    readonly steered: readonly (readonly [part: number, share: number])[];
    /** Model units between the front axle and those that are not steered. */
    readonly reach: number;
    readonly barrels: readonly number[];
    readonly turrets: readonly number[];
    /** Planes and rockets that stand ready. */
    readonly deck: readonly number[];
    readonly lifts: readonly string[];
    /** -1 without one. */
    readonly flap: number;
    readonly cradle: number;
    /** What lies on the cradle. */
    readonly rocket: number;
}
function fit(def: ModelDef): Fitted {
    const { parts, anims = {} } = def, find = (pattern: RegExp): number[] => parts.flatMap(({ name }, part) => pattern.test(name) ? [part] : []);
    const axles = find(/^steer/), fixed = find(/^wheel/).filter((part) => !axles.includes(parts[part].parent));
    const middle = fixed.reduce((sum, part) => sum + parts[part].pivot[0], 0) / (fixed.length || 1);
    const reaches = axles.map((part) => parts[part].pivot[0] - middle), reach = Math.max(0, ...reaches.map(Math.abs));
    return {
        def, reach, steered: axles.map((part, i) => [part, reaches[i] / (reach || 1)] as const), barrels: find(/^barrel\d?$/), turrets: find(/^turret\d?$/), deck: find(/^spawn\d$/),
        lifts: Object.keys(anims).filter((name) => /^lift\d$/.test(name)), flap: parts.findIndex(({ name }) => name === 'door'), cradle: parts.findIndex(({ name }) => name === 'cradle'), rocket: parts.findIndex(({ name }) => name === 'rocket'),
    };
}
/** What belongs to a vehicle or a ship and moves by itself: front wheels, gun barrels, the gear of a miner, ramps, and what stands on a deck. */
export class Fittings {
    /** Digging, pouring out and driving gather speed and run down like any other machine. */
    private readonly digging = new WorkClock(0, 0.35, 0.45);
    private readonly pouring = new WorkClock(0, 0.2, 0.3);
    private readonly moving = new WorkClock(0, 0.8, 1.6);
    private readonly whirling = new WorkClock(0, 0.6, 1.2);
    /** Radars and lamps of a whole column would keep step otherwise. */
    private readonly phase: number;
    private fitted?: Fitted;
    private now = 0;
    private steer = 0;
    /** Radians to the left of a gun that the match only turns with the whole hull: on the screen it looks at its target first. */
    private aim = 0;
    private load?: number;
    /** Shares of the way that is possible: the bin of a miner is up, the ramp of a boat is open, the lifts of a ship are down. */
    private bin = 0;
    private ramp = 0;
    private lift?: number;
    /** Radians that the rockets are raised, by their place on the deck. A cradle has only the first one. */
    private readonly raised = [0, 0];
    /** @param unit Vehicle of the match, only read, @param drawn its renderable */
    constructor(private readonly unit: any, private readonly drawn: any) {
        this.phase = hash(Number(unit.id) || 0, 7) * 40;
    }
    /** Seconds that an animation has run. */
    readonly timeOf = (name: string): number => {
        const isDigging = DIGGING.test(name), isPouring = POURING.test(name);
        return isDigging || isPouring ? (isDigging ? this.digging.time : 0) + (isPouring ? this.pouring.time : 0) : MOVING.test(name) ? this.moving.time : WHIRLING.test(name) ? this.whirling.time : this.now;
    };
    /** Does it run right now? */
    readonly runs = (name: string): boolean => {
        const isDigging = DIGGING.test(name), isPouring = POURING.test(name);
        return isDigging && this.digging.speed > 0 || isPouring && this.pouring.speed > 0 || !isDigging && !isPouring;
    };
    /**
     * @param def The model that is shown
     * @param time Seconds of the match, @param dt of them since the last time
     * @param ahead Model units that it has driven in the last frame, @param turned radians that it has turned to the left
     * @param heading Radians to the left of the x axis that it looks at
     */
    run(def: ModelDef, time: number, dt: number, ahead: number, turned: number, heading: number): void {
        const { unit } = this, { harvesterTrait: miner, airSpawnTrait: planes, transportTrait: hold, turretTrait, rules } = unit;
        const { reach, lifts, turrets } = this.fitted = this.fitted?.def === def ? this.fitted : fit(def), way = reach * turned;
        this.now = time + this.phase;
        this.moving.run(unit.isMoving ? 1 : 0, dt);
        this.whirling.run(unit.isMoving || unit.attackTrait?.currentTarget ? 1 : IDLING, Math.min(dt, def.anims?.sawR ? SAW_STEP : FAN_STEP));
        if (reach && Math.abs(ahead) + Math.abs(way) > STILL) {
            const angle = Math.atan2(way, Math.abs(ahead)) * (ahead < 0 ? -1 : 1);
            this.steer += (Math.min(LOCK, Math.max(-LOCK, angle)) - this.steer) * (1 - Math.exp(-dt / STEERING_SECONDS));
        }
        if (turrets.length && !turretTrait) {
            this.aim = approach(this.aim, this.findAim(heading), dt * rules.rot * GameSpeed.BASE_TICKS_PER_SECOND * DEGREE);
        }
        if (miner) {
            const isPouring = miner.status === HarvesterStatus.Unloading, load = Math.min(1, (miner.ore + miner.gems) / Math.max(1, rules.storage));
            this.digging.run(miner.status === HarvesterStatus.Harvesting ? 1 : 0, dt);
            this.pouring.run(isPouring ? 1 : 0, dt);
            // The match takes all of it out at the end, on the screen it runs out bit by bit.
            this.load = approach(this.load ?? load, isPouring ? 0 : load, dt / (isPouring ? POURING_SECONDS : FILLING_SECONDS));
            this.bin = approach(this.bin, isPouring ? 1 : 0, dt / BIN_SECONDS);
        }
        if (hold && def.anims?.ramp) {
            // For the match a beach is water, so it does not matter where it stands.
            const isOpen = !unit.isMoving && (hold.loadQueue.length > 0 || unit.unitOrderTrait.getCurrentTask() instanceof EvacuateTransportTask);
            this.ramp = approach(this.ramp, isOpen ? 1 : 0, dt / RAMP_SECONDS);
        }
        if (planes) {
            const down = lifts.length && planes.availableSpawns < rules.spawnsNumber ? 1 : 0;
            this.lift = approach(this.lift ?? down, down, dt / LIFT_SECONDS);
            this.raised.forEach((raised, i) => {
                const launch = this.findLaunch(i), goal = launch ? launch.missile.pitch * DEGREE : 0;
                this.raised[i] = approach(raised, goal, dt * (launch ? Math.min(RAISING, Math.abs(goal - raised) / RAISING_SECONDS) : SINKING));
            });
        }
    }
    /** The rocket on this place of the deck, if it is about to fly. The last one goes first. */
    private findLaunch(place: number): { missile: any } | undefined {
        const { availableSpawns, missileLaunches } = this.unit.airSpawnTrait;
        return missileLaunches[availableSpawns + missileLaunches.length - 1 - place];
    }
    private findAim(heading: number): number {
        const { attackTrait, position: { worldPosition: { x, z } } } = this.unit, target = attackTrait?.currentTarget?.getWorldCoords();
        if (!target) {
            return 0;
        }
        const way = Math.atan2(z - target.z, target.x - x) - heading;
        return Math.min(AIM, Math.max(-AIM, way - Math.round(way / FULL_TURN) * FULL_TURN));
    }
    /**
     * Sets the parts. Call it after `pose.animate()`.
     * @param scale World units per unit of the model
     * @param aim Radians to the left of a turret that the match turns itself
     */
    apply(pose: Pose, scale: number, aim = this.aim): void {
        const { fitted, unit, digging } = this, recoil = this.drawn.recoil ?? 0;
        if (!fitted) {
            return;
        }
        const { steered, barrels, turrets, deck, lifts, flap, cradle, def: { anims: { ramp, load, unload, harvest } = {} } } = fitted;
        for (const [part, share] of steered) {
            pose.turn(part, 0, 1, 0, this.steer * share);
        }
        for (const part of turrets) {
            pose.turn(part, 0, 1, 0, aim);
        }
        for (const part of barrels) {
            pose.shift(part, -recoil / scale, 0, 0);
        }
        if (unit.airSpawnTrait) {
            for (let i = 0; i < deck.length; i++) {
                const { availableSpawns, missileLaunches } = unit.airSpawnTrait;
                pose.show(deck[i], i < availableSpawns + missileLaunches.length);
                if (this.raised[i] > 0) {
                    const [x] = TAILS[fitted.def.parts[deck[i]].name], angle = this.raised[i];
                    pose.turn(deck[i], 0, 0, 1, angle);
                    pose.shift(deck[i], x * (1 - Math.cos(angle)), -x * Math.sin(angle), 0);
                }
            }
        }
        for (const name of lifts) {
            pose.slide(name, ease(this.lift ?? 0));
        }
        if (load?.kind === 'slide' && this.load !== undefined) {
            pose.slide('load', (1 - this.load) * EMPTY);
            // Whole heaps would come out below a bin that is raised.
            pose.flatten(load.part, this.load);
            pose.show(load.part, this.load > 0);
        }
        if (ramp?.kind === 'swing') {
            pose.turn(ramp.part, 0, 0, -1, ease(this.ramp) * RAMP);
        }
        if (unload?.kind === 'swing') {
            const up = ease(this.bin);
            pose.turn(unload.part, 0, 0, 1, up * BIN);
            if (flap >= 0) {
                pose.turn(flap, 0, 0, -1, up * FLAP);
            }
        }
        if (harvest?.kind === 'swing') {
            const { part, axis: [x, y, z], angle, seconds } = harvest;
            pose.turn(part, x, y, z, digging.speed * angle * Math.sin(digging.time / seconds * FULL_TURN));
        }
        if (cradle >= 0) {
            pose.turn(cradle, 0, 0, 1, this.raised[0]);
        }
    }
    /** Tells rockets that are about to fly where they lie. Call it after `pose.compute()`, with the figure at its place. */
    moor({ pose, scale, turn, place }: Figure): void {
        const { fitted, unit } = this;
        if (!fitted || !unit.airSpawnTrait?.missileLaunches.length) {
            return;
        }
        for (let i = 0; i < this.raised.length; i++) {
            const launch = this.findLaunch(i), part = fitted.deck[i] ?? fitted.rocket;
            if (launch && part >= 0) {
                const berth = berths.get(launch.missile) ?? new THREE.Vector3();
                pose.locate(part, TAILS[fitted.def.parts[part].name], berth);
                berths.set(launch.missile, berth.multiplyScalar(scale).applyQuaternion(turn).add(place));
            }
        }
    }
}
