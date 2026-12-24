import * as THREE from 'three';
import { Loose } from '@/game/breach/GroundPlan';
import { DIRECTIONS } from '@/game/breach/findCut';
import type { Tile, TileCollection } from '@/game/map/TileCollection';
/** What lies on ground that has moved, on the small map: the smoother the way, the lighter it is. */
const COLORS: Partial<Record<Loose, THREE.Color>> = {
    [Loose.Rubble]: new THREE.Color('rgb(82, 74, 66)'),
    [Loose.Gravel]: new THREE.Color('rgb(115, 99, 74)'),
    [Loose.Cleared]: new THREE.Color('rgb(148, 127, 90)'),
};
/** High ground right above a fresh wall, so that the sides of a cut stand out like the cliffs of the map. */
const EDGE_COLOR = new THREE.Color('rgb(49, 44, 41)');
/** Colour of a cell of the small map whose ground has broken, nothing if it looks as the map has it. */
export function getBrokenColor(tiles: Pick<TileCollection, 'brokenGround' | 'getByMapCoords'>, tile: Tile): THREE.Color | undefined {
    const { brokenGround } = tiles;
    if (!brokenGround) {
        return undefined;
    }
    return COLORS[brokenGround.getLoose(tile)] ?? (DIRECTIONS.some(({ x, y }) => {
        const beside = tiles.getByMapCoords(tile.rx + x, tile.ry + y);
        return beside && beside.z < tile.z && brokenGround.isWallBetween(tile, beside);
    }) ? EDGE_COLOR : undefined);
}
