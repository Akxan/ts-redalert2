import { STEP_SECONDS } from "../../core/currentPace";
import type { VfxRandom } from "../../core/VfxRandom";
/** What the current runs over. */
export interface Bed {
    /** How well a place carries it: 0 = dry, 1 = open water. */
    carry(x: number, z: number): number;
}
/** World units per second at which it spreads: a step of the match in 40 ms, straight ahead or across a corner. */
export const SPREAD = 300 / STEP_SECONDS;
/** Its ways are crooked, so along them it has to be faster than that. */
const ALONG = SPREAD * 1.3;
export const MOST_NODES = 860;
export const MOST_GOALS = 120;
const TAU = Math.PI * 2;
/** Less than this does not carry it at all. */
export const DRY = 0.12;
/** Water that needs no better way beside it. */
const FULL = 0.85;
/** World units between two kinks where it begins, and for the fine twigs at its sides. Between them the shader adds smaller ones. */
const STEP: readonly [number, number] = [18, 44];
const TWIG_STEP: readonly [number, number] = [10, 24];
/** From this share of the kinks on whoever has not been reached yet comes first. */
const URGENT = 0.45;
/** Share of the kinks that is kept for the twigs. */
const TWIGS = 0.25;
/** By how much more the kinks lie apart after a second of its way: far out its branches are thin and need fewer of them. */
const COARSER = 9;
const COARSEST = 2.1;
/** Kinks that it needs for every goal. Where there are fewer they lie farther apart, or it would never get to its farthest cells. */
const PER_GOAL = 12;
/** The same for each of those who are in its way, up to four of them: they are reached first and take most of the kinks. */
const DETOUR = 0.1;
const MOST_STRIDE = 2.2;
/** Only what lies this near draws a branch on: the rest waits, or many of them would run there side by side. */
const PULL = 430;
/** So near to a goal it has got there. */
const THERE = 20;
/** Radians by which it turns aside where the straight way is dry: this is how it follows a bank. */
const ASIDE = [0.5, 1, 1.5];
/** World units that it leaps through the air from one puddle to the next, and what the place has to carry where it lands. */
const LEAPS = [52, 84, 120, 158];
const LANDING = 0.3;
/** Height of such a leap as a share of its length. */
const BOW = 0.2;
/** Kinks at the end of a way that glow where it burns something. */
const BURNING = 3;
/** After so many vain tries from one place it gives up. */
const PATIENCE = 2;
/** What a twig weighs, compared to a branch that reaches a goal. */
const TWIG_LOAD = 0.16;
/** Places that a current is drawn to. */
export class Goals {
    readonly x = new Float32Array(MOST_GOALS);
    readonly z = new Float32Array(MOST_GOALS);
    /** Node of the tree that has got there, -1 = none. */
    readonly node = new Int16Array(MOST_GOALS);
    count = 0;
    /** So many of the first ones it runs to right away, wherever they are: somebody stands there. */
    firm = 0;
    add(x: number, z: number): number {
        if (this.count >= MOST_GOALS) {
            return -1;
        }
        this.x[this.count] = x;
        this.z[this.count] = z;
        this.node[this.count] = -1;
        return this.count++;
    }
}
export interface Growth {
    /** Main channels that leave the place where it went in. */
    leaders: number;
    /** Kinks at most. */
    most: number;
    /** 0 to 1, chance of a fine twig at every kink. */
    twigs: number;
}
/**
 * The ways of a discharge over a surface: they grow from one place towards many goals like roots, fork where these lie apart, never
 * cross each other, keep to what is wet and end where it ends. Its buffers are used again.
 */
export class CurrentTree {
    count = 0;
    readonly x = new Float32Array(MOST_NODES);
    readonly z = new Float32Array(MOST_NODES);
    /** Height in the world, see `settle`. */
    readonly y = new Float32Array(MOST_NODES);
    /** World units above the surface, where it leaps. */
    readonly lift = new Float32Array(MOST_NODES);
    /** The kink before this one, always one with a smaller number. -1 for the first. */
    readonly parent = new Int16Array(MOST_NODES);
    /** Seconds until the current gets there. */
    readonly time = new Float32Array(MOST_NODES);
    /** 0 to 1, how much of the current takes this way. */
    readonly weight = new Float32Array(MOST_NODES);
    /** What the surface carries there, see `Bed`. */
    readonly wet = new Float32Array(MOST_NODES);
    /** 1 = it burns something there. */
    readonly heat = new Uint8Array(MOST_NODES);
    /** Same number for everything that hangs on one fork, so that it flickers together. */
    readonly branch = new Uint8Array(MOST_NODES);
    /** Kinks at which it met something dry and could not go on. */
    readonly ends = new Int16Array(64);
    endCount = 0;
    private readonly headX = new Float32Array(MOST_NODES);
    private readonly headZ = new Float32Array(MOST_NODES);
    private readonly children = new Uint8Array(MOST_NODES);
    private readonly vain = new Uint8Array(MOST_NODES);
    private readonly pullX = new Float32Array(MOST_NODES);
    private readonly pullZ = new Float32Array(MOST_NODES);
    private readonly pulls = new Uint8Array(MOST_NODES);
    /** The nearest of the goals that pull, and the way there. */
    private readonly aim = new Int16Array(MOST_NODES);
    private readonly gap = new Float32Array(MOST_NODES);
    private readonly touched = new Int16Array(MOST_NODES);
    /** For every goal: the nearest kink so far, and the square of the way from there. */
    private readonly near = new Int16Array(MOST_GOALS);
    private readonly far = new Float32Array(MOST_GOALS);
    private most = MOST_NODES;
    private forks = 0;
    private stride = 1;
    /** @param x, z Where it goes in */
    grow(random: VfxRandom, x: number, z: number, goals: Goals, bed: Bed, { leaders, most, twigs }: Growth): void {
        this.count = this.endCount = this.forks = 0;
        this.most = Math.min(twigs ? Math.round(most * (1 - TWIGS)) : most, MOST_NODES);
        this.stride = Math.min(MOST_STRIDE, Math.max(1, Math.sqrt((goals.count * PER_GOAL) / most)) * (1 + DETOUR * Math.min(goals.firm, 4)));
        this.add(-1, x, z, 0, 0, 0, 0, bed.carry(x, z));
        const first = random.next() * TAU;
        for (let i = 0; i < leaders; i++) {
            const angle = first + ((i + random.spread(0.33)) / leaders) * TAU;
            this.advance(random, 0, Math.cos(angle), Math.sin(angle), random.range(STEP[0], STEP[1]) * this.stride, bed);
        }
        this.near.fill(0, 0, goals.count);
        this.far.fill(Infinity, 0, goals.count);
        this.measure(goals, 0);
        while (this.count < this.most && this.reach(random, goals, bed)) { }
        this.most = Math.min(most, MOST_NODES);
        this.sprout(random, twigs, bed);
        this.weigh(goals);
        // What climbs up on somebody comes on top.
        this.most = MOST_NODES;
    }
    /** Puts it on what one sees there. @param height Of the surface at a place */
    settle(height: (x: number, z: number) => number): void {
        for (let node = 0; node < this.count; node++) {
            this.y[node] = height(this.x[node], this.z[node]) + this.lift[node];
        }
    }
    /** Where it ends on something dry, or comes to somebody, it burns: the last bit of the way glows orange. */
    burn(node: number): void {
        for (let left = BURNING; left > 0 && node > 0 && this.wet[node] < FULL; left--, node = this.parent[node]) {
            this.heat[node] = 1;
        }
    }
    /** Begins with a place in the air, for arcs that never touch the ground. See `climb`. */
    begin(x: number, y: number, z: number): void {
        this.count = this.endCount = this.forks = 0;
        this.most = MOST_NODES;
        this.add(-1, x, z, 0, 0, 0, 0, 0);
        this.y[0] = y;
        this.weight[0] = 0.7;
    }
    /**
     * A thin arc that climbs up on something from a place on the surface. Call it after `settle`.
     * @param from Kink at which it leaves the surface
     * @param weight Compared to the main channel
     */
    climb(from: number, x: number, y: number, z: number, weight: number): number {
        const { [from]: beforeX } = this.x, { [from]: beforeY } = this.y, { [from]: beforeZ } = this.z;
        const node = this.add(from, x, z, 0, 0, 0, Math.hypot(x - beforeX, y - beforeY, z - beforeZ), 0);
        if (node >= 0) {
            this.y[node] = y;
            this.weight[node] = weight;
        }
        return node;
    }
    /** Every kink that is the nearest one to some goal makes a step towards them. @returns False when nothing is left to do */
    private reach(random: VfxRandom, goals: Goals, bed: Bed): boolean {
        const { x, z, headX, headZ, pullX, pullZ, pulls, aim, gap, touched, near, far, vain } = this, before = this.count;
        let count = 0, closest = Infinity, wanted = goals.count;
        for (let g = 0; g < goals.count; g++) {
            if (near[g] >= 0) {
                closest = Math.min(closest, far[g]);
                if (g < goals.firm && before > this.most * URGENT) {
                    wanted = goals.firm;
                }
            }
        }
        const most = Math.max(PULL * PULL, closest);
        for (let g = 0; g < wanted; g++) {
            const node = near[g];
            if (node < 0 || (far[g] > most && g >= goals.firm)) {
                continue;
            }
            if (far[g] < THERE * THERE) {
                goals.node[g] = node;
                near[g] = -1;
                continue;
            }
            const distance = Math.sqrt(far[g]), way = 1 / distance;
            pullX[node] += (goals.x[g] - x[node]) * way;
            pullZ[node] += (goals.z[g] - z[node]) * way;
            if (!pulls[node]) {
                touched[count++] = node;
                gap[node] = Infinity;
            }
            if (distance < gap[node]) {
                gap[node] = distance;
                aim[node] = g;
            }
            pulls[node] = Math.min(255, pulls[node] + 1);
        }
        for (let i = 0; i < count; i++) {
            const node = touched[i], length = random.range(STEP[0], STEP[1]) * this.stride * Math.min(COARSEST, 1 + this.time[node] * COARSER), own = 0.55 * pulls[node];
            // It would rather go on the way it came, but the last step ends right at the goal.
            const isLast = gap[node] < length;
            let dx = isLast ? goals.x[aim[node]] - x[node] : pullX[node] + headX[node] * own, dz = isLast ? goals.z[aim[node]] - z[node] : pullZ[node] + headZ[node] * own;
            pullX[node] = pullZ[node] = pulls[node] = 0;
            const size = Math.sqrt(dx * dx + dz * dz);
            if (size < 0.01) {
                const angle = random.next() * TAU;
                dx = Math.cos(angle);
                dz = Math.sin(angle);
            }
            else {
                dx /= size;
                dz /= size;
            }
            // Most kinks are small, some are sharp.
            const kink = isLast ? 0 : random.spread(1), angle = kink * (0.35 + 0.8 * kink * kink), cos = Math.cos(angle), sin = Math.sin(angle);
            const isStuck = !this.advance(random, node, dx * cos - dz * sin, dx * sin + dz * cos, isLast ? gap[node] : length, bed);
            if (isStuck && ++vain[node] >= PATIENCE) {
                this.giveUp(goals, node);
            }
        }
        this.measure(goals, before);
        return count > 0;
    }
    /** Looks which of the new kinks are nearer to a goal. */
    private measure(goals: Goals, from: number): void {
        const { x, z, near, far, count } = this;
        for (let g = 0; g < goals.count; g++) {
            if (near[g] < 0) {
                continue;
            }
            const goalX = goals.x[g], goalZ = goals.z[g];
            for (let node = from; node < count; node++) {
                const dx = goalX - x[node], dz = goalZ - z[node], way = dx * dx + dz * dz;
                if (way < far[g]) {
                    far[g] = way;
                    near[g] = node;
                }
            }
        }
    }
    private giveUp(goals: Goals, node: number): void {
        for (let g = 0; g < goals.count; g++) {
            if (this.near[g] === node) {
                this.near[g] = -1;
            }
        }
        if (this.endCount < this.ends.length) {
            this.ends[this.endCount++] = node;
        }
    }
    /** One step on. Where the way is dry it turns aside, or leaps to the next wet place. @returns False if there is none */
    private advance(random: VfxRandom, from: number, dx: number, dz: number, length: number, bed: Bed): boolean {
        const { x: { [from]: x }, z: { [from]: z } } = this;
        let wet = bed.carry(x + dx * length, z + dz * length), headX = dx, headZ = dz;
        if (wet < FULL) {
            const first = random.sign();
            for (let i = 0; i < ASIDE.length * 2; i++) {
                const angle = ASIDE[i >> 1] * (i & 1 ? -first : first), cos = Math.cos(angle), sin = Math.sin(angle);
                const wayX = dx * cos - dz * sin, wayZ = dx * sin + dz * cos, other = bed.carry(x + wayX * length, z + wayZ * length);
                // Only for something clearly better it leaves its way far behind.
                if (other - (i >> 1) * 0.1 - 0.05 > wet) {
                    wet = other;
                    headX = wayX;
                    headZ = wayZ;
                }
            }
        }
        if (wet > DRY) {
            return this.add(from, x + headX * length, z + headZ * length, 0, headX, headZ, length, wet) >= 0;
        }
        for (const way of LEAPS) {
            const land = bed.carry(x + dx * way, z + dz * way);
            if (land > LANDING) {
                const first = this.add(from, x + dx * way * 0.34 + random.spread(6), z + dz * way * 0.34 + random.spread(6), way * BOW * random.range(0.7, 1.3), dx, dz, way * 0.34, 0);
                const second = first < 0 ? -1 : this.add(first, x + dx * way * 0.7 + random.spread(6), z + dz * way * 0.7 + random.spread(6), way * BOW * random.range(0.5, 1.1), dx, dz, way * 0.36, 0);
                return second >= 0 && this.add(second, x + dx * way, z + dz * way, 0, dx, dz, way * 0.3, land) >= 0;
            }
        }
        return false;
    }
    /** Fine twigs at the sides that lead nowhere. */
    private sprout(random: VfxRandom, chance: number, bed: Bed): void {
        const { headX, headZ, wet, x, z } = this;
        for (let node = 1, end = this.count; node < end && this.count < this.most; node++) {
            if (!random.chance(chance) || wet[node] <= DRY) {
                continue;
            }
            let angle = Math.atan2(headZ[node], headX[node]) + random.sign() * random.range(0.45, 1.25), from = node;
            for (let steps = random.int(2, 6); steps > 0; steps--) {
                angle += random.spread(0.75);
                const length = random.range(TWIG_STEP[0], TWIG_STEP[1]), dx = Math.cos(angle), dz = Math.sin(angle);
                const atX = x[from] + dx * length, atZ = z[from] + dz * length, carried = bed.carry(atX, atZ);
                from = carried > DRY ? this.add(from, atX, atZ, 0, dx, dz, length, carried) : -1;
                if (from < 0) {
                    break;
                }
            }
        }
    }
    /** The more there is behind a kink, the more current goes through it. */
    private weigh(goals: Goals): void {
        const { weight, parent, children, count } = this;
        weight.fill(0, 0, count);
        for (let g = 0; g < goals.count; g++) {
            if (goals.node[g] >= 0) {
                weight[goals.node[g]] += 1;
            }
        }
        let most = 0.001;
        for (let node = count - 1; node > 0; node--) {
            weight[node] += children[node] ? 0 : TWIG_LOAD;
            weight[parent[node]] += weight[node];
            most = Math.max(most, weight[node]);
        }
        weight[0] = most;
        for (let node = 0; node < count; node++) {
            weight[node] = Math.sqrt(weight[node] / most);
        }
    }
    private add(parent: number, x: number, z: number, lift: number, headX: number, headZ: number, length: number, wet: number): number {
        const node = this.count;
        if (node >= this.most) {
            return -1;
        }
        this.count++;
        this.x[node] = x;
        this.z[node] = z;
        this.lift[node] = lift;
        this.parent[node] = parent;
        this.time[node] = parent < 0 ? 0 : this.time[parent] + length / ALONG;
        this.wet[node] = wet;
        this.headX[node] = headX;
        this.headZ[node] = headZ;
        this.heat[node] = this.children[node] = this.vain[node] = this.pullX[node] = this.pullZ[node] = this.pulls[node] = 0;
        if (parent >= 0) {
            // The first one that goes on belongs to the same branch.
            this.branch[node] = this.children[parent] || !parent ? ++this.forks & 255 : this.branch[parent];
            this.children[parent]++;
        }
        else {
            this.branch[node] = 0;
        }
        return node;
    }
}
