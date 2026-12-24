import { Surface, type GroundModel } from "../../core/GroundModel";
import { PART_CELLS, PART_COLUMNS, type TileParts } from "../TileParts";
/** Tiles that the distances reach, one byte holds the whole range. */
export const LAND_REACH = 8;
/** Tiles from a road or a field of sand until a meadow is at its best. */
const LUSH_REACH = 3;
/** Some tiles of the map, `right` and `bottom` do not belong to it any more. */
export interface TileBox {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}
/**
 * Facts for the painters, four bytes per tile:
 * kind of ground, distance to water, distance to rock, lushness (deep in a meadow high, next to roads and sand low).
 */
export function createLandMap(ground: GroundModel, parts: TileParts): Uint8Array {
    const { width, height } = ground, data = new Uint8Array(width * height * 4);
    writeLandMap(data, ground, parts, { left: 0, top: 0, right: width, bottom: height });
    return data;
}
/** The tiles whose facts may be others after the ground in a box has changed. */
export function getLandReach({ width, height }: GroundModel, { left, top, right, bottom }: TileBox): TileBox {
    return { left: Math.max(0, left - LAND_REACH), top: Math.max(0, top - LAND_REACH), right: Math.min(width, right + LAND_REACH), bottom: Math.min(height, bottom + LAND_REACH) };
}
/** Works some tiles of such a table out again. */
export function writeLandMap(data: Uint8Array, ground: GroundModel, parts: TileParts, box: TileBox): void {
    // What lies further away counts as well.
    const area = getLandReach(ground, box), width = area.right - area.left, height = area.bottom - area.top, count = width * height;
    const water = new Float32Array(count).fill(LAND_REACH);
    const rock = new Float32Array(count).fill(LAND_REACH);
    const bare = new Float32Array(count).fill(LAND_REACH);
    const shares = new Float32Array(8);
    for (let at = 0; at < count; at++) {
        const index = area.left + (at % width) + (area.top + Math.floor(at / width)) * ground.width;
        if (!ground.contains(index)) {
            continue;
        }
        readShares(parts, index, shares);
        water[at] = shares[Surface.Water] > 0 ? 0 : LAND_REACH;
        rock[at] = shares[Surface.Rock] > 0 ? 0 : LAND_REACH;
        const grass = shares[Surface.Grass];
        bare[at] = grass < 1 ? grass : LAND_REACH;
    }
    for (const distances of [water, rock, bare]) {
        spread(distances, width, height);
    }
    for (let ry = box.top; ry < box.bottom; ry++) {
        for (let rx = box.left; rx < box.right; rx++) {
            const at = rx - area.left + (ry - area.top) * width, index = rx + ry * ground.width;
            const damp = Math.max(0, 1 - water[at] / 3) * 0.3;
            const lush = Math.min(1, bare[at] / LUSH_REACH) * (0.8 + damp) + damp * 0.4;
            data[index * 4] = parts.kinds[index];
            data[index * 4 + 1] = (water[at] / LAND_REACH) * 255;
            data[index * 4 + 2] = (rock[at] / LAND_REACH) * 255;
            data[index * 4 + 3] = Math.min(1, lush) * 255;
        }
    }
}
/** Share of every `Surface` in a tile. */
function readShares({ kinds, numbers, masks }: TileParts, index: number, shares: Float32Array): void {
    shares.fill(0);
    const mask = numbers[index * 2] + numbers[index * 2 + 1] * 256 - 1;
    if (mask < 0) {
        shares[kinds[index]] = 1;
        return;
    }
    const stride = PART_COLUMNS * PART_CELLS;
    const start = (mask % PART_COLUMNS) * PART_CELLS + Math.floor(mask / PART_COLUMNS) * PART_CELLS * stride;
    for (let row = 0; row < PART_CELLS; row++) {
        for (let column = 0; column < PART_CELLS; column++) {
            shares[masks[start + column + row * stride]] += 1 / PART_CELLS ** 2;
        }
    }
}
/** Lowers every distance to what its neighbours allow, one pass down and one up. */
function spread(distances: Float32Array, width: number, height: number): void {
    const pull = (index: number, x: number, y: number, step: number) => {
        for (let dx = -1; dx <= 1; dx++) {
            if (x + dx >= 0 && x + dx < width && y + step >= 0 && y + step < height) {
                distances[index] = Math.min(distances[index], distances[index + dx + step * width] + (dx ? Math.SQRT2 : 1));
            }
        }
        if (x - 1 >= 0 && step < 0) {
            distances[index] = Math.min(distances[index], distances[index - 1] + 1);
        }
        if (x + 1 < width && step > 0) {
            distances[index] = Math.min(distances[index], distances[index + 1] + 1);
        }
    };
    for (let index = 0; index < distances.length; index++) {
        pull(index, index % width, Math.floor(index / width), -1);
    }
    for (let index = distances.length - 1; index >= 0; index--) {
        pull(index, index % width, Math.floor(index / width), 1);
    }
}
