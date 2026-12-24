import { BLOCK, BLOCK_OF, BLOCKS, FIRST_CELL, notes } from "../PageWork";
import { STRIDE, type TerrainPage } from "../TerrainPage";
/** Water of this depth and more is a pool, less runs over the ground. */
export const DEEP = 2;
/** Share of the difference to the common level that is gone after the shortest step. */
const EVENING = 0.5;
const { arrived, stepped } = notes;
/**
 * Evens out the surface of pools, first along the rows and then along the columns, together with
 * the cells that the page repeats from its neighbours. Running from cell to cell alone would take
 * the water of a large crater a minute.
 * @param heights Of ground and water, changed as well
 * @param steps Number of the shortest steps that have passed
 */
export function levelPools(page: TerrainPage, heights: Float32Array, steps: number): void {
    const evening = 1 - (1 - EVENING) ** Math.max(1, steps);
    levelBlocks(page, heights, evening, 1, BLOCKS, 1, STRIDE);
    levelBlocks(page, heights, evening, BLOCKS, 1, STRIDE, 1);
}
/** Goes through all rows of blocks with a pool, or through all columns. Those in which nothing had its turn are level already. */
function levelBlocks({ water, work: { deep } }: TerrainPage, heights: Float32Array, evening: number, along: number, across: number, step: number, line: number): void {
    for (let row = 0; row < BLOCKS; row++) {
        for (let from = 0; from < BLOCKS; from++) {
            let isNew = false;
            let to = from;
            for (; to < BLOCKS && deep[to * along + row * across]; to++) {
                isNew ||= stepped[to * along + row * across] === 1;
            }
            if (isNew) {
                // The cells on the other side of the border are only known next to blocks that have their turn.
                const first = FIRST_CELL[from * along + row * across];
                const start = first - (stepped[from * along + row * across] ? step : 0);
                const end = first + ((to - from) * BLOCK - (stepped[(to - 1) * along + row * across] ? 0 : 1)) * step;
                for (let k = 0; k < BLOCK; k++) {
                    levelLine(water, heights, evening, start + k * line, end + k * line, step);
                }
            }
            from = to;
        }
    }
}
function levelLine(water: Float32Array, heights: Float32Array, evening: number, start: number, end: number, step: number): void {
    let from = -1;
    for (let i = start; i <= end + step; i += step) {
        const deep = i <= end && water[i] > DEEP;
        if (deep && from < 0) {
            from = i;
        }
        else if (!deep && from >= 0) {
            level(water, heights, evening, from, i - step, step);
            from = -1;
        }
    }
}
function level(water: Float32Array, heights: Float32Array, evening: number, from: number, to: number, step: number): void {
    let sum = 0;
    let ridge = from;
    for (let i = from; i <= to; i += step) {
        sum += heights[i];
        ridge = heights[i] - water[i] > heights[ridge] - water[ridge] ? i : ridge;
    }
    const mean = (sum * step) / (to - from + step);
    if (heights[ridge] - water[ridge] > mean) {
        // The water runs over a ridge here: a pool on each side of it.
        if (ridge > from) {
            level(water, heights, evening, from, ridge - step, step);
        }
        if (ridge < to) {
            level(water, heights, evening, ridge + step, to, step);
        }
        return;
    }
    for (let i = from; i <= to; i += step) {
        const change = (mean - heights[i]) * evening;
        water[i] += change;
        heights[i] += change;
        const block = BLOCK_OF[i];
        arrived[block] = Math.max(arrived[block], Math.abs(change));
    }
}
