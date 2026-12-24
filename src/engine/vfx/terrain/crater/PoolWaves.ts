import type { TerrainGrid } from "../TerrainGrid";
import { CELL } from "../TerrainPage";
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
/** Pools that have grown together are one, up to this size. */
const MOST_CELLS = 2 * REACH_CELLS * REACH_CELLS;
const swell = new Float32Array(MOST_CELLS);
const surge = new Float32Array(swell.length);
const water = new Float32Array(swell.length);
/** Waves that a hit sends through a pool. The walls throw them back. */
export class PoolWaves {
    /** The cells of each pool that moves. */
    private pools: Patch[] = [];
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
        const pool = this.pools.find((known) => known.contains(x, z)) ?? this.add(x, z);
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
        if (this.pools.length < MOST_POOLS || this.pools.some((pool) => pool.contains(x, z))) {
            this.push(x, z, radius, strength);
        }
    }
    update(dt: number): void {
        if (!this.pools.length) {
            return;
        }
        this.rest = Math.min(this.rest + dt, STEP * MOST_STEPS);
        const steps = Math.floor(this.rest / STEP);
        this.rest -= steps * STEP;
        if (steps) {
            this.pools = this.pools.filter((pool) => this.run(pool, steps));
        }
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
            const both = pool.joinedWith(known);
            if (both.size <= MOST_CELLS) {
                pool = both;
            }
            else {
                this.calm(known);
            }
            this.pools.splice(this.pools.indexOf(known), 1);
        }
        if (this.pools.length >= MOST_POOLS) {
            this.calm(this.pools.shift()!);
        }
        this.pools.push(pool);
        return pool;
    }
    private findOverlap(pool: Patch): Patch | undefined {
        return this.pools.find((known) => known.overlaps(pool));
    }
    /** Returns whether the water still moves. */
    private run(patch: Patch, steps: number): boolean {
        const { grid } = this;
        const { width, height } = patch;
        patch.load(grid, (page) => page.swell, swell);
        patch.load(grid, (page) => page.surge, surge);
        patch.load(grid, (page) => page.water, water);
        let highest = 0;
        for (let step = 0; step < steps; step++) {
            for (let row = 1; row < height - 1; row++) {
                for (let i = 1 + row * width; i < width - 1 + row * width; i++) {
                    if (water[i] > SHALLOW) {
                        const own = swell[i];
                        surge[i] = (surge[i] + PULL * (difference(i + 1, own) + difference(i - 1, own) + difference(i + width, own) + difference(i - width, own))) * FRICTION;
                    }
                    else {
                        surge[i] = 0;
                    }
                }
            }
            highest = 0;
            for (let i = 0; i < width * height; i++) {
                swell[i] = water[i] > SHALLOW ? Math.max(-HIGHEST_WAVE, Math.min(HIGHEST_WAVE, swell[i] + surge[i])) * 0.996 : 0;
                highest = Math.max(highest, Math.abs(swell[i]));
            }
        }
        const moves = highest > STILL;
        if (!moves) {
            swell.fill(0);
            surge.fill(0);
        }
        patch.store(grid, (page) => page.swell, swell);
        patch.store(grid, (page) => page.surge, surge);
        patch.forPages(grid, (page) => {
            page.moving = moves;
            page.dirty = true;
        });
        return moves;
    }
    private calm(pool: Patch): void {
        pool.forRows(this.grid, (page, from, count) => {
            page.swell.fill(0, from, from + count);
            page.surge.fill(0, from, from + count);
            page.dirty = true;
        });
    }
}
/** The edge of the pool gives way to nothing: no difference there, so the wave comes back. */
function difference(i: number, own: number): number {
    return water[i] > SHALLOW ? swell[i] - own : 0;
}
