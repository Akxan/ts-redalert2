import { Quaternion, Vector3 } from "three";
import type { WeatherPose } from "../core/WeatherPose";
import { CORD, CORDS, Cloth, POINTS, type Air } from "./Cloth";
/** Seconds after the jump until the cords are pulled out, until the air gets into the cloth, and in which it fills it. */
const PULLED = 0.34;
const OPENING = 0.3;
const FILLING = 0.62;
/** World units he falls faster than the match lets him before the canopy holds him, and seconds in which it gives them back. */
const FALL = 150;
const FALLING = 0.55;
const GIVING_BACK = 4.2;
/** Seconds in which the air takes the speed of the aeroplane from him, and in which he drifts back to where he has to land. */
const BRAKING = 0.42;
const DRIFTING = 3.2;
const MOST_THROW = 420;
/** Height above the ground from which on he is where the match has him, more and more. */
const GUIDED = 520;
/** World units from his soles to his shoulders, and from there to where the cords come together. */
const SHOULDERS = 78;
const RISERS = 34;
/** Radians that he swings, how much more in a full gale, and swings per second. */
const SWING = 0.085;
const STORM_SWING = 0.16;
const PACE = 1.9;
/** Seconds in which the air leaves a canopy that nobody hangs on, and how far it falls over, in radians. */
const EMPTYING = 0.42;
const FALLING_OVER = 1.25;
/** World units per second at which one sinks without anybody. */
const SINKING = 120;
const DRIFT = 0.8;
/** How long the cloth lies on the ground, on water, and how long it takes until it is gone. */
const LYING = 26;
const FLOATING = 7;
export const GOING = 5;
export enum Stage {
    Hanging = 0,
    /** Somebody else holds it: a dead man. */
    Held = 1,
    /** Nobody hangs on it, the wind has it. */
    Free = 2,
    Fallen = 3,
}
const UP = new Vector3(0, 1, 0), axis = new Vector3(), up = new Vector3();
/** One parachute from the jump until nothing of it is left. */
export class Jumper {
    readonly cloth: Cloth;
    stage = Stage.Hanging;
    age: number;
    /** Seconds since it has come down, and how long it stays there. */
    lies = 0;
    stays = LYING;
    /** Share of the cloth that is there. */
    share = 1;
    snow = 0;
    isAsleep = false;
    /** What he is shown away from where the match has him: beside and above. */
    readonly beside = new Vector3();
    readonly lean = new Quaternion();
    /** Radians that he turns on his cords. */
    twist = 0;
    /** Where his shoulders are, if it still hangs on them. */
    readonly shoulders: readonly [Vector3, Vector3] = [new Vector3(), new Vector3()];
    /** Place and speed of a canopy that is on its own. */
    readonly place = new Vector3();
    private readonly speed = new Vector3();
    private readonly lee = new Vector3();
    private readonly start = new Vector3();
    private readonly throwing = new Vector3();
    private rest = 0;
    /** @param unit Infantry of the match @param number Its place in the mesh @param age Seconds since he has jumped, more if he was in the air before he was seen */
    constructor(readonly unit: any, readonly number: number, age: number, readonly seed: number) {
        this.age = age;
        this.cloth = new Cloth(seed);
        this.cloth.turn = seed * 6.283;
    }
    /** He has just left an aeroplane. @param hatch Where that is, beside his place in the match @param speed World units per second */
    leave(hatch: Vector3, speed: Vector3): void {
        this.start.copy(hatch);
        this.throwing.copy(speed).multiplyScalar(BRAKING);
        const far = this.throwing.length();
        if (far > MOST_THROW) {
            this.throwing.multiplyScalar(MOST_THROW / far);
        }
    }
    /**
     * Before he is drawn: where he hangs, and how he swings.
     * @param height Of his soles above the ground in the match
     */
    swing(dt: number, height: number, { wayX, wayZ }: Readonly<WeatherPose>, storm: number): void {
        const { age, seed, beside, start, throwing } = this, guided = Math.min(1, Math.max(0, height) / GUIDED), drift = Math.exp(-age / DRIFTING) * guided;
        const gone = 1 - Math.exp(-age / BRAKING), hatch = Math.exp(-age / 0.7) * guided;
        const fallen = age < 30 ? FALL * (1 - Math.exp(-((age / FALLING) ** 2))) * Math.exp(-Math.max(0, age - 0.9) / GIVING_BACK) * guided : 0;
        beside.set(wayX + start.x * hatch + throwing.x * gone * drift, start.y * hatch - fallen, wayZ + start.z * hatch + throwing.z * gone * drift);
        // The jerk of the opening swings him forward, after that he is a pendulum in the wind.
        const calm = SWING + STORM_SWING * storm, low = 0.35 + 0.65 * guided, jerk = Math.exp(-Math.max(0, age - 0.5) * 0.85) * Math.min(1, age * 5) * 0.55;
        const pace = PACE * (0.92 + 0.16 * seed), along = Math.hypot(throwing.x, throwing.z) || 1, rocking = jerk * Math.cos(Math.max(0, age - 0.35) * 3.1);
        const x = Math.sin(age * pace + seed * 9) * calm * low + throwing.x / along * rocking * guided;
        const z = Math.sin(age * pace * 0.83 + seed * 23) * calm * low + throwing.z / along * rocking * guided;
        beside.x -= x * (CORD + RISERS) * 0.8;
        beside.z -= z * (CORD + RISERS) * 0.8;
        up.set(x, 1, z).normalize();
        this.lean.setFromUnitVectors(UP, up);
        this.cloth.up.copy(up);
        this.twist = Math.sin(age * 0.7 + seed * 5) * 0.5 * low + Math.exp(-age * 0.9) * 2.4 * Math.sin(age * 2.2);
        this.age += dt;
    }
    /** He hangs with his soles at a place in the world. @param angle Where he looks @param scale Of his figure */
    hang(x: number, y: number, z: number, angle: number, scale: number): void {
        const { cloth, shoulders, lean, age } = this, cos = Math.cos(angle), sin = Math.sin(angle);
        cloth.knot.set(0, SHOULDERS * scale + RISERS, 0).applyQuaternion(lean);
        cloth.knot.x += x;
        cloth.knot.y += y;
        cloth.knot.z += z;
        for (let side = 0; side < 2; side++) {
            const way = side ? 7 : -7;
            shoulders[side].set(-sin * way, SHOULDERS, -cos * way).multiplyScalar(scale).applyQuaternion(lean);
            shoulders[side].x += x;
            shoulders[side].y += y;
            shoulders[side].z += z;
        }
        cloth.stretch = Math.min(1, age / PULLED);
        cloth.open = Math.min(1, Math.max(0, (age - OPENING) / FILLING));
    }
    /** Nobody steers it any more. @param isDown Whoever hung on it stands on the ground */
    free(isDown: boolean, wind: { x: number; z: number }): void {
        const { cloth, place, speed, lee, seed } = this, strength = Math.hypot(wind.x, wind.z);
        this.stage = isDown ? Stage.Fallen : Stage.Free;
        place.copy(cloth.knot);
        speed.set(wind.x * DRIFT, -SINKING, wind.z * DRIFT);
        // Without any wind it goes the way that it leans.
        lee.set(wind.x + cloth.up.x * 90, 0, wind.z + cloth.up.z * 90);
        if (strength < 8 && lee.length() < 12) {
            lee.set(Math.cos(seed * 40), 0, Math.sin(seed * 40));
        }
        lee.normalize();
        axis.set(lee.z, 0, -lee.x);
        cloth.stretch = 1;
        cloth.open = Math.max(cloth.open, 0.6);
        this.lies = 0;
    }
    /** @returns False when nothing is left of it */
    step(dt: number, time: number, air: Air): boolean {
        const { cloth, stage, place, speed } = this;
        if (stage === Stage.Free) {
            const follow = 1 - Math.exp(-1.2 * dt), swing = Math.sin(time * 1.9 + this.seed * 6) * 0.2;
            speed.x += (air.x * DRIFT - speed.x) * follow;
            speed.z += (air.z * DRIFT - speed.z) * follow;
            place.addScaledVector(speed, dt);
            cloth.fill = Math.max(0.55, cloth.fill - dt * 0.5);
            cloth.open = Math.min(1, cloth.open + dt);
            cloth.up.set(Math.cos(this.seed * 6) * swing, 1, Math.sin(this.seed * 6) * swing).normalize();
            cloth.knot.copy(place);
            if (place.y <= air.floor(place.x, place.z, place.y + 40) + 4) {
                this.free(true, air);
            }
        }
        else if (stage === Stage.Fallen) {
            this.lies += dt;
            this.fall(dt, air);
            if (this.lies > this.stays) {
                this.share = Math.max(0, this.share - dt / GOING);
            }
            if (this.isAsleep) {
                return this.share > 0;
            }
        }
        cloth.update(dt, air, time);
        return this.share > 0;
    }
    /** On water it floats for a while, drinks and goes down. */
    float(): void {
        this.stays = Math.min(this.stays, FLOATING);
    }
    /** Slack of a cord whose end is there. */
    slackOf(x: number, y: number, z: number): number {
        const { knot } = this.cloth, far = Math.hypot(x - knot.x, y - knot.y, z - knot.z);
        return this.stage === Stage.Fallen ? Math.min(46, Math.sqrt(Math.max(0, CORD * CORD - far * far)) * 0.3) : 0;
    }
    /** The hem of the cloth where a cord begins, as an index into the points. */
    static hem(cord: number): number {
        return (POINTS - CORDS + cord) * 3;
    }
    private fall(dt: number, air: Air): void {
        const { cloth, lies, lee, place } = this;
        if (this.isAsleep) {
            return;
        }
        cloth.fill = Math.exp(-Math.max(0, lies - 0.22) / EMPTYING);
        const over = FALLING_OVER * (1 - Math.exp(-lies * lies * 2.2)), sin = Math.sin(over);
        cloth.up.set(lee.x * sin, Math.cos(over), lee.z * sin);
        // His belts fall from his shoulders to the ground.
        place.y = Math.max(air.floor(place.x, place.z, place.y + 40) + 6, place.y - 210 * dt);
        cloth.knot.copy(place);
        this.rest = lies > 2.5 && cloth.isAtRest ? this.rest + dt : 0;
        // Cloth that lies never comes to rest completely: after some seconds nobody looks at it any more.
        this.isAsleep = this.rest > 0.4 || lies > 9;
    }
}

