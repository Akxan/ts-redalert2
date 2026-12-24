import type { MapFile } from '@/data/MapFile';
import { Overlay, Terrain } from '@/data/MapObjects';
import { Engine } from '@/engine/Engine';
import { TerrainType } from '@/engine/type/TerrainType';
import { type Corners, findRamp, readCorners, SIDES } from '@/game/breach/ramps';
import { type Tile, TileCollection } from '@/game/map/TileCollection';
import { Rules } from '@/game/rules/Rules';
import type { TileSets } from '@/game/theater/TileSets';

/** Ground made for a test. What is not said is a flat meadow at level 0. */
export interface Landscape {
    /** Cells along one side of the map as one sees it, 64 when nothing is said. Its middle is the cell with both numbers equal to this. */
    size?: number;
    /** Level of a flat cell. */
    level?(x: number, y: number): number;
    /** Levels of the corners of a cell that is not flat. */
    corners?(x: number, y: number): Corners | undefined;
    isWater?(x: number, y: number): boolean;
    overlays?: { name: string; rx: number; ry: number; value?: number }[];
    terrain?: { name: string; rx: number; ry: number }[];
    starts?: { x: number; y: number }[];
}
type Picture = Pick<Tile, 'tileNum' | 'subTile'>;
type Place = readonly [x: number, y: number];
const NO_BACKS = { cliffBackImpassability: 0 };
/** Ground at the water has pictures of its own, which are neither land nor water. */
const SHORE = [TerrainType.Shore, TerrainType.Pavement, TerrainType.Dirt];
const DEPTHS = [4, 2, 0];

/** Lays out a map file anew. The pictures of the cells are those that the map has at places of the same shape, so that its cliffs are cliffs. */
export function reshape(map: MapFile, tileSets: TileSets, land: Landscape): void {
    const { size = 64, overlays = [], terrain = [], starts } = land, rules = new Rules(Engine.getRules());
    const isInside = ([x, y]: Place) => x >= 0 && y >= 0 && Math.abs(x - y) < size && x + y > size && x + y <= 3 * size;
    const shapeOf = ([x, y]: Place): Corners | undefined => {
        const level = land.level?.(x, y) ?? 0;
        return isInside([x, y]) ? land.corners?.(x, y) ?? [level, level, level, level] : undefined;
    };
    const find = findPictures(map, tileSets);
    map.fullSize = { ...map.fullSize, width: size, height: size };
    map.localSize = { x: 2, y: 4, width: size - 4, height: size - 11 };
    map.tiles = [];
    for (let dy = 0; dy < 2 * size; dy++) {
        for (let dx = dy % 2; dx < 2 * size - 1; dx += 2) {
            const rx = (dx + dy) / 2 + 1, ry = dy - rx + size + 1, { z } = findRamp(shapeOf([rx, ry])!)!;
            map.tiles.push({ dx, dy, rx, ry, z, ...find([rx, ry], shapeOf, ([x, y]) => !!land.isWater?.(x, y)) });
        }
    }
    map.overlays = overlays.map(({ name, rx, ry, value = 0 }) => Object.assign(new Overlay(), { id: rules.getOverlayId(name), value, rx, ry }));
    map.terrains = terrain.map(({ name, rx, ry }) => Object.assign(new Terrain(), { name, rx, ry }));
    map.smudges = map.structures = map.vehicles = map.infantries = map.aircrafts = [];
    map.startingLocations = starts ?? [{ x: size - 22, y: size + 2 }, { x: size + 22, y: size - 2 }];
}
/** What the picture of a cell has to show: its ramp, whether it is water, and the steps to some of its neighbours. */
function describe(at: (place: Place) => Corners | undefined, isWet: (place: Place) => boolean, [x, y]: Place, depth: number): string {
    const own = at([x, y])!;
    const steps = SIDES.slice(0, depth).map(({ dx, dy, own: sides, other }) => {
        const beside = at([x + dx, y + dy]);
        return beside ? sides.map((corner, i) => Math.max(-4, Math.min(4, own[corner] - beside[other[i]]))).join() : '-';
    });
    return [findRamp(own)!.rampType, isWet([x, y]), ...steps].join('|');
}
function findPictures(map: MapFile, tileSets: TileSets): (place: Place, at: (place: Place) => Corners | undefined, isWet: (place: Place) => boolean) => Picture {
    const tiles = new TileCollection(map.tiles, tileSets as any, NO_BACKS, () => 0), known = DEPTHS.map(() => new Map<string, Tile[]>());
    const tileAt = ([x, y]: Place) => x < 0 || y < 0 ? undefined : tiles.getByMapCoords(x, y);
    const shapeOf = (place: Place) => {
        const tile = tileAt(place);
        return tile && readCorners(tile);
    };
    const isWet = (place: Place) => tileAt(place)?.terrainType === TerrainType.Water;
    tiles.forEach((tile) => {
        if (SHORE.includes(tile.terrainType)) {
            return;
        }
        DEPTHS.forEach((depth, i) => {
            const key = describe(shapeOf, isWet, [tile.rx, tile.ry], depth), list = known[i].get(key) ?? [];
            known[i].set(key, list);
            list.push(tile);
        });
    });
    return ([x, y], at, isWetThere) => {
        const list = DEPTHS.map((depth, i) => known[i].get(describe(at, isWetThere, [x, y], depth))).find(Boolean);
        if (!list) {
            throw new Error(`The map has no picture for the cell ${x},${y}`);
        }
        const { tileNum, subTile } = list[(x * 7 + y * 13) % list.length];
        return { tileNum, subTile };
    };
}
