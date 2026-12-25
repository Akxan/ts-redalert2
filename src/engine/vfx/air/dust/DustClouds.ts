import type { GroundModel } from "../../core/GroundModel";
import type { Wind } from "../../core/ParticlePool";
import type { VfxRandom } from "../../core/VfxRandom";
import type { Whirl } from "../../core/VfxSignals";
import type { AirField, Flow } from "../AirField";
/** What the air carries. */
export enum Grain {
    /** Of dry earth, of roads and of broken walls: it hangs in the air for long. */
    Dust = 0,
    /** Heavy, it is down again soon. */
    Sand = 1,
    /** Of what has burnt, the lightest of all. */
    Ash = 2,
    /** So much dust that it is heavier than the air: it runs through the streets by its own weight until it has thinned out. */
    Rubble = 3,
    /** The little that hangs between the blades of a meadow. It is gone at once. */
    Meadow = 4
}
interface Nature {
    /** World units per second at which it falls through still air. */
    readonly sinks: number;
    /** Seconds until it goes as fast as the air around it. */
    readonly lag: number;
    /** Share of it that comes to rest per second in still air. */
    readonly rests: number;
    /** Height of a cloud of it that has risen, as a share of its radius. */
    readonly round: number;
    /** Seconds until the air has torn it to shreds. */
    readonly tears: number;
}
const NATURES: Readonly<Record<Grain, Nature>> = {
    [Grain.Dust]: { sinks: 16, lag: 0.07, rests: 0.13, round: 0.34, tears: 5 },
    [Grain.Sand]: { sinks: 34, lag: 0.1, rests: 0.2, round: 0.28, tears: 4 },
    [Grain.Ash]: { sinks: 7, lag: 0.06, rests: 0.18, round: 0.5, tears: 2.8 },
    [Grain.Rubble]: { sinks: 14, lag: 0.55, rests: 0.07, round: 0.92, tears: 9 },
    [Grain.Meadow]: { sinks: 30, lag: 0.08, rests: 0.75, round: 0.24, tears: 1.4 },
};
/** Size for which `amount` says how thick a cloud is, and how much thinner it gets while it grows. */
const USUAL_SIZE = 100;
const DILUTION = 1.25;
/** Thinner than this and it is gone. */
const FAINT = 0.06;
/** Steps of the size per second in still air and for every unit of speed of the air, for a cloud of the usual size. */
const GROWTH = 5;
const TORN_GROWTH = 0.032;
const MOST_TORN = 1000;
const MOST_SIZE = 260;
/** Speed of the small whirls in the air: always, and as a share of the fastest air that has just passed. They go on for some seconds after it. */
const STIR = 13;
const STIR_SHARE = 0.17;
const CALMING = 1.3;
/** A tornado takes its own air along: dust in it knows nothing of the steady wind outside. It is lifted the more the higher it is already, up to this height, and not above that one. */
const WHIRL_FOOT = 420;
const WHIRL_TOP = [450, 1000] as const;
/** So much faster it thins out up there: more and more air shares it. */
const WHIRL_THINS = 9;
/** Share of the wind in the open that `airField` gives a place close to the ground, and height from which on it is all of it. */
const NEAR_GROUND = 0.8;
const OPEN_HEIGHT = 300;
/** Share of the air that has no other way out than up where it is slowed down, and the part of its speed that it keeps then. */
const PILES = 1.1;
const MOST_LIFT = 0.6;
/** How much the difference between the speed of the air above and in a cloud turns it over, and the most, in radians per second. */
const ROLLS = 0.5;
const MOST_ROLL = 4.5;
/** Height of a sheet that rushes over the ground, as a share of its radius. For one that has risen see `Nature.round`. */
const FLAT = 0.16;
/** Longest it gets in a strong wind, and the speed for it. It is drawn out at once, and what has been drawn out comes together again slowly. */
const LONGEST = 3;
const STRETCHING = 650;
const DRAWN_OUT = 3;
const COMES_BACK = 0.3;
/** Seconds from which on it comes to rest faster and faster. */
const OLD = 6;
/** What a boot or a wheel throws up is coarse and comes down soon: size at which it does twice as fast. */
const COARSE = 55;
/** Every cloud looks around once in so many frames. */
const TURNS = 4;
const clamp = (value: number) => (value > 0 ? (value < 1 ? value : 1) : 0);
/** What the clouds have to know of the battlefield. */
export interface DustWorld {
    readonly ground: Pick<GroundModel, "floorY" | "roofY" | "isWater">;
    readonly air: Pick<AirField, "at">;
    readonly wind: Readonly<Wind>;
    readonly random: Pick<VfxRandom, "next">;
    readonly weather: { readonly rain: number; readonly whirl?: Whirl };
}
/**
 * Dust in the air, as large soft clouds that only the air moves. Every one of them asks `airField` for the wind where it is, takes
 * over its speed with a delay, gets longer in it, grows and thins out. Where the air is slowed down it has to go up, and the dust with it:
 * so the rim of the wash of a rotor rises, a front heaps up at a wall, and what the pull back of an explosion brings together becomes a cloud.
 * Fixed number of places, nothing is allocated while it runs, and without clouds it costs nothing.
 */
export class DustClouds {
    count = 0;
    limit: number;
    readonly x: Float32Array;
    readonly y: Float32Array;
    readonly z: Float32Array;
    readonly vx: Float32Array;
    readonly vy: Float32Array;
    readonly vz: Float32Array;
    /** Radius in world units, across its way. */
    readonly size: Float32Array;
    /** Its height and its length along its way as shares of that. */
    readonly tall: Float32Array;
    readonly long: Float32Array;
    /** Its way over the ground, length 1. */
    readonly wayX: Float32Array;
    readonly wayZ: Float32Array;
    /** Dust in it: how much it hides through its middle at the usual size. */
    readonly amount: Float32Array;
    /** How far it has rolled over, in radians, and how fast it does. */
    readonly roll: Float32Array;
    readonly spin: Float32Array;
    /** 0 to 1, a number of its own. */
    readonly seed: Float32Array;
    readonly age: Float32Array;
    /** Ground below it. */
    readonly floor: Float32Array;
    /** 0xRRGGBB, as in full daylight. */
    readonly color: Uint32Array;
    /** Share of the sun that the others leave it, and how dark its shadow is, both from `DustLight`. */
    readonly light: Float32Array;
    readonly dark: Float32Array;
    private readonly lift: Float32Array;
    /** Speed of the whirls in it. */
    private readonly unrest: Float32Array;
    /** Radius with which it was thrown up. */
    private readonly first: Float32Array;
    private readonly grain: Uint8Array;
    /** The air around it when it was asked for the last time. */
    private readonly airX: Float32Array;
    private readonly airY: Float32Array;
    private readonly airZ: Float32Array;
    private readonly lists: (Float32Array | Uint32Array | Uint8Array)[];
    private time = 0;
    private beat = 0;
    /** Where the tornado was, and how fast it goes. */
    private whirlX = NaN;
    private whirlZ = NaN;
    private whirlVx = 0;
    private whirlVz = 0;
    constructor(readonly capacity: number, private readonly world: DustWorld) {
        const list = () => new Float32Array(capacity);
        this.limit = capacity;
        this.lists = [
            this.x = list(), this.y = list(), this.z = list(), this.vx = list(), this.vy = list(), this.vz = list(),
            this.size = list(), this.tall = list(), this.long = list(), this.wayX = list(), this.wayZ = list(), this.amount = list(),
            this.roll = list(), this.spin = list(), this.seed = list(), this.age = list(), this.floor = list(), this.lift = list(),
            this.light = list(), this.dark = list(), this.first = list(), this.unrest = list(),
            this.airX = list(), this.airY = list(), this.airZ = list(), this.color = new Uint32Array(capacity), this.grain = new Uint8Array(capacity),
        ];
    }
    setLimit(limit: number): void {
        this.limit = Math.min(limit, this.capacity);
        this.count = Math.min(this.count, this.limit);
    }
    /** 1 as long as there is room for many more, 0 when all places are taken. */
    get room(): number {
        return clamp((1 - this.count / Math.max(1, this.limit)) * 2);
    }
    /**
     * Throws up a cloud. Its lower half may lie in the ground.
     * @param size Radius in world units
     * @param thickness How much of what is behind it a look through its middle finds covered: 0.5 = a veil, 3 = nearly nothing is seen
     * @param color 0xRRGGBB as in full daylight
     * @param isNeeded Takes the place of a thinner one when there is no room
     */
    raise(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, thickness: number, color: number, grain: Grain = Grain.Dust, isNeeded = false): boolean {
        let i = this.count;
        if (i < this.limit) {
            this.count++;
        }
        else if (!isNeeded || (i = this.findThin(thickness)) < 0) {
            return false;
        }
        const { random, ground } = this.world, speed = Math.hypot(vx, vz), angle = random.next() * Math.PI * 2;
        this.x[i] = x;
        this.y[i] = y;
        this.z[i] = z;
        this.vx[i] = vx;
        this.vy[i] = vy;
        this.vz[i] = vz;
        this.size[i] = this.first[i] = size;
        this.floor[i] = ground.floorY(x, z, y);
        this.tall[i] = FLAT + (NATURES[grain].round - FLAT) * clamp((y - this.floor[i]) / size - 0.4 + Math.max(0, vy) / 500);
        this.long[i] = 1 + (LONGEST - 1) * 0.6 * clamp(speed / STRETCHING);
        this.wayX[i] = speed > 1 ? vx / speed : Math.cos(angle);
        this.wayZ[i] = speed > 1 ? vz / speed : Math.sin(angle);
        this.amount[i] = thickness * (size / USUAL_SIZE) ** DILUTION;
        this.roll[i] = random.next() * Math.PI * 2;
        this.spin[i] = this.lift[i] = this.age[i] = 0;
        this.unrest[i] = speed;
        this.seed[i] = random.next();
        this.light[i] = this.dark[i] = 1;
        this.color[i] = color;
        this.grain[i] = grain;
        return true;
    }
    /** How much of what is behind it a look through its middle finds covered. */
    thicknessOf(i: number): number {
        return Math.max(0, this.amount[i] * (USUAL_SIZE / this.size[i]) ** DILUTION - FAINT) * clamp(this.age[i] * 7);
    }
    /** 0 = just thrown up, 1 = only shreds of it are left. */
    wornOf(i: number): number {
        const passed = this.age[i] / NATURES[this.grain[i] as Grain].tears;
        return passed / (1 + passed);
    }
    /** @param dt Seconds at match speed */
    update(dt: number): void {
        if (!this.count || dt <= 0) {
            return;
        }
        const { x, y, z, vx, vy, vz, size, tall, long, amount, roll, spin, seed, age, floor, lift, first, unrest, grain, airX, airY, airZ } = this;
        const { ground, air, weather } = this.world, time = this.time += dt, { whirl } = weather;
        this.followWhirl(whirl, dt);
        this.beat = (this.beat + 1) % TURNS;
        const calmer = Math.exp(-dt * CALMING);
        for (let i = 0; i < this.count;) {
            const nature = NATURES[grain[i] as Grain], radius = size[i];
            age[i] += dt;
            // A cloud is slow to follow, so half of them ask in this frame and the other half in the next one.
            if ((i + this.beat) & 1 && age[i] > dt * 1.5) {
                flow.x = airX[i];
                flow.y = airY[i];
                flow.z = airZ[i];
            }
            else {
                air.at(x[i], y[i], z[i], flow);
                airX[i] = flow.x;
                airY[i] = flow.y;
                airZ[i] = flow.z;
            }
            const high = y[i] - floor[i], spread = whirl ? this.goWith(whirl, x[i], z[i], high) : 0;
            const fast = Math.sqrt(flow.x * flow.x + flow.z * flow.z);
            if ((i + this.beat) % TURNS === 0) {
                this.lookAround(i, fast);
            }
            // Whirls that neighbours share: they tear a sheet into tongues instead of shaking every cloud for itself.
            const a = x[i] * 0.0075 + time * 0.8, b = z[i] * 0.0075 - time * 0.7, own = seed[i] * 1.6, wild = unrest[i] = Math.max(unrest[i] * calmer, fast + Math.abs(flow.y));
            const stir = STIR + STIR_SHARE * wild;
            const goalX = flow.x + Math.sin(b * 1.9 + 1.7 * Math.sin(a * 1.1 + own)) * stir;
            const goalZ = flow.z + Math.sin(a * 1.7 + 1.7 * Math.sin(b * 1.3 + own + 2)) * stir;
            const goalY = flow.y + lift[i] - nature.sinks + Math.sin(a * 1.3 + b + own * 3) * stir * 0.7;
            const near = 1 - Math.exp(-dt / (nature.lag * (0.6 + radius / 160)));
            vx[i] += (goalX - vx[i]) * near;
            vy[i] += (goalY - vy[i]) * near;
            vz[i] += (goalZ - vz[i]) * near;
            this.move(i, dt, ground);
            const speed = Math.sqrt(vx[i] * vx[i] + vz[i] * vz[i]), soon = Math.min(1, dt * 2.2);
            tall[i] += (FLAT + (nature.round - FLAT) * clamp(0.75 * high / radius + 0.35 * (1 - fast / 450)) - tall[i]) * soon;
            const drawn = 1 + (LONGEST - 1) * clamp(speed / STRETCHING) - long[i];
            long[i] += drawn * Math.min(1, dt * (drawn > 0 ? DRAWN_OUT : COMES_BACK));
            if (speed > 12) {
                this.turnTo(i, vx[i] / speed, vz[i] / speed, Math.min(1, dt * (1 + speed / 90)));
            }
            roll[i] += spin[i] * dt;
            size[i] = Math.min(MOST_SIZE, radius + (GROWTH + TORN_GROWTH * Math.min(MOST_TORN, wild)) * Math.sqrt(radius / USUAL_SIZE) * dt);
            const still = 1 / (1 + fast / 260), rests = nature.rests * (0.35 + 0.65 * still + spread) * (1 + COARSE / first[i] + Math.max(0, age[i] - OLD) * 0.28) + weather.rain * 1.4;
            amount[i] *= 1 - Math.min(0.9, rests * dt);
            if (amount[i] * (USUAL_SIZE / size[i]) ** DILUTION < FAINT) {
                this.remove(i);
                continue;
            }
            i++;
        }
    }
    clear(): void {
        this.count = 0;
    }
    private followWhirl(whirl: Whirl | undefined, dt: number): void {
        const soon = Math.min(1, dt * 2);
        if (whirl && Math.abs(whirl.x - this.whirlX) + Math.abs(whirl.z - this.whirlZ) < 200) {
            this.whirlVx += ((whirl.x - this.whirlX) / dt - this.whirlVx) * soon;
            this.whirlVz += ((whirl.z - this.whirlZ) / dt - this.whirlVz) * soon;
        }
        else {
            this.whirlVx = this.whirlVz = 0;
        }
        this.whirlX = whirl?.x ?? NaN;
        this.whirlZ = whirl?.z ?? NaN;
    }
    /** Changes `flow` for a place in a tornado. @returns How much faster it thins out there */
    private goWith(whirl: Whirl, x: number, z: number, high: number): number {
        const { wind } = this.world, dx = x - whirl.x, dz = z - whirl.z, far = (dx * dx + dz * dz) / (whirl.radius * whirl.radius);
        if (far >= 1) {
            return 0;
        }
        const inside = (1 - far) * whirl.strength, share = NEAR_GROUND + (1 - NEAR_GROUND) * clamp(high / OPEN_HEIGHT);
        flow.x += (this.whirlVx - wind.x * share) * inside;
        flow.z += (this.whirlVz - wind.z * share) * inside;
        flow.y *= Math.min(1, high / WHIRL_FOOT) * clamp((WHIRL_TOP[1] - high) / (WHIRL_TOP[1] - WHIRL_TOP[0]));
        return WHIRL_THINS * clamp(high / WHIRL_TOP[1]);
    }
    /** What changes slowly: the ground, where the air is slowed down, and how it turns a cloud over. `flow` is that of its place. */
    private lookAround(i: number, fast: number): void {
        const { x, y, z, size, lift, spin, floor } = this, { air, ground } = this.world, radius = size[i];
        floor[i] = ground.floorY(x[i], z[i], y[i]);
        let goal = 0, turn = 0;
        if (fast > 50) {
            const dirX = flow.x / fast, dirZ = flow.z / fast, ahead = 40 + radius * 0.7, above = radius * 0.6, up = flow.y;
            air.at(x[i] + dirX * ahead, y[i], z[i] + dirZ * ahead, next);
            const slowed = fast - next.x * dirX - next.z * dirZ;
            goal = Math.min(fast * MOST_LIFT, Math.max(0, slowed / ahead) * (Math.max(0, y[i] - floor[i]) + radius) * PILES) - Math.max(0, up);
            air.at(x[i], y[i] + above, z[i], next);
            turn = (next.x * dirX + next.z * dirZ - fast) / above * ROLLS + 0.12 * fast / radius;
        }
        lift[i] += (Math.max(0, goal) - lift[i]) * 0.5;
        spin[i] += (Math.max(-MOST_ROLL, Math.min(MOST_ROLL, turn)) - spin[i]) * 0.4;
    }
    /** Walls hold it up: it slides along them and climbs. */
    private move(i: number, dt: number, ground: DustWorld["ground"]): void {
        const { x, y, z, vx, vy, vz, size, tall, floor } = this, toX = x[i] + vx[i] * dt, toZ = z[i] + vz[i] * dt;
        const roof = ground.roofY(toX, toZ);
        if (roof > y[i] && ground.roofY(x[i], z[i]) <= y[i]) {
            const isFreeX = ground.roofY(toX, z[i]) <= y[i], isFreeZ = ground.roofY(x[i], toZ) <= y[i];
            const hit = Math.hypot(isFreeX ? 0 : vx[i], isFreeZ ? 0 : vz[i]);
            vy[i] = Math.max(vy[i], hit * 0.5);
            if (isFreeX) {
                x[i] = toX;
            }
            else {
                vx[i] *= -0.15;
            }
            if (isFreeZ && !isFreeX) {
                z[i] = toZ;
            }
            else {
                vz[i] *= isFreeZ ? 1 : -0.15;
            }
        }
        else {
            x[i] = toX;
            z[i] = toZ;
        }
        y[i] += vy[i] * dt;
        const least = Math.max(floor[i], roof > floor[i] && roof <= y[i] + 1 ? roof : floor[i]) + size[i] * tall[i] * 0.38;
        if (y[i] < least) {
            y[i] += (least - y[i]) * Math.min(1, dt * 9);
            vy[i] = Math.max(0, vy[i]);
        }
    }
    private turnTo(i: number, x: number, z: number, share: number): void {
        const { wayX, wayZ } = this, toX = wayX[i] + (x - wayX[i]) * share, toZ = wayZ[i] + (z - wayZ[i]) * share, length = Math.sqrt(toX * toX + toZ * toZ);
        if (length > 0.05) {
            wayX[i] = toX / length;
            wayZ[i] = toZ / length;
        }
        else {
            // Right about: it may just as well point the other way.
            wayX[i] = x;
            wayZ[i] = z;
        }
    }
    /** One that nobody misses, out of a few. */
    private findThin(thickness: number): number {
        let found = -1, least = thickness * 0.6;
        for (let tries = 0; tries < 6; tries++) {
            const i = Math.floor(this.world.random.next() * this.count), own = this.thicknessOf(i);
            if (own < least) {
                least = own;
                found = i;
            }
        }
        return found;
    }
    private remove(i: number): void {
        const last = --this.count;
        if (i !== last) {
            for (const list of this.lists) {
                list[i] = list[last];
            }
        }
    }
}
const flow: Flow = { x: 0, y: 0, z: 0 };
const next: Flow = { x: 0, y: 0, z: 0 };
