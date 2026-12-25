import type { TerrainGrid } from "../TerrainGrid";
import { Bed, CELL, TILE_CELLS } from "../TerrainPage";
import { hollowNoise } from "../terrainNoise";
import { Patch } from "./Patch";
import { MAX_DEPTH } from "./strata";
/** Slope with which a hole runs out beside ground that cannot be dug, and how uneven that is. */
const SLOPE = 0.85;
const UNEVEN = 0.7;
/** What lies higher or lower than this, and than a ramp would lead there, is another level of a cliff. */
const STEP = 60;
const RAMP = 0.5;
/** The beach goes down to the sea as if that was so many cells further away: it has to run into the hole. */
const SURF = 2.5;
const HALF_TILE = (TILE_CELLS * CELL) / 2;
/** Lowest level that a place may get, 0 on another level of a cliff. */
export type Foothold = (x: number, z: number) => number;
/**
 * Cliffs, houses and the sea hold the ground at their feet: without that a hole would end there in a straight cut.
 * Returns nothing if all the ground around a place can be dug.
 * @param height Of the ground where the hole is
 */
export function findFoothold(grid: TerrainGrid, x: number, z: number, reach: number, height: number = grid.heightAt(x, z)): Foothold | undefined {
    const { left, top, width, size } = Patch.around(x, z, reach);
    const ways = new Float32Array(size).fill(Infinity);
    const indexAt = (cx: number, cz: number) => Math.floor(cx / CELL) - left + (Math.floor(cz / CELL) - top) * width;
    let isHeld = false;
    grid.stamp(x, z, reach, ({ bed, base }, i, cx, cz) => {
        const other = Math.abs(base[i] - height);
        const isElsewhere = other > STEP && other > STEP + RAMP * Math.sqrt((cx - x) ** 2 + (cz - z) ** 2);
        if (isElsewhere || bed[i] >= Bed.Drain) {
            ways[indexAt(cx, cz)] = !isElsewhere && bed[i] === Bed.Lake ? SURF : 0;
            isHeld = true;
        }
    });
    if (!isHeld) {
        return undefined;
    }
    measure(ways, width);
    return (cx, cz) => getLowest(Math.max(0, ways[indexAt(cx, cz)] - 0.5) * CELL, cx, cz);
}
/** Fills up the holes around a tile that a house levels, and drives the water out of them. */
export function fillUp(grid: TerrainGrid, x: number, z: number): void {
    const patch = Patch.around(x, z, HALF_TILE + MAX_DEPTH / SLOPE);
    patch.forRows(grid, ({ relief, water }, from, count, at) => {
        const cz = (patch.top + Math.floor(at / patch.width) + 0.5) * CELL;
        for (let k = 0; k < count; k++) {
            const cx = (patch.left + ((at + k) % patch.width) + 0.5) * CELL;
            const way = Math.hypot(Math.max(0, Math.abs(cx - x) - HALF_TILE), Math.max(0, Math.abs(cz - z) - HALF_TILE));
            const missing = getLowest(way, cx, cz) - relief[from + k];
            if (missing > 0) {
                relief[from + k] += missing;
                water[from + k] = Math.max(0, water[from + k] - missing);
            }
        }
    });
    patch.forPages(grid, (page) => grid.touch(page));
}
/** @param way World units to the ground that holds */
function getLowest(way: number, x: number, z: number): number {
    return -way * SLOPE * (1 - UNEVEN / 2 + UNEVEN * hollowNoise(x * 4, z * 4));
}
/** Way from every cell to the nearest one that holds, counted in cells. */
function measure(ways: Float32Array, width: number): void {
    const size = ways.length;
    for (const step of [1, -1]) {
        for (let k = 0, i = step > 0 ? 0 : size - 1; k < size; k++, i += step) {
            const column = i % width;
            const row = i - step * width;
            let way = ways[i];
            if (row >= 0 && row < size) {
                way = Math.min(way, ways[row] + 1, column ? ways[row - 1] + Math.SQRT2 : way, column < width - 1 ? ways[row + 1] + Math.SQRT2 : way);
            }
            if (step > 0 ? column : column < width - 1) {
                way = Math.min(way, ways[i - step] + 1);
            }
            ways[i] = way;
        }
    }
}
