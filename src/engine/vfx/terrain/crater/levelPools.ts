import { STRIDE, type TerrainPage } from "../TerrainPage";
/** Water of this depth and more is a pool, less runs over the ground. */
const DEEP = 2;
/** Share of the difference to the common level that is gone after one step. */
const EVENING = 0.5;
/** Movement that is worth another look soon. */
const NOTICEABLE = 0.15;
/**
 * Evens out the surface of pools, first along the rows and then along the columns, together with
 * the cells that the page repeats from its neighbours. Running from cell to cell alone would take
 * the water of a large crater a minute.
 * @param heights Of ground and water, changed as well
 */
export function levelPools({ water, left, right, top, bottom }: TerrainPage, heights: Float32Array): boolean {
    let moved = false;
    for (let row = top; row <= bottom; row++) {
        moved = levelLine(water, heights, left - 1 + row * STRIDE, right + 1 + row * STRIDE, 1) || moved;
    }
    for (let column = left; column <= right; column++) {
        moved = levelLine(water, heights, column + (top - 1) * STRIDE, column + (bottom + 1) * STRIDE, STRIDE) || moved;
    }
    return moved;
}
function levelLine(water: Float32Array, heights: Float32Array, start: number, end: number, step: number): boolean {
    let moved = false;
    let from = -1;
    for (let i = start; i <= end + step; i += step) {
        const deep = i <= end && water[i] > DEEP;
        if (deep && from < 0) {
            from = i;
        }
        else if (!deep && from >= 0) {
            moved = level(water, heights, from, i - step, step) || moved;
            from = -1;
        }
    }
    return moved;
}
function level(water: Float32Array, heights: Float32Array, from: number, to: number, step: number): boolean {
    let sum = 0;
    let ridge = from;
    for (let i = from; i <= to; i += step) {
        sum += heights[i];
        ridge = heights[i] - water[i] > heights[ridge] - water[ridge] ? i : ridge;
    }
    const mean = (sum * step) / (to - from + step);
    if (heights[ridge] - water[ridge] > mean) {
        // The water runs over a ridge here: a pool on each side of it.
        const before = ridge > from && level(water, heights, from, ridge - step, step);
        const behind = ridge < to && level(water, heights, ridge + step, to, step);
        return before || behind;
    }
    let most = 0;
    for (let i = from; i <= to; i += step) {
        const change = (mean - heights[i]) * EVENING;
        water[i] += change;
        heights[i] += change;
        most = Math.max(most, Math.abs(change));
    }
    return most > NOTICEABLE;
}
