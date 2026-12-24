import { Liquid } from '../event/ConductionEvent';
import type { GameMap } from '../GameMap';
import type { Tile, TileCollection } from '../map/TileCollection';
import { LandType } from '../type/LandType';
/** Ground on which puddles stand. Rock, cliffs and walls shed the water. */
const OPEN_GROUND = new Set([LandType.Clear, LandType.Road, LandType.Beach, LandType.Rough, LandType.Railroad, LandType.Weeds, LandType.Tiberium]);
/** Ground that is less wet than this is only damp. */
const MIN_WETNESS = 40;
/** Percent of the cells with a puddle for every point of wetness, three out of four on soaked ground. */
const PUDDLES_PER_POINT = 0.75;
/** The cells around a cell. The straight ways come first, so that the current runs outwards like a star and not to one side. */
const AROUND = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
/** The neighbours that water can flow to. A fall or a wall of rock parts it. */
export function getLevelNeighbours({ rx, ry, z }: Tile, tiles: TileCollection): Tile[] {
    const neighbours: Tile[] = [];
    for (const [x, y] of AROUND) {
        // A negative place would be read as one at the other end of the map.
        const tile = rx + x < 0 || ry + y < 0 ? undefined : tiles.getByMapCoords(rx + x, ry + y);
        if (tile && Math.abs(tile.z - z) <= 1) {
            neighbours.push(tile);
        }
    }
    return neighbours;
}
/** 0 to 99, how soon a cell gets a puddle in the rain: the hollows first. Always the same for a place, in every match. */
export function getPuddleRank(rx: number, ry: number): number {
    let hash = Math.imul(rx, 0x165667b1) ^ Math.imul(ry, 0x27d4eb2f);
    hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
    hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39);
    return ((hash ^ (hash >>> 15)) >>> 0) % 100;
}
/** @param wetness 0 dry to 100 soaked, see `getWetness` */
export function hasPuddle({ rx, ry }: { rx: number; ry: number }, wetness: number): boolean {
    return wetness >= MIN_WETNESS && getPuddleRank(rx, ry) < wetness * PUDDLES_PER_POINT;
}
/** The liquid on a cell that carries electric current, nothing where it is dry. What stands on a bridge above it is not in it. */
export function findLiquid(tile: Tile, map: GameMap, wetness: number): Liquid | undefined {
    const { landType } = tile;
    if (landType === LandType.Water) {
        return Liquid.Water;
    }
    if (landType === LandType.Beach && getLevelNeighbours(tile, map.tiles).some((neighbour) => neighbour.landType === LandType.Water)) {
        return Liquid.Wet;
    }
    // It does not rain through a bridge or a roof.
    const isWet = OPEN_GROUND.has(landType) && hasPuddle(tile, wetness) && tile.onBridgeLandType === undefined && !map.getObjectsOnTile(tile).some((object) => object.isBuilding());
    return isWet ? Liquid.Wet : undefined;
}
