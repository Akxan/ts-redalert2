import type { GroundModel } from "../../core/GroundModel";
import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import type { VfxRandom } from "../../core/VfxRandom";
import type { ViewWindow } from "../../core/ViewWindow";
import { AirKind, type AirField, type Flow } from "../AirField";
import { FRONT_GROWTH, FRONT_LENGTH } from "../front";
import { type DustClouds, Grain } from "./DustClouds";
import type { LooseGround } from "./LooseGround";
/** What it has to know of the battlefield. */
export interface LifterWorld {
    readonly air: Pick<AirField, "at" | "forEachSource">;
    readonly ground: Pick<GroundModel, "mapY" | "roofY">;
    readonly view: Pick<ViewWindow, "contains">;
    readonly random: Pick<VfxRandom, "next" | "round">;
}
/** Tells about every place where the air has torn something off, for what jumps and rolls there. `force` 0 to 1, `sweeps`: it leaves a trace on the ground. */
export type Torn = (loose: LooseGround, x: number, z: number, flow: Readonly<Flow>, force: number, sweeps: boolean) => void;
/** Height above the ground at which the air grips. */
const GRIP = 12;
/** No ground lets go of anything in slower air. World units per second. */
const SLOWEST = 250;
/** World units around the view in which dust is still raised. */
const MARGIN = 500;
/** Sizes of the clouds that a steady wind raises, by its reach, and tries per second for as much ground as one of them covers. */
const STEADY_SIZE = { least: 24, share: 0.036, most: 95 } as const;
const STEADY_RATE = 0.6;
/** The same for the front of an explosion, how far apart the clouds of its ring are, in sizes, and how thin a sheet it is that it lifts. */
const FRONT_SIZE = { least: 24, share: 0.09, most: 150 } as const;
const FRONT_APART = 1.8;
/** Close to the fire it tears out heaps, far away only a skin: thickness at strength 0, and what a strength of 1 adds. */
const FRONT_THIN = [0.22, 0.6] as const;
/** How thick a cloud is that air raises which is just fast enough, and what the fastest air adds. */
const THICKNESS = [0.4, 2.5] as const;
/** The blow itself throws up more than the wind behind it: as much as air that is faster by this. */
const JOLT = 1.6;
/** The pull back of an explosion as large as this sweeps the ground once more, on its way in. */
const PULLING = 700;
const PULL_RATE = 0.3;
/** A jet and the trail of what has passed are narrow: how far they spread, as a share of the way, and tries for as much ground as one cloud covers. */
const SPREAD = 0.16;
const STREAM_SIZE = { least: 15, share: 0.042, most: 75 } as const;
const STREAM_RATE = 2.4;
/** Tries per frame altogether. Every one of them looks at the ground once. */
const MOST_TRIES = 130;
/** Angle between two tries: the golden one never comes back to the same place. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Speed above that at which the ground gives way at which as much as possible flies, as a share of it. */
const FULL_FORCE = 1.9;
/**
 * No two of them are alike: the least one and what the largest adds, as shares of the usual size, how rare the large ones are, and
 * how thick the least and the largest are. A few wide veils, many small dense tongues: so nobody sees where one ends and the next begins.
 */
const UNEVEN = { least: 0.55, more: 1.35, rare: 2.5, dense: 1.1, thin: 0.6 } as const;
/** Between them hangs what is finer: how often one comes with a cloud, how much wider and thinner it is, and how much slower it starts. */
const HAZE = { chance: 0.45, size: 1.7, thickness: 0.5, share: 0.75 } as const;
/**
 * What has climbed at the edge of a wash is drawn back in above the blades and comes down through them again: that is what closes in on a
 * machine until it hangs in its own dust. Share of the clouds that do so per second, the ring they come from and the height above the blades
 * where they cross over as shares of the reach, how much of such a cloud goes along, how much wider it is, and its speed.
 */
const FOLD = { share: 0.04, from: 0.4, to: 0.92, above: 0.13, thickness: 0.5, thinnest: 0.05, size: 1.1, speed: 190 } as const;
const clamp = (value: number) => (value > 0 ? (value < 1 ? value : 1) : 0);
interface Sizes {
    readonly least: number;
    readonly share: number;
    readonly most: number;
}
const sizeOf = ({ least, share, most }: Sizes, reach: number) => Math.min(most, least + reach * share);
/**
 * Raises the dust of the ground wherever the air is fast enough for it, whoever moves the air: it looks at places below every
 * rotor, along the front of every explosion, behind every jet, asks the field how fast the air is there and the ground what lies loose.
 */
export class DustLifter {
    onTorn?: Torn;
    /** 1 = as much as is good for level High. */
    detail = 1;
    private dt = 0;
    private tries = 0;
    private turn = 0;
    constructor(private readonly world: LifterWorld, private readonly clouds: DustClouds, private readonly loose: LooseGround) { }
    /** @param dt Seconds at match speed */
    update(dt: number): void {
        this.dt = dt;
        this.tries = MOST_TRIES;
        if (dt > 0) {
            this.world.air.forEachSource(this.visit);
        }
    }
    private readonly visit = (x: number, z: number, reach: number, strength: number, kind: AirKind, before: number, y: number): void => {
        if (strength < 0.03 || reach < 1 || !this.world.view.contains(x, y, z, (reach + MARGIN) / PIXEL_IN_WORLD)) {
            return;
        }
        switch (kind) {
            case AirKind.Blast:
                this.ring(x, y, z, before, reach, strength);
                if (reach > PULLING) {
                    this.blowOver(x, z, reach * 0.8, PULL_RATE);
                }
                break;
            case AirKind.Jet:
                this.stream(x, y, z, reach, 1);
                break;
            case AirKind.Wake:
                this.stream(x, y, z, reach, -1);
                break;
            case AirKind.Wash:
                this.blowOver(x, z, reach, 1);
                this.fold(x, y, z, reach);
                break;
            default:
                this.blowOver(x, z, reach, 1);
        }
    };
    /** The front of an explosion tears off a thin sheet that runs away with it. One that goes off in the air meets the ground later. */
    private ring(x: number, y: number, z: number, from: number, to: number, strength: number): void {
        const { random, ground } = this.world, high = Math.max(0, y - ground.mapY(x, z));
        if (high >= to) {
            return;
        }
        const size = sizeOf(FRONT_SIZE, to), apart = size * FRONT_APART, onGround = (way: number) => Math.sqrt(Math.max(0, way * way - high * high));
        // Where the push is strongest right now. It has been as strong as that at every place that it has just gone over.
        const start = random.next() * Math.PI * 2, crest = onGround(to - 0.1 * (FRONT_LENGTH + FRONT_GROWTH * to));
        from = onGround(from);
        to = onGround(to);
        const count = this.claim((Math.PI * (to * to - from * from)) / (apart * apart)), thin = FRONT_THIN[0] + FRONT_THIN[1] * strength;
        for (let i = 0; i < count; i++) {
            const angle = start + ((i + 0.6 * random.next()) / count) * Math.PI * 2, far = from + (to - from) * random.next(), inwards = far - crest;
            this.lift(x + Math.cos(angle) * far, z + Math.sin(angle) * far, size, 0.7, Math.cos(angle) * inwards, Math.sin(angle) * inwards, strength > 0.15, thin, JOLT);
        }
    }
    /** Air that blows on. The places are spread evenly, more of them close to the middle, where it is strongest. */
    blowOver(x: number, z: number, reach: number, rate: number): void {
        const { random } = this.world, size = sizeOf(STEADY_SIZE, reach), count = this.claim((reach / size) ** 2 * STEADY_RATE * rate * this.dt);
        for (let i = 0; i < count; i++) {
            const angle = (this.turn = (this.turn + GOLDEN) % (Math.PI * 2)) + 0.4 * random.next(), far = reach * random.next() ** 0.75;
            this.lift(x + Math.cos(angle) * far, z + Math.sin(angle) * far, size, 0.6, 0, 0, false);
        }
    }
    private fold(x: number, y: number, z: number, reach: number): void {
        const { clouds, world: { random } } = this;
        for (let count = random.round(clouds.count * FOLD.share * this.dt); count > 0; count--) {
            const i = Math.floor(random.next() * clouds.count), dx = clouds.x[i] - x, dz = clouds.z[i] - z, far = Math.hypot(dx, dz), thickness = clouds.thicknessOf(i) * FOLD.thickness;
            if (thickness > FOLD.thinnest && far > FOLD.from * reach && far < FOLD.to * reach && Math.abs(clouds.y[i] - y) < reach / 2) {
                const back = FOLD.speed / far;
                clouds.raise(x + dx * 0.85, y + FOLD.above * reach * (0.6 + 0.8 * random.next()), z + dz * 0.85, -dx * back, 0, -dz * back, clouds.size[i] * FOLD.size, thickness, clouds.color[i], Grain.Dust);
            }
        }
    }
    /** A jet, or the air behind something that has passed: it blows along a line. The air at its beginning shows the way. @param way 1 = with the air, -1 = to where it came from */
    private stream(x: number, y: number, z: number, reach: number, way: number): void {
        const { air, ground, random } = this.world;
        if (y - ground.mapY(x, z) > reach * 0.7) {
            return;
        }
        air.at(x, y, z, flow);
        const speed = Math.sqrt(flow.x * flow.x + flow.z * flow.z);
        if (speed < SLOWEST) {
            return;
        }
        const dirX = flow.x / speed * way, dirZ = flow.z / speed * way, size = sizeOf(STREAM_SIZE, reach);
        for (let count = this.claim((reach * reach * SPREAD) / (size * size) * STREAM_RATE * this.dt); count > 0; count--) {
            const far = reach * random.next(), side = (random.next() * 2 - 1) * (size + far * SPREAD);
            this.lift(x + dirX * far - dirZ * side, z + dirZ * far + dirX * side, size, 0.6, 0, 0, false);
        }
    }
    /**
     * Looks at one place and raises its dust if the air is fast enough.
     * @param size Radius of the cloud in world units
     * @param share Of the speed of the air that the dust has at once
     * @param inX, inZ So far away from there the air is asked
     * @param thin Factor on how thick it is, @param jolt Factor on how hard the air pulls
     * @param sweeps False for the wind of the weather: it leaves no trace, and the map of the marks sleeps as long as there are none
     */
    lift(x: number, z: number, size: number, share: number, inX: number, inZ: number, isNeeded: boolean, thin = 1, jolt = 1, sweeps = true): boolean {
        const { world: { air, random, ground }, loose, clouds } = this;
        air.at(x - inX, Math.max(ground.mapY(x, z), ground.roofY(x, z)) + GRIP, z - inZ, flow);
        const speed = Math.sqrt(flow.x * flow.x + flow.z * flow.z);
        if (speed * jolt < SLOWEST || !loose.read(x, z)) {
            return false;
        }
        const force = clamp((speed * jolt - loose.holds) / (loose.holds * FULL_FORCE));
        if (force <= 0 || random.next() > force * 0.7 + loose.amount * 0.5) {
            return false;
        }
        this.onTorn?.(loose, x, z, flow, force, sweeps);
        const large = random.next() ** UNEVEN.rare, wide = size * (UNEVEN.least + UNEVEN.more * large);
        const thickness = (THICKNESS[0] + THICKNESS[1] * force) * loose.amount ** 0.85 * thin * (UNEVEN.dense + (UNEVEN.thin - UNEVEN.dense) * large);
        if (thickness > 0.05) {
            const vx = flow.x * share, vy = Math.max(0, flow.y) * share, vz = flow.z * share;
            clouds.raise(x, loose.y + wide * 0.12, z, vx, vy, vz, wide, thickness, loose.color, loose.grain, isNeeded);
            if (loose.grain !== Grain.Meadow && random.next() < HAZE.chance) {
                clouds.raise(x, loose.y + wide * 0.2, z, vx * HAZE.share, vy + 12 * force, vz * HAZE.share, wide * HAZE.size, thickness * HAZE.thickness, loose.color, loose.grain);
            }
            loose.take(force * 0.12);
        }
        return true;
    }
    /** How many tries this frame still has for somebody. */
    private claim(count: number): number {
        const given = Math.min(this.tries, this.world.random.round(count * this.detail * this.clouds.room));
        this.tries -= given;
        return given;
    }
}
const flow: Flow = { x: 0, y: 0, z: 0 };
