import { EvacuateTransportTask } from '@/game/gameobject/task/EvacuateTransportTask';
import { HarvesterStatus } from '@/game/gameobject/trait/HarvesterTrait';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import type { ModelDef } from '../model/ModelPack';
import type { Pose } from '../model/Pose';
import { hash } from './hash';
import { approach, ease, WorkClock } from './WorkClock';
/** What lets an animation of a vehicle run. Screws of ships stand still while the ship does. */
const DIGGING = /^(cutter|harvest|conveyor)/;
const POURING = /^(pour|unload|conveyor)/;
const MOVING = /^screw/;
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
/** The ore of the models only sinks to the middle of the bin, so it goes on for so many times its way, until it is below the floor. */
const EMPTY = 2.2;
/** Seconds of a lift between the hangar and the deck. */
const LIFT_SECONDS = 3;
/** Radians per second that a rocket is raised at most, and that its empty cradle sinks. */
export const RAISING = 0.6;
const SINKING = 0.35;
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
    /** Planes and rockets that stand ready. */
    readonly deck: readonly number[];
    readonly lifts: readonly string[];
    /** -1 without one. */
    readonly flap: number;
    readonly cradle: number;
}
function fit(def: ModelDef): Fitted {
    const { parts, anims = {} } = def, find = (pattern: RegExp): number[] => parts.flatMap(({ name }, part) => pattern.test(name) ? [part] : []);
    const axles = find(/^steer/), fixed = find(/^wheel/).filter((part) => !axles.includes(parts[part].parent));
    const middle = fixed.reduce((sum, part) => sum + parts[part].pivot[0], 0) / (fixed.length || 1);
    const reaches = axles.map((part) => parts[part].pivot[0] - middle), reach = Math.max(0, ...reaches.map(Math.abs));
    return {
        def, reach, steered: axles.map((part, i) => [part, reaches[i] / (reach || 1)] as const), barrels: find(/^barrel\d?$/), deck: find(/^spawn\d$/),
        lifts: Object.keys(anims).filter((name) => /^lift\d$/.test(name)), flap: parts.findIndex(({ name }) => name === 'door'), cradle: parts.findIndex(({ name }) => name === 'cradle'),
    };
}
/** What belongs to a vehicle or a ship and moves by itself: front wheels, gun barrels, the gear of a miner, ramps, and what stands on a deck. */
export class Fittings {
    /** Digging, pouring out and driving gather speed and run down like any other machine. */
    private readonly digging = new WorkClock(0, 0.35, 0.45);
    private readonly pouring = new WorkClock(0, 0.2, 0.3);
    private readonly moving = new WorkClock(0, 0.8, 1.6);
    /** Radars and lamps of a whole column would keep step otherwise. */
    private readonly phase: number;
    private fitted?: Fitted;
    private now = 0;
    private steer = 0;
    private load?: number;
    /** Shares of the way that is possible: the bin of a miner is up, the ramp of a boat is open, the lifts of a ship are down. */
    private bin = 0;
    private ramp = 0;
    private lift?: number;
    /** Radians that the cradle of a rocket is raised. */
    private raised = 0;
    /** @param unit Vehicle of the match, only read, @param drawn its renderable */
    constructor(private readonly unit: any, private readonly drawn: any) {
        this.phase = hash(Number(unit.id) || 0, 7) * 40;
    }
    /** Seconds that an animation has run. */
    readonly timeOf = (name: string): number => {
        const isDigging = DIGGING.test(name), isPouring = POURING.test(name);
        return isDigging || isPouring ? (isDigging ? this.digging.time : 0) + (isPouring ? this.pouring.time : 0) : MOVING.test(name) ? this.moving.time : this.now;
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
     */
    run(def: ModelDef, time: number, dt: number, ahead: number, turned: number): void {
        const { unit } = this, { harvesterTrait: miner, airSpawnTrait: planes, transportTrait: hold, rules } = unit;
        const { reach, lifts } = this.fitted = this.fitted?.def === def ? this.fitted : fit(def), way = reach * turned;
        this.now = time + this.phase;
        this.moving.run(unit.isMoving ? 1 : 0, dt);
        if (reach && Math.abs(ahead) + Math.abs(way) > STILL) {
            const angle = Math.atan2(way, Math.abs(ahead)) * (ahead < 0 ? -1 : 1);
            this.steer += (Math.min(LOCK, Math.max(-LOCK, angle)) - this.steer) * (1 - Math.exp(-dt / STEERING_SECONDS));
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
            const isOpen = unit.zone === ZoneType.Ground && !unit.isMoving && (hold.loadQueue.length > 0 || unit.unitOrderTrait.getCurrentTask() instanceof EvacuateTransportTask);
            this.ramp = approach(this.ramp, isOpen ? 1 : 0, dt / RAMP_SECONDS);
        }
        if (planes) {
            const down = lifts.length && planes.availableSpawns < rules.spawnsNumber ? 1 : 0, pitch = planes.missileLaunches[0]?.missile.pitch;
            this.lift = approach(this.lift ?? down, down, dt / LIFT_SECONDS);
            this.raised = approach(this.raised, (pitch ?? 0) * DEGREE, dt * (pitch ? RAISING : SINKING));
        }
    }
    /** Sets the parts. Call it after `pose.animate()`. @param scale World units per unit of the model */
    apply(pose: Pose, scale: number): void {
        const { fitted, unit, digging } = this, recoil = this.drawn.recoil ?? 0;
        if (!fitted) {
            return;
        }
        const { steered, barrels, deck, lifts, flap, cradle, def: { anims: { ramp, load, unload, harvest } = {} } } = fitted;
        for (const [part, share] of steered) {
            pose.turn(part, 0, 1, 0, this.steer * share);
        }
        for (const part of barrels) {
            pose.shift(part, -recoil / scale, 0, 0);
        }
        if (unit.airSpawnTrait) {
            for (let i = 0; i < deck.length; i++) {
                pose.show(deck[i], i < unit.airSpawnTrait.availableSpawns);
            }
        }
        for (const name of lifts) {
            pose.slide(name, ease(this.lift ?? 0));
        }
        if (load?.kind === 'slide' && this.load !== undefined) {
            pose.slide('load', (1 - this.load) * EMPTY);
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
            pose.turn(cradle, 0, 0, 1, this.raised);
        }
    }
}
