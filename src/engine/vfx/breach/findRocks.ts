import { SIDES } from '@/game/breach/ramps';
import type { GroundModel } from '../core/GroundModel';
import { LEVEL } from './fall/findFallingWalls';
const TILE = 256;
/** Levels from which on a step between two cells is a wall of rock. */
const WALL = 1.5;
/** Rock beside a place on the ground: a side of a cell that is a wall. */
export interface RockSide {
    /** Point of the wall that is nearest to the place, and heights of its foot and its upper edge there. */
    x: number;
    z: number;
    low: number;
    top: number;
    /** Out of the rock, towards the lower ground. */
    outX: number;
    outZ: number;
    /** World units along the ground from the place. */
    distance: number;
}
type Ground = Pick<GroundModel, 'indexAt' | 'width' | 'height' | 'contains' | 'corners'>;
const own = [0, 0, 0, 0], beside = [0, 0, 0, 0];
/**
 * All walls near a place, the nearest one first.
 * @param reach World units
 */
export function findRocks(ground: Ground, x: number, z: number, reach: number): RockSide[] {
    const found: RockSide[] = [], { width, height } = ground;
    for (let cz = Math.floor((z - reach) / TILE); cz <= Math.floor((z + reach) / TILE); cz++) {
        for (let cx = Math.floor((x - reach) / TILE); cx <= Math.floor((x + reach) / TILE); cx++) {
            const index = cx + cz * width;
            if (cx < 0 || cz < 0 || cx >= width || cz >= height || !ground.contains(index)) {
                continue;
            }
            ground.corners(index, own);
            for (const { dx, dy, own: [a, b], other: [c, d] } of SIDES) {
                const nx = cx + dx, nz = cz + dy, neighbour = nx + nz * width;
                if (nx < 0 || nz < 0 || nx >= width || nz >= height || !ground.contains(neighbour)) {
                    continue;
                }
                ground.corners(neighbour, beside);
                if (own[a] - beside[c] + own[b] - beside[d] < 2 * WALL * LEVEL) {
                    continue;
                }
                // This cell is the upper one, and the wall is its side towards the neighbour.
                const lineX = (cx + (dx > 0 ? 1 : 0)) * TILE, lineZ = (cz + (dy > 0 ? 1 : 0)) * TILE;
                const px = dx ? lineX : Math.min((cx + 1) * TILE - 12, Math.max(cx * TILE + 12, x)), pz = dy ? lineZ : Math.min((cz + 1) * TILE - 12, Math.max(cz * TILE + 12, z));
                const distance = Math.hypot(px - x, pz - z);
                if (distance > reach) {
                    continue;
                }
                const [ax, az] = CORNERS[a], share = Math.abs(dx ? pz / TILE - cz - az : px / TILE - cx - ax);
                found.push({
                    x: px, z: pz, low: beside[c] + (beside[d] - beside[c]) * share, top: own[a] + (own[b] - own[a]) * share, outX: dx, outZ: dy, distance,
                });
            }
        }
    }
    return found.sort((a, b) => a.distance - b.distance);
}
/** Places of the corners of a cell in the order of `GroundModel.corners`. */
const CORNERS = [[0, 1], [0, 0], [1, 0], [1, 1]] as const;
