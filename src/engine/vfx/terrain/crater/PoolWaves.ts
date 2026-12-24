import type { TerrainGrid } from "../TerrainGrid";
import { CELL, type TerrainPage } from "../TerrainPage";
import { Patch } from "./Patch";
/** Seconds of one step, and most steps per update. */
const STEP = 1 / 45;
const MOST_STEPS = 3;
/** Share of the difference to its neighbours that pulls a cell per step: a wave runs about 14 cells a second. */
const PULL = 0.1;
const FRICTION = 0.982;
/** Water that is less deep than this carries no waves. */
const SHALLOW = 1.2;
/** Highest wave, and the one that is too low to be seen. */
export const HIGHEST_WAVE = 9;
const STILL = 0.3;
const MOST_POOLS = 5;
/** Makes the ring around a dent hold as much water as is missing in it. */
const RING = 4 / Math.PI ** 2;
/** Waves of a larger pool stop this far from the place of the hit. */
const REACH = 24 * CELL;
const REACH_CELLS = 2 * REACH / CELL + 4;
/** Height that a wave keeps per step, and steps after which nothing is left of the highest one. */
const KEPT = 0.996 * Math.sqrt(FRICTION);
const STILL_AFTER = Math.log(STILL / HIGHEST_WAVE) / Math.log(KEPT);
/** Pools that have grown together are one, up to this size. */
const MOST_CELLS = 2 * REACH_CELLS * REACH_CELLS;
const swell = new Float32Array(MOST_CELLS);
const surge = new Float32Array(swell.length);
const water = new Float32Array(swell.length);
/** First and last cell of each row that carries waves. */
const starts = new Uint16Array(MOST_CELLS);
const ends = new Uint16Array(MOST_CELLS);
interface Pool {
    patch: Patch;
    /** Steps in which nobody saw it, so that they were left out. */
    missed: number;
}
/** Waves that a hit sends through a pool. The walls throw them back. */
export class PoolWaves {
    /** The cells of each pool that moves. */
    private pools: Pool[] = [];
    private rest = 0;
    constructor(private grid: TerrainGrid) { }
    get count(): number {
        return this.pools.length;
    }
    /** Pushes the water down at a place. `strength` in world units. */
    push(x: number, z: number, radius: number, strength: number): void {
        if (this.grid.isFlat) {
            return;
        }
        const pool = this.pools.find(({ patch }) => patch.contains(x, z))?.patch ?? this.add(x, z);
        const dent = Math.min(HIGHEST_WAVE, strength);
        const area = pool?.sharedWith(Patch.around(x, z, radius * 2));
        area?.forRows(this.grid, (page, from, count, at) => {
            for (let k = 0; k < count; k++) {
                const way = Math.hypot((area.left + ((at + k) % area.width) + 0.5) * CELL - x, (area.top + Math.floor((at + k) / area.width) + 0.5) * CELL - z);
                if (way < radius * 2 && page.water[from + k] > SHALLOW) {
                    page.swell[from + k] = Math.max(-HIGHEST_WAVE, Math.min(HIGHEST_WAVE, page.swell[from + k] - dent * (Math.cos((way / (2 * radius)) * Math.PI) + RING)));
                }
            }
        });
    }
    /** Whoever drives or walks through a pool does not still another one for his waves. */
    wade(x: number, z: number, radius: number, strength: number): void {
        if (this.pools.length < MOST_POOLS || this.pools.some(({ patch }) => patch.contains(x, z))) {
            this.push(x, z, radius, strength);
        }
    }
    update(dt: number, isVisible: (page: TerrainPage) => boolean): void {
        if (!this.pools.length) {
            return;
        }
        this.rest = Math.min(this.rest + dt, STEP * MOST_STEPS);
        const steps = Math.floor(this.rest / STEP);
        this.rest -= steps * STEP;
        for (let n = steps ? this.pools.length - 1 : -1; n >= 0; n--) {
            if (!this.advance(this.pools[n], steps, isVisible)) {
                this.pools.splice(n, 1);
            }
        }
    }
    /** Returns whether the water still moves. */
    private advance(pool: Pool, steps: number, isVisible: (page: TerrainPage) => boolean): boolean {
        let isSeen = false;
        pool.patch.forPages(this.grid, (page) => (isSeen ||= isVisible(page)));
        if (isSeen) {
            const kept = pool.missed ? KEPT ** pool.missed : 1;
            pool.missed = 0;
            return this.run(pool.patch, steps, kept);
        }
        pool.missed += steps;
        if (pool.missed > STILL_AFTER) {
            this.calm(pool.patch);
        }
        return pool.missed <= STILL_AFTER;
    }
    private add(x: number, z: number): Patch | undefined {
        const around = Patch.around(x, z, REACH);
        around.load(this.grid, (page) => page.water, water);
        let [left, top, right, bottom] = [Infinity, Infinity, -1, -1];
        for (let i = 0; i < around.size; i++) {
            if (water[i] > SHALLOW) {
                const column = i % around.width;
                const row = Math.floor(i / around.width);
                left = Math.min(left, column);
                right = Math.max(right, column);
                top = Math.min(top, row);
                bottom = row;
            }
        }
        if (right < left) {
            return undefined;
        }
        let pool = new Patch(around.left + left - 1, around.top + top - 1, around.left + right + 1, around.top + bottom + 1);
        // Waves never end in cells that belong to two of them.
        for (let known = this.findOverlap(pool); known; known = this.findOverlap(pool)) {
            const both = pool.joinedWith(known.patch);
            if (both.size <= MOST_CELLS) {
                pool = both;
            }
            else {
                this.calm(known.patch);
            }
            this.pools.splice(this.pools.indexOf(known), 1);
        }
        if (this.pools.length >= MOST_POOLS) {
            this.calm(this.pools.shift()!.patch);
        }
        this.pools.push({ patch: pool, missed: 0 });
        return pool;
    }
    private findOverlap(pool: Patch): Pool | undefined {
        return this.pools.find(({ patch }) => patch.overlaps(pool));
    }
    /** @param kept Share of the waves that is still there. Returns whether the water still moves */
    private run(patch: Patch, steps: number, kept: number): boolean {
        const { grid } = this;
        const { width, height } = patch;
        patch.load(grid, getSwell, swell);
        patch.load(grid, getSurge, surge);
        patch.load(grid, getWater, water);
        for (let row = 0; row < height; row++) {
            let start = (row + 1) * width;
            let end = 0;
            for (let i = row * width; i < (row + 1) * width; i++) {
                if (water[i] > SHALLOW) {
                    start = Math.min(start, i);
                    end = i + 1;
                    swell[i] *= kept;
                    surge[i] *= kept;
                }
                else {
                    swell[i] = surge[i] = 0;
                }
            }
            starts[row] = start;
            ends[row] = end;
        }
        let highest = 0;
        for (let step = 0; step < steps; step++) {
            for (let row = 1; row < height - 1; row++) {
                const end = Math.min(ends[row], (row + 1) * width - 1);
                for (let i = Math.max(starts[row], row * width + 1); i < end; i++) {
                    if (water[i] > SHALLOW) {
                        const own = swell[i];
                        surge[i] = (surge[i] + PULL * (difference(i + 1, own) + difference(i - 1, own) + difference(i + width, own) + difference(i - width, own))) * FRICTION;
                    }
                }
            }
            highest = 0;
            for (let row = 0; row < height; row++) {
                for (let i = starts[row]; i < ends[row]; i++) {
                    if (water[i] > SHALLOW) {
                        swell[i] = Math.max(-HIGHEST_WAVE, Math.min(HIGHEST_WAVE, swell[i] + surge[i])) * 0.996;
                        highest = Math.max(highest, Math.abs(swell[i]));
                    }
                }
            }
        }
        const moves = highest > STILL;
        if (!moves) {
            this.calm(patch);
            return false;
        }
        patch.store(grid, getSwell, swell);
        patch.store(grid, getSurge, surge);
        patch.forPages(grid, (page, box) => {
            page.moving = true;
            page.work.ripple(box);
        });
        return true;
    }
    private calm(patch: Patch): void {
        patch.forRows(this.grid, (page, from, count) => {
            page.swell.fill(0, from, from + count);
            page.surge.fill(0, from, from + count);
        });
        patch.forPages(this.grid, (page, box) => page.work.ripple(box));
    }
}
const getSwell = (page: TerrainPage): Float32Array => page.swell;
const getSurge = (page: TerrainPage): Float32Array => page.surge;
const getWater = (page: TerrainPage): Float32Array => page.water;
/** The edge of the pool gives way to nothing: no difference there, so the wave comes back. */
function difference(i: number, own: number): number {
    return water[i] > SHALLOW ? swell[i] - own : 0;
}
