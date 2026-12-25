import type { VfxRandom } from "../core/VfxRandom";
import type { HullCut } from "./hullCuts";
/** Points along the middle of an arm, from the one who has it to the tip. */
export const POINTS = 26;
const LAST = POINTS - 1;
/** Where it comes from: so far beside the hull, and so deep. */
const BESIDE = 44;
const DEEP = 84;
const LONGEST = 640;
const SHORTEST = 300;
/** Seconds in which it comes out of the water, in which it falls on the ship, and in which it lets go. */
const RISES = 0.55;
const FALLS = 0.36;
const LETS_GO = 0.45;
const SINKS = 0.75;
/** Its root has grabbed before its tip has: that much later, in shares of the whole. */
const LATER = 1.5;
/** Share of an arm that has to lie on the deck until that is heard. */
const HITS = 0.62;
const UP = Math.PI / 2;
/** What happens to an arm, once each. */
export enum Moment { None, Rises, Hits, Leaves }
/** One arm of a squid. It shoots out of the water beside a ship, bends back, falls over the deck and draws tight. */
export class Arm {
    /** Place and radius of every point in the space of the ship: forward, up, to the right. */
    readonly spine = new Float32Array(POINTS * 4);
    /** Directions of its pieces when it lies around the hull: a quarter turn = up, 0 = over to the other side. */
    private readonly tight = new Float32Array(LAST);
    /** Length of one piece. */
    private readonly piece: number;
    private readonly seed: number;
    private readonly skew: number;
    private readonly thick: number;
    private readonly waits: number;
    private readonly pause: number;
    private age = 0;
    private rise = 0;
    private grasp = 0;
    private isLeaving = false;
    private left = 0;
    private moment = Moment.None;
    /** Seconds that it still pulls harder, 0..1. */
    private pull = 0;
    /** @param side 1 = it comes from the right side of the ship @param hasClub One of the two long ones, which end in a paddle */
    constructor(readonly cut: HullCut, readonly side: number, readonly hasClub: boolean, delay: number, random: VfxRandom) {
        const rope = turnRope(cut.rope, side), way = measure(rope);
        this.seed = random.range(0, 40);
        this.skew = random.spread(hasClub ? 74 : 46);
        this.thick = hasClub ? random.range(8.5, 10) : random.range(14.5, 18);
        this.waits = delay;
        this.pause = random.range(0.12, 0.4);
        this.piece = Math.min(LONGEST, Math.max(SHORTEST, (way + DEEP) * random.range(...(hasClub ? [0.62, 0.8] : [0.8, 1.06]) as [number, number]))) / LAST;
        this.lay(rope);
    }
    /** Where it breaks through the water, in the space of the ship. */
    get foot(): { x: number; z: number } {
        return { x: this.cut.x, z: (this.cut.half + BESIDE) * this.side };
    }
    /** It has slipped back into the water. */
    get isGone(): boolean {
        return this.isLeaving && this.rise <= 0;
    }
    get isHidden(): boolean {
        return this.rise <= 0;
    }
    /** How much water runs off it, 0..1: most when it has just come out. */
    get wetness(): number {
        return this.rise * Math.max(0.12, 1 - Math.max(0, this.age - this.waits) / 5);
    }
    /** The ship is shaken: it pulls. @param force 0..1 */
    squeeze(force: number): void {
        this.pull = Math.max(this.pull, force);
    }
    letGo(delay: number): void {
        if (!this.isLeaving) {
            this.isLeaving = true;
            this.left = -delay;
        }
    }
    /** @returns What has just happened to it */
    update(dt: number, time: number): Moment {
        const wasUp = this.rise > 0, before = this.grasp;
        this.age += dt;
        this.moment = Moment.None;
        this.pull = Math.max(0, this.pull - dt * 1.5);
        if (this.isLeaving) {
            this.left += dt;
            if (this.left > 0) {
                this.grasp = Math.max(0, this.grasp - dt / LETS_GO);
                if (this.left > LETS_GO * 0.55) {
                    this.rise = Math.max(0, this.rise - dt / SINKS);
                    this.moment = wasUp && this.rise <= 0 ? Moment.Leaves : Moment.None;
                }
            }
        }
        else if (this.age > this.waits) {
            this.rise = Math.min(1, this.rise + dt / RISES);
            if (this.age > this.waits + RISES + this.pause) {
                // It falls faster and faster.
                this.grasp = Math.min(1, this.grasp + dt / FALLS * (0.35 + 1.5 * this.grasp));
            }
            this.moment = !wasUp && this.rise > 0 ? Moment.Rises : before < HITS && this.grasp >= HITS ? Moment.Hits : Moment.None;
        }
        this.bend(time);
        return this.moment;
    }
    private bend(time: number): void {
        const { spine, tight, piece, seed, skew, thick, cut: { x, half }, side, hasClub, grasp, pull } = this, out = this.rise * (2 - this.rise), long = piece * LAST;
        let across = -half - BESIDE, up = -DEEP - (1 - out) * long;
        for (let i = 0; i < POINTS; i++) {
            const v = i / LAST, held = smooth(grasp * (1 + LATER) - v * LATER), loose = 1 - held, at = i * 4, tip = v * v;
            spine[at] = x + skew * v + 10 * Math.sin(4 * v - 2.1 * time + seed) * v * (0.25 + loose);
            spine[at + 1] = up;
            spine[at + 2] = -across * side;
            const swell = 1 + 0.16 * pull * Math.sin(11 * v - 15 * time) + 0.03 * Math.sin(3 * time + seed - 5 * v);
            const shape = hasClub ? 0.42 + 0.58 * (1 - v) ** 1.4 + 1.1 * Math.exp(-((v - 0.89) ** 2) / 0.005) : 0.1 + 0.9 * (1 - v) ** 0.85;
            spine[at + 3] = i === LAST ? 0 : thick * shape * swell;
            if (i < LAST) {
                // Free, it stands up and its tip curls away from the ship. The tip is never quite still.
                const free = UP + 0.1 + 0.15 * Math.sin(1.7 * time + seed) + tip * (2.7 + 0.5 * Math.sin(1.3 * time + seed)) + 0.34 * Math.sin(5.5 * v - 5 * time + seed) * v;
                const lies = tight[i] + 0.2 * Math.sin(2.3 * time + seed) * Math.max(0, v - 0.7) / 0.3;
                const angle = free * loose + lies * held;
                across += Math.cos(angle) * piece;
                up += Math.sin(angle) * piece;
            }
        }
    }
    /** Finds its way around the hull: it goes into the directions that a rope would take, with round corners, and the tip curls up again. */
    private lay(rope: readonly number[]): void {
        const { tight, piece, thick, cut: { half } } = this, path = [-half - BESIDE, -DEEP, ...push(rope, thick * 0.72), half + 26, -70, half + 40, -400], rough = new Float32Array(LAST);
        let to = 2, x = path[0], y = path[1];
        for (let i = 0; i < LAST; i++) {
            const fromX = x, fromY = y;
            for (let left = piece; left > 0;) {
                const dx = path[to] - x, dy = path[to + 1] - y, far = Math.hypot(dx, dy);
                if (far > left || to + 2 >= path.length) {
                    x += dx / (far || 1) * left;
                    y += dy / (far || 1) * left;
                    break;
                }
                left -= far;
                x = path[to++];
                y = path[to++];
            }
            rough[i] = Math.atan2(y - fromY, x - fromX);
        }
        const curls = this.hasClub ? 0.25 : 1;
        for (let i = 0; i < LAST; i++) {
            const v = i / LAST, before = rough[Math.max(0, i - 1)], after = rough[Math.min(LAST - 1, i + 1)], last = Math.max(0, v - 0.8) / 0.2;
            tight[i] = (before + 2 * rough[i] + after) / 4 + last * last * 2.4 * curls;
        }
    }
}
/** Seen from the side that the arm comes from. */
function turnRope(rope: readonly number[], side: number): number[] {
    const turned: number[] = [];
    for (let i = 0; i < rope.length; i += 2) {
        const at = side > 0 ? rope.length - 2 - i : i;
        turned.push(side > 0 ? -rope[at] : rope[at], rope[at + 1]);
    }
    return turned;
}
/** The same way, so far outside of it. */
function push(rope: readonly number[], far: number): number[] {
    const path: number[] = [], last = rope.length - 2;
    for (let i = 0; i <= last; i += 2) {
        const before = Math.max(0, i - 2), after = Math.min(last, i + 2), dx = rope[after] - rope[before], dy = rope[after + 1] - rope[before + 1], long = Math.hypot(dx, dy) || 1;
        path.push(rope[i] - dy / long * far, rope[i + 1] + dx / long * far);
    }
    return path;
}
function measure(path: readonly number[]): number {
    let way = 0;
    for (let i = 2; i < path.length; i += 2) {
        way += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]);
    }
    return way;
}
function smooth(share: number): number {
    const t = Math.min(1, Math.max(0, share));
    return t * t * (3 - 2 * t);
}
