import type { Flow } from "../air/AirField";
import type { VfxContext } from "../core/VfxContext";
import type { Hulls } from "./Hulls";
export interface Way {
    x: number;
    z: number;
}
/** One train of eddies: water that runs to and fro across its own direction. */
interface Eddies extends Way {
    /** Radians per world unit and per second. */
    width: number;
    pace: number;
    speed: number;
}
/** Water that comes up from below, takes what floats there with it and runs off to all sides. */
interface Well extends Way {
    reach: number;
    age: number;
    seconds: number;
}
const TAU = Math.PI * 2;
/** Length in world units, seconds until the pattern comes back, world units per second. */
const EDDIES = [
    createEddies(0.4, 2600, 97, 5.5),
    createEddies(1.9, 1450, 61, 5),
    createEddies(3.3, 760, 43, 4.2),
];
const CURRENT_SPEED = 6;
/** Seconds in which the current turns to one side and back. */
const TURN_SECONDS = 170;
const TURN = 1.1;
/** Share of the wind that moves the uppermost water. */
const WIND_SHARE = 0.026;
/** The same for gusts, rotors, whirls and explosions, which hit the water steeply. World units above it at which they are felt, and the fastest that they carry something. */
const GUST_SHARE = 0.05;
const LOW = 12;
const FASTEST = 130;
/** World units per second of air that stirs the water as much as it can. */
const TEARING = 1200;
/** How far a ship moves the water: beside it in half widths, in front and behind in half lengths. */
const BESIDE = 2.6;
const AHEAD = 1.15;
const BEHIND = 3;
/** Speeds of the water beside and behind a ship, compared with its own. */
const ASIDE = 0.34;
const ALONG = 0.2;
/** Speed from which a ship churns the water as much as it can. */
const FAST = 260;
const MAX_WELLS = 8;
/** World units per second at the edge of a fresh well, and how many times farther it is felt. */
const WELL_SPEED = 30;
const WELL_FAR = 5;
/** World units per second at the usual pace of a river, and what is left there of the current that wanders about. */
const RIVER_SPEED = 36;
const WANDERING = 0.4;
const river: Way = { x: 0, z: 0 };
/**
 * Where open water carries things: a current that slowly turns with eddies in it, the wind, and
 * ships that push everything aside. Any place can be asked at any time.
 */
export class SeaFlow {
    private time: number;
    private wells: Well[] = [];
    private readonly air: Flow = { x: 0, y: 0, z: 0 };
    /** Mean direction of the current in radians. */
    readonly heading: number;
    constructor(private ctx: VfxContext, private hulls: Hulls) {
        this.time = ctx.random.range(0, 1000);
        this.heading = ctx.random.next() * TAU;
    }
    follow(hulls: Hulls): void {
        this.hulls = hulls;
    }
    update(dt: number): void {
        this.time += dt;
        this.wells.forEach((well) => well.age += dt);
        this.wells = this.wells.filter(({ age, seconds }) => age < seconds);
    }
    addWell(x: number, z: number, reach: number, seconds: number): void {
        if (this.wells.length >= MAX_WELLS) {
            this.wells.shift();
        }
        this.wells.push({ x, z, reach, seconds, age: 0 });
    }
    /**
     * World units per second at a place.
     * @param sail Share of the wind that something catches above the water, 0 for a film on it
     * @returns How hard a rotor, a gust, a whirl or an explosion blows there, 0 to 1
     */
    carry(x: number, z: number, sail: number, target: Way): number {
        const { time, ctx: { wind, water: { current } } } = this;
        const heading = this.heading + TURN * Math.sin((time / TURN_SECONDS) * TAU);
        let speed = CURRENT_SPEED;
        river.x = river.z = 0;
        if (current && !current.isStill) {
            current.at(x, z, river);
            speed *= 1 - (1 - WANDERING) * Math.min(1, Math.hypot(river.x, river.z));
        }
        target.x = Math.cos(heading) * speed + river.x * RIVER_SPEED + wind.x * (WIND_SHARE + sail);
        target.z = Math.sin(heading) * speed + river.z * RIVER_SPEED + wind.z * (WIND_SHARE + sail);
        for (const eddy of EDDIES) {
            const speed = Math.cos((x * eddy.x + z * eddy.z) * eddy.width + time * eddy.pace) * eddy.speed;
            target.x += eddy.z * speed;
            target.z -= eddy.x * speed;
        }
        for (const well of this.wells) {
            const dx = x - well.x;
            const dz = z - well.z;
            const distance = Math.hypot(dx, dz) / well.reach;
            if (distance > 0 && distance < WELL_FAR) {
                const speed = (WELL_SPEED * (1 - well.age / well.seconds) * Math.min(distance, 1 / distance)) / (distance * well.reach);
                target.x += dx * speed;
                target.z += dz * speed;
            }
        }
        return this.blow(x, z, sail, target);
    }
    /** Air that is not the steady wind. */
    private blow(x: number, z: number, sail: number, target: Way): number {
        const { air, ctx } = this;
        if (!ctx.air.extraAt(x, ctx.ground.mapY(x, z) + LOW, z, air)) {
            return 0;
        }
        const speed = Math.hypot(air.x, air.z), share = Math.min(GUST_SHARE + sail, FASTEST / (speed || 1));
        target.x += air.x * share;
        target.z += air.z * share;
        return Math.min(1, speed / TEARING);
    }
    /** Adds what ships that pass do. Returns how much they churn the water here, 0 to 1. */
    stir(x: number, z: number, target: Way): number {
        let most = 0;
        for (const hull of this.hulls.list.values()) {
            const dx = x - hull.x;
            const dz = z - hull.z;
            const along = dx * hull.dirX + dz * hull.dirZ;
            const across = dz * hull.dirX - dx * hull.dirZ;
            const distance = Math.hypot(along / (hull.length * (along > 0 ? AHEAD : BEHIND)), across / (hull.width * BESIDE));
            if (distance < 1 && hull.speed > 1) {
                const share = 1 - distance * distance;
                const side = (across < 0 ? -1 : 1) * hull.speed * ASIDE * share;
                const drag = hull.speed * ALONG * share;
                target.x += hull.dirX * drag - hull.dirZ * side;
                target.z += hull.dirZ * drag + hull.dirX * side;
                most = Math.max(most, share * Math.min(1, hull.speed / FAST));
            }
        }
        return most;
    }
}
function createEddies(angle: number, length: number, seconds: number, speed: number): Eddies {
    return { x: Math.cos(angle), z: Math.sin(angle), width: TAU / length, pace: TAU / seconds, speed };
}
