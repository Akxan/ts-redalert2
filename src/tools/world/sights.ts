import type { LandType } from '@/game/type/LandType';
/** The map is looked through in squares of this many tiles, always three by three at once: about as much as the window shows. */
const SQUARE = 6;
/** Land counts from this many tiles on. A single one is only a corner of something. */
const LEAST_LAND = 8;
/** Of trees and buildings only the first count, or a dense wood would win against a village by the river. */
const MOST_TREES = 12, MOST_BUILDINGS = 4;
export interface SightTile {
    rx: number;
    ry: number;
    z: number;
    landType: LandType;
}
export interface SightMap {
    tiles: readonly SightTile[];
    isInside(tile: SightTile): boolean;
    hasBridge(tile: SightTile): boolean;
    trees: readonly SightTile[];
    buildings: readonly SightTile[];
}
interface Square {
    tiles: number;
    lands: Map<LandType, number>;
    heights: Set<number>;
    bridges: number;
    trees: number;
    buildings: number;
}
const addressOf = (x: number, y: number) => `${x},${y}`;
/** @returns The tile around which there is most to see, undefined if the map is smaller than one view */
export function findSight({ tiles, isInside, hasBridge, trees, buildings }: SightMap): { rx: number; ry: number } | undefined {
    const squares = new Map<string, Square>();
    const find = ({ rx, ry }: SightTile): Square => {
        const address = addressOf(Math.floor(rx / SQUARE), Math.floor(ry / SQUARE));
        let square = squares.get(address);
        if (!square) {
            squares.set(address, square = { tiles: 0, lands: new Map(), heights: new Set(), bridges: 0, trees: 0, buildings: 0 });
        }
        return square;
    };
    for (const tile of tiles) {
        if (isInside(tile)) {
            const square = find(tile);
            square.tiles++;
            square.lands.set(tile.landType, (square.lands.get(tile.landType) ?? 0) + 1);
            square.heights.add(tile.z);
            square.bridges += Number(hasBridge(tile));
        }
    }
    trees.forEach((tile) => find(tile).trees++);
    buildings.forEach((tile) => find(tile).buildings++);
    let best: { rx: number; ry: number } | undefined, most = -1;
    for (const address of squares.keys()) {
        const [x, y] = address.split(',').map(Number), view: Square[] = [];
        for (let i = 0; i < 9; i++) {
            const square = squares.get(addressOf(x - 1 + i % 3, y - 1 + Math.floor(i / 3)));
            // The edge of the map is no sight.
            if (square?.tiles === SQUARE * SQUARE) {
                view.push(square);
            }
        }
        const score = view.length < 9 ? -1 : rate(view);
        if (score > most) {
            most = score;
            best = { rx: Math.floor((x + 0.5) * SQUARE), ry: Math.floor((y + 0.5) * SQUARE) };
        }
    }
    return best;
}
function rate(view: readonly Square[]): number {
    const sum = (read: (square: Square) => number) => view.reduce((total, square) => total + read(square), 0);
    const lands = new Set(view.flatMap((square) => [...square.lands.keys()])), heights = new Set(view.flatMap((square) => [...square.heights]));
    const kinds = [...lands].filter((land) => sum((square) => square.lands.get(land) ?? 0) >= LEAST_LAND).length;
    return 3 * kinds + 2 * Math.min(3, heights.size - 1) + (sum((square) => square.bridges) ? 6 : 0) + 3 * Math.min(MOST_BUILDINGS, sum((square) => square.buildings)) + Math.min(MOST_TREES, sum((square) => square.trees)) / 2;
}
/** The sight of the map of a match. */
export function findSightOf(game: any): { rx: number; ry: number } | undefined {
    const { map } = game, objects: any[] = game.getWorld().getAllObjects();
    return findSight({
        tiles: map.tiles.getAll(), isInside: (tile) => map.mapBounds.isWithinBounds(tile), hasBridge: (tile) => !!map.tileOccupation.getBridgeOnTile(tile),
        trees: objects.filter((object) => object.isTerrain?.()).map(({ tile }) => tile), buildings: objects.filter((object) => object.isBuilding?.()).map(({ tile }) => tile),
    });
}
