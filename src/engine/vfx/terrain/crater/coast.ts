import { Surface } from "../../core/GroundModel";
import { PAGE_SIZE, PAGE_TILES } from "../TerrainPage";
const TILE = PAGE_SIZE / PAGE_TILES;
/** Tiles between the places where it is looked for water. */
const STEP = 0.4;
/** Tiles of a page in which the sea begins or that lie next to such a tile, one bit each. */
export function findCoast(px: number, pz: number, kindAt: (x: number, z: number) => Surface): number {
    let coast = 0;
    for (let tile = 0; tile < PAGE_TILES * PAGE_TILES; tile++) {
        const isCoast = isNearSea(px * PAGE_TILES + (tile % PAGE_TILES), pz * PAGE_TILES + Math.floor(tile / PAGE_TILES), kindAt);
        coast |= isCoast ? 1 << tile : 0;
    }
    return coast;
}
function isNearSea(rx: number, ry: number, kindAt: (x: number, z: number) => Surface): boolean {
    for (let z = ry - 0.9; z < ry + 2; z += STEP) {
        for (let x = rx - 0.9; x < rx + 2; x += STEP) {
            if (kindAt(x * TILE, z * TILE) === Surface.Water) {
                return true;
            }
        }
    }
    return false;
}
