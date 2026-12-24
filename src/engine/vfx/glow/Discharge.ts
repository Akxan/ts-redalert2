import type { VfxRandom } from "../core/VfxRandom";
import type { GlowStrokes } from "./GlowStrokes";
interface Spot {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
export interface DischargeShape {
    /** World units between two kinks. */
    step: number;
    /** How far it strays from the straight way, as a share of its length. */
    sway: number;
    /** Side branches, and thinner ones on each of these. */
    forks?: number;
    twigs?: number;
    /** World units that the whole channel hangs through upwards. */
    lift?: number;
    /** Side branches lean this way: -1 = down .. 1 = up. */
    lean?: number;
}
export interface DischargeLook {
    /** 0xRRGGBB */
    color: number;
    /** Half the width of the white core of the channel in world units. */
    core: number;
    power: number;
    /** How far the air around the channel glows, for all of it and close to its kinks. */
    reach: number;
    near: number;
    /** 0..1, how much dust shows in that light. */
    dust?: number;
    /** Share of the way that is there already. */
    grown?: number;
    /** 0..1, the channel falls into pieces. */
    broken?: number;
    nearer?: number;
}
interface Channel {
    first: number;
    count: number;
    /** 0 = reaches the goal, 1 = side branch, 2 = twig. */
    level: number;
    /** Share of the way of the main channel at which it leaves that. */
    from: number;
}
const MOST_POINTS = 420;
const MOST_CHANNELS = 40;
const MOST_STEPS = 96;
/** What is left of a deviation for the next smaller kinks. */
const ROUGHNESS = 0.6;
const LEVEL_POWER = [1, 0.62, 0.34];
/** Pieces of the way that glow as one. */
const WIDE_STEPS = 7;
const along = { x: 0, y: 0, z: 0 };
const side = { x: 0, y: 0, z: 0 };
const other = { x: 0, y: 0, z: 0 };
/** The way of an electric discharge through the air, with branches to all sides. Its buffers are used again. */
export class Discharge {
    /** x, y, z of every point. */
    readonly points = new Float32Array(MOST_POINTS * 3);
    readonly channels: Channel[] = Array.from({ length: MOST_CHANNELS }, () => ({ first: 0, count: 0, level: 0, from: 0 }));
    channelCount = 0;
    private pointCount = 0;
    private readonly aside = new Float32Array((MOST_STEPS + 1) * 2);
    build(random: VfxRandom, from: Spot, to: Spot, { step, sway, forks = 0, twigs = 0, lift = 0, lean = 0 }: DischargeShape): void {
        this.pointCount = this.channelCount = 0;
        const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
        if (length < 1) {
            return;
        }
        const main = this.addChannel(random, from.x, from.y, from.z, to.x, to.y, to.z, step, sway, lift, 0, 0);
        for (let i = 0; main && i < forks; i++) {
            const at = Math.min(0.92, (i + random.range(0.15, 0.95)) / forks * 0.92);
            const fork = this.addFork(random, main, at, length * (1 - at * 0.75) * random.range(0.16, 0.46), step * 0.85, sway * 1.25, lean, 1, at);
            for (let twig = 0; fork && twig < twigs; twig++) {
                this.addFork(random, fork, random.range(0.15, 0.8), length * random.range(0.05, 0.16), step * 0.7, sway * 1.4, lean, 2, at);
            }
        }
    }
    stroke(strokes: GlowStrokes, { color, core, power, reach, near, dust = 0, grown = 1, broken = 0, nearer = 24 }: DischargeLook, seed = 0): void {
        const { points, channels, channelCount } = this;
        for (let c = 0; c < channelCount; c++) {
            const { first, count, level, from } = channels[c], strength = LEVEL_POWER[level] * power;
            // Side branches grow at the same speed as the channel that they leave.
            const share = level ? (grown - from) * 1.6 : grown;
            if (share <= 0) {
                continue;
            }
            const steps = Math.min(count - 1, Math.ceil((count - 1) * share)), wide = level === 0 && reach > 0;
            for (let i = 0; i < steps; i++) {
                const a = (first + i) * 3, b = a + 3, gap = broken > 0 ? Math.min(1, Math.max(0, (hash(i, seed + c * 17) - broken) * 4)) : 1;
                const fade0 = level ? 1 - i / steps : 1, fade1 = level ? 1 - (i + 1) / steps : 1;
                strokes.add(points[a], points[a + 1], points[a + 2], points[b], points[b + 1], points[b + 2],
                    level ? core * 0.4 * fade0 : core, near, color, strength * gap * fade0, strength * gap * fade1, 0, nearer);
            }
            for (let i = 0; wide && i < steps; i += WIDE_STEPS) {
                const a = (first + i) * 3, b = (first + Math.min(steps, i + WIDE_STEPS)) * 3;
                strokes.add(points[a], points[a + 1], points[a + 2], points[b], points[b + 1], points[b + 2], 0, reach, color, strength * 0.9, strength * 0.9, dust, nearer);
            }
        }
    }
    /** @param share Of the way of the main channel */
    placeAt(share: number, place: { x: number; y: number; z: number }): void {
        const { first, count } = this.channels[0], i = (first + Math.round(Math.min(1, Math.max(0, share)) * (count - 1))) * 3;
        place.x = this.points[i];
        place.y = this.points[i + 1];
        place.z = this.points[i + 2];
    }
    private addFork(random: VfxRandom, { first, count }: Channel, at: number, reach: number, step: number, sway: number, lean: number, level: number, from: number): Channel | undefined {
        const { points } = this, index = Math.min(count - 2, Math.max(0, Math.floor(at * (count - 1)))), a = (first + index) * 3, z = (first + count - 1) * 3;
        toUnit(along, points[z] - points[a], points[z + 1] - points[a + 1], points[z + 2] - points[a + 2]);
        findSides();
        const turn = random.next() * Math.PI * 2, open = random.range(0.45, 1.15), cos = Math.cos(open), sin = Math.sin(open), u = Math.cos(turn) * sin, v = Math.sin(turn) * sin;
        return this.addChannel(random, points[a], points[a + 1], points[a + 2],
            points[a] + (along.x * cos + side.x * u + other.x * v) * reach, points[a + 1] + (along.y * cos + side.y * u + other.y * v + lean * 0.5) * reach,
            points[a + 2] + (along.z * cos + side.z * u + other.z * v) * reach, step, sway, 0, level, from);
    }
    private addChannel(random: VfxRandom, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, step: number, sway: number, lift: number, level: number, from: number): Channel | undefined {
        const length = Math.hypot(x1 - x0, y1 - y0, z1 - z0), steps = Math.min(MOST_STEPS, Math.max(2, Math.round(length / step)));
        if (this.channelCount >= MOST_CHANNELS || this.pointCount + steps + 1 > MOST_POINTS) {
            return undefined;
        }
        const { aside, points } = this, amount = Math.min(length * sway, 460);
        toUnit(along, x1 - x0, y1 - y0, z1 - z0);
        findSides();
        aside[0] = aside[1] = 0;
        aside[steps * 2] = aside[steps * 2 + 1] = 0;
        // The end of a side branch goes where it wants.
        this.displace(random, 0, steps, amount);
        const first = this.pointCount;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps, u = aside[i * 2], v = aside[i * 2 + 1], at = (first + i) * 3;
            points[at] = x0 + (x1 - x0) * t + side.x * u + other.x * v;
            points[at + 1] = y0 + (y1 - y0) * t + side.y * u + other.y * v + Math.sin(t * Math.PI) * lift;
            points[at + 2] = z0 + (z1 - z0) * t + side.z * u + other.z * v;
        }
        this.pointCount += steps + 1;
        const channel = this.channels[this.channelCount++];
        channel.first = first;
        channel.count = steps + 1;
        channel.level = level;
        channel.from = from;
        return channel;
    }
    private displace(random: VfxRandom, from: number, to: number, amount: number): void {
        if (to - from < 2) {
            return;
        }
        const { aside } = this, middle = (from + to) >> 1;
        for (let axis = 0; axis < 2; axis++) {
            aside[middle * 2 + axis] = (aside[from * 2 + axis] + aside[to * 2 + axis]) / 2 + random.spread(amount);
        }
        this.displace(random, from, middle, amount * ROUGHNESS);
        this.displace(random, middle, to, amount * ROUGHNESS);
    }
}
function hash(index: number, salt: number): number {
    const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
    return value - Math.floor(value);
}
function toUnit(to: { x: number; y: number; z: number }, x: number, y: number, z: number): void {
    const length = Math.hypot(x, y, z) || 1;
    to.x = x / length;
    to.y = y / length;
    to.z = z / length;
}
/** Two directions at right angles to `along` and to each other. */
function findSides(): void {
    const { x, y, z } = along;
    if (Math.abs(y) < 0.9) {
        toUnit(side, -z, 0, x);
    }
    else {
        toUnit(side, 0, z, -y);
    }
    other.x = y * side.z - z * side.y;
    other.y = z * side.x - x * side.z;
    other.z = x * side.y - y * side.x;
}
