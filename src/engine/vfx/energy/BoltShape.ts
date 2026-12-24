import { PIXEL_RISE } from "../core/SpriteBatch";
import type { VfxRandom } from "../core/VfxRandom";
import { PIXEL_ASIDE, screenRight, screenUp, type Point } from "./ScreenLine";
export interface BoltOptions {
    /** Side branches of the main channel. */
    forks: number;
    /** Thinner channels that reach the target on their own way. */
    strands?: number;
    /** Side branches of side branches. */
    twigs?: number;
    /** How far it strays from the straight line, 1 = usual. */
    sway?: number;
    /** -1 to 1, side to which the whole channel bends. Keep it between two jumps of the same bolt. */
    bend?: number;
}
export interface Branch {
    /** Number of its first point. */
    start: number;
    /** Number of points. */
    count: number;
    /** 0 = reaches the target, 1 = fork, 2 = twig. */
    level: number;
}
export const MAX_BOLT_POINTS = 192;
export const MAX_CHANNEL_STEPS = 64;
const MAX_BRANCHES = 14;
/** Pixels between two kinks. */
const STEP = 8;
/** How much of the deviation is left for the next smaller kinks. */
const ROUGHNESS = 0.68;
/** The jagged way of a discharge, with branches. Buffers are reused, `build()` gives it a new shape. */
export class BoltShape {
    /** World position of every point: x, y, z. */
    readonly points = new Float32Array(MAX_BOLT_POINTS * 3);
    /** The first `branchCount` entries are in use, the main channel comes first. */
    readonly branches: Branch[] = Array.from({ length: MAX_BRANCHES }, () => ({ start: 0, count: 0, level: 0 }));
    branchCount = 0;
    pointCount = 0;
    private offsets = new Float32Array(MAX_CHANNEL_STEPS + 1);
    build(random: VfxRandom, from: Point, to: Point, { forks, strands = 0, twigs = 0, sway = 1, bend = 0 }: BoltOptions): void {
        this.branchCount = this.pointCount = 0;
        const right = screenRight(to.x - from.x, to.z - from.z);
        const up = screenUp(to.x - from.x, to.y - from.y, to.z - from.z);
        const length = Math.hypot(right, up);
        const main = this.addChannel(random, from, to, right, up, sway, bend, 0);
        if (!main || length < STEP * 3) {
            return;
        }
        for (let i = 0; i < strands; i++) {
            this.addChannel(random, from, to, right, up, sway * 1.5, -bend, 0);
        }
        for (let i = 0; i < forks; i++) {
            const at = Math.floor(main.count * random.range(0.08, 0.75));
            const reach = Math.min(80, length * (1 - at / main.count) * random.range(0.3, 0.7));
            const fork = this.addFork(random, main, at, right / length, up / length, reach, sway, 1);
            for (let twig = 0; fork && twig < twigs; twig++) {
                this.addFork(random, fork, Math.floor(fork.count * random.range(0.2, 0.7)), right / length, up / length,
                    reach * random.range(0.3, 0.6), sway, 2);
            }
        }
    }
    private addFork(random: VfxRandom, parent: Branch, at: number, dirX: number, dirY: number, reach: number, sway: number,
        level: number): Branch | undefined {
        const i = (parent.start + at) * 3;
        const start = { x: this.points[i], y: this.points[i + 1], z: this.points[i + 2] };
        const angle = random.sign() * random.range(0.4, 1.1);
        const right = (dirX * Math.cos(angle) - dirY * Math.sin(angle)) * reach;
        const up = (dirX * Math.sin(angle) + dirY * Math.cos(angle)) * reach;
        const end = { x: start.x + right * PIXEL_ASIDE, y: start.y + up * PIXEL_RISE, z: start.z - right * PIXEL_ASIDE };
        return this.addChannel(random, start, end, right, up, sway, 0, level);
    }
    private addChannel(random: VfxRandom, from: Point, to: Point, right: number, up: number, sway: number, bend: number,
        level: number): Branch | undefined {
        const length = Math.hypot(right, up);
        const steps = Math.min(MAX_CHANNEL_STEPS, Math.max(1, Math.ceil(length / STEP)));
        if (this.branchCount >= MAX_BRANCHES || this.pointCount + steps + 1 > MAX_BOLT_POINTS) {
            return undefined;
        }
        const { offsets, points } = this;
        const amount = Math.min(24, length * 0.17) * sway;
        offsets[0] = offsets[steps] = 0;
        this.displace(random, 0, steps, amount, bend * amount);
        const sideX = length ? -up / length : 0;
        const sideY = length ? right / length : 0;
        const start = this.pointCount;
        for (let step = 0; step <= steps; step++) {
            const t = step / steps;
            const side = offsets[step];
            const i = (start + step) * 3;
            points[i] = from.x + (to.x - from.x) * t + sideX * side * PIXEL_ASIDE;
            points[i + 1] = from.y + (to.y - from.y) * t + sideY * side * PIXEL_RISE;
            points[i + 2] = from.z + (to.z - from.z) * t - sideX * side * PIXEL_ASIDE;
        }
        this.pointCount += steps + 1;
        const branch = this.branches[this.branchCount++];
        branch.start = start;
        branch.count = steps + 1;
        branch.level = level;
        return branch;
    }
    private displace(random: VfxRandom, from: number, to: number, amount: number, shift: number): void {
        if (to - from < 2) {
            return;
        }
        const middle = (from + to) >> 1;
        this.offsets[middle] = (this.offsets[from] + this.offsets[to]) / 2 + shift + random.spread(amount);
        this.displace(random, from, middle, amount * ROUGHNESS, 0);
        this.displace(random, middle, to, amount * ROUGHNESS, 0);
    }
}
