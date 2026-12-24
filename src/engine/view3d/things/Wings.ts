import { AttackState } from '@/game/gameobject/trait/AttackTrait';
import { Coords } from '@/game/Coords';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import type { Figure } from '../model/Figure';
import type { ModelDef } from '../model/ModelPack';
import type { Pose } from '../model/Pose';
import { approach, ease } from './WorkClock';
/** Radians that an aileron, elevator or rudder turns at most, and those for each radian per second that the machine turns. */
const MOST = 0.42;
const GAIN = 0.6;
/** Radians of flaps, of nozzles that blow downwards, of engines that tilt from the hover into the flight, and of the doors of a bomb bay. */
const FLAPS = 0.6;
const NOZZLES = 1.5;
const TILT = 1.48;
const BAY = 1.25;
/** Shares of the highest speed: slower than the first one it hangs on its engines, faster than the second one on its wings. */
const HANGS = 0.3;
const FLIES = 0.75;
/** Time constants in seconds, of a rudder and of flaps and engines. */
const RUDDER_SECONDS = 0.14;
const TILT_SECONDS = 0.65;
/** Seconds in which wheels and doors go all their way. */
const GEAR_SECONDS = 1.1;
const BAY_SECONDS = 0.5;
/** World units above the ground below which the wheels are out. */
const GEAR_HEIGHT = 520;
const FULL_TURN = Math.PI * 2;
enum Task { Flap, AileronRight, AileronLeft, Elevator, Rudder, Nozzle, Nacelle, BayRight, BayLeft, Load }
const TASKS: readonly (readonly [RegExp, Task])[] = [
    [/^flap/, Task.Flap], [/^aileronR/, Task.AileronRight], [/^aileronL/, Task.AileronLeft], [/^elevator/, Task.Elevator], [/^rudder/, Task.Rudder],
    [/^nozzle/, Task.Nozzle], [/^nacelle/, Task.Nacelle], [/^bayR/, Task.BayRight], [/^bayL/, Task.BayLeft], [/^ammo\d/, Task.Load],
];
/**
 * What moves on wings and fins: rudders answer to the way the machine turns, flaps and engines to its speed, wheels to its height.
 * It looks at the figure from frame to frame, because the match only knows directions.
 */
export class Wings {
    /** How far the wheels are drawn in, 0..1. */
    private gear = 0;
    private readonly parts: (readonly [part: number, task: Task])[] = [];
    private readonly loads: number;
    /** -1 without wheels that can be drawn in. */
    private readonly wheels: number;
    private readonly tilts: boolean;
    private isNew = true;
    private heading = 0;
    private climb = 0;
    private bank = 0;
    private height = 0;
    /** Radians per second to the left, upwards and to the right side, evened out. */
    private yawing = 0;
    private pitching = 0;
    private rolling = 0;
    /** 1 = it hangs on its engines, 0 = its wings carry it. */
    private slow = 0;
    private bay = 0;
    /** Share of its bombs and rockets that it still carries. */
    private load = 1;
    constructor(readonly def: ModelDef) {
        def.parts.forEach(({ name }, part) => {
            const task = TASKS.find(([pattern]) => pattern.test(name));
            if (task) {
                this.parts.push([part, task[1]]);
            }
        });
        this.loads = this.parts.filter(([, task]) => task === Task.Load).length;
        this.tilts = this.parts.some(([, task]) => task === Task.Nacelle);
        const gear = def.anims?.gear;
        this.wheels = gear?.kind === 'slide' ? gear.part : -1;
    }
    /**
     * Call it for every pose, with the figure at its place.
     * @param unit Vehicle or aircraft of the match, only read
     * @param dt Seconds since the last time
     */
    watch({ turn: { x, y, z, w } }: Figure, { zone, moveTrait, rules, tileElevation, attackTrait, ammoTrait }: any, dt: number): void {
        const { isNew } = this;
        if (!this.parts.length && this.wheels < 0 || dt <= 0 && !isNew) {
            return;
        }
        const isFlying = zone === ZoneType.Air, height = Coords.tileHeightToWorld(tileElevation), velocity = moveTrait?.velocity;
        const speed = velocity ? Math.hypot(velocity.x, velocity.z) / Math.max(1, rules.speed) : 0;
        const slowness = isFlying ? 1 - ease((speed - HANGS) / (FLIES - HANGS)) : this.tilts ? 1 : 0;
        // Where its nose and its right wing point to.
        const heading = Math.atan2(2 * (y * w - x * z), 1 - 2 * (y * y + z * z)), climb = Math.asin(clamp(2 * (x * y + z * w), 1)), bank = Math.asin(clamp(2 * (x * w - y * z), 1));
        // The wheels come out while it sinks to its place, not after it.
        const isLanding = height < GEAR_HEIGHT || height < this.height && slowness > 0.5, gear = isFlying && !isLanding ? 1 : 0;
        this.load = ammoTrait ? ammoTrait.ammo / Math.max(1, ammoTrait.maxAmmo) : 1;
        if (isNew) {
            this.isNew = false;
            this.slow = slowness;
            this.gear = gear;
        }
        else {
            const share = 1 - Math.exp(-dt / RUDDER_SECONDS), turned = heading - this.heading;
            this.yawing += ((turned - Math.round(turned / FULL_TURN) * FULL_TURN) / dt - this.yawing) * share;
            this.pitching += ((climb - this.climb) / dt - this.pitching) * share;
            this.rolling += ((bank - this.bank) / dt - this.rolling) * share;
            this.slow += (slowness - this.slow) * (1 - Math.exp(-dt / TILT_SECONDS));
            this.gear = approach(this.gear, gear, dt / GEAR_SECONDS);
            this.bay = approach(this.bay, attackTrait?.attackState >= AttackState.PrepareToFire ? 1 : 0, dt / BAY_SECONDS);
        }
        this.heading = heading;
        this.climb = climb;
        this.bank = bank;
        this.height = height;
    }
    /** Sets the parts. Call it after `pose.animate()`. */
    apply(pose: Pose): void {
        const { slow, load, loads } = this, yaw = clamp(this.yawing * GAIN, MOST), pitch = clamp(this.pitching * GAIN, MOST), roll = clamp(this.rolling * GAIN, MOST), bay = ease(this.bay) * BAY;
        let number = 0;
        for (const [part, task] of this.parts) {
            switch (task) {
                case Task.Flap: pose.turn(part, 0, 0, 1, slow * FLAPS); break;
                case Task.AileronRight: pose.turn(part, 0, 0, 1, -roll); break;
                case Task.AileronLeft: pose.turn(part, 0, 0, 1, roll); break;
                case Task.Elevator: pose.turn(part, 0, 0, 1, -pitch); break;
                case Task.Rudder: pose.turn(part, 0, 1, 0, -yaw); break;
                case Task.Nozzle: pose.turn(part, 0, 0, 1, slow * NOZZLES); break;
                case Task.Nacelle: pose.turn(part, 0, 0, 1, (slow - 1) * TILT); break;
                case Task.BayRight: pose.turn(part, 1, 0, 0, -bay); break;
                case Task.BayLeft: pose.turn(part, 1, 0, 0, bay); break;
                case Task.Load: pose.show(part, load * loads > number++); break;
            }
        }
        if (this.wheels >= 0) {
            pose.slide('gear', ease(this.gear));
            // Long struts would look out of the wing again above it.
            pose.show(this.wheels, this.gear < 1);
        }
    }
}
/** The wings of a model. As long as the model stays the same they are the ones from before. */
export function findWings(def: ModelDef, known: Wings | undefined): Wings {
    return known?.def === def ? known : new Wings(def);
}
const clamp = (value: number, most: number): number => Math.min(most, Math.max(-most, value));
