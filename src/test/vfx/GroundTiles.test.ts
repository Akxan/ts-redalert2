import { describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel, Paving, Surface, type GroundObject } from '@/engine/vfx/core/GroundModel';
import { readGroundPictures } from '@/engine/vfx/terrain/TileLooks';
import { Face, GroundTiles } from '@/engine/vfx/weather/GroundTiles';
import { HillRims } from '@/engine/vfx/weather/HillRims';
import { createBuilding, createMap, createPools } from './fixture';

const TILE = 256;
const GRASS = 1;
const ASPHALT = 2;
const EARTH = 3;
const SNOW = 4;
const COLORS: Record<number, [number, number, number]> = { [GRASS]: [74, 100, 40], [ASPHALT]: [90, 90, 92], [EARTH]: [74, 52, 32], [SNOW]: [200, 212, 228] };

/** Pixels of the diamond in the order of the file, from the colour at a place in the picture. */
function paint(color: (x: number, y: number) => number) {
    const data: number[] = [];
    for (let y = 0; y < 29; y++) {
        const width = y < 15 ? 4 * (y + 1) : 116 - 4 * y;
        for (let x = 0; x < width; x++) {
            data.push(color(30 - width / 2 + x, y));
        }
    }
    return { tileData: Uint8Array.from(data) };
}
/** A row of tiles along x with the ground that the weather sees on them. */
function createRow(row: { terrainType: TerrainType; picture: ReturnType<typeof paint> }[], theater = TheaterType.Temperate) {
    const pools = createPools(row.length, (rx) => ({ terrainType: row[rx].terrainType }));
    const ground = new GroundModel(pools.map, theater);
    const tiles = pools.map.tiles.getAll().map(({ rx, ry }) => ({ rx, ry, subTile: 0, tileNum: rx }));
    const palette = { getColor: (index: number) => { const [r, g, b] = COLORS[index] ?? [0, 0, 0]; return { r, g, b }; } };
    const read = () => readGroundPictures(ground, tiles, { getTile: (n) => ({ files: [{ images: [row[n].picture] }] }) }, palette as Parameters<typeof readGroundPictures>[3]);
    const grounds = new GroundTiles(ground, pools.light, pools.view, 0);
    /** Along the row from the left corner of the picture (0) to the right one (1). */
    const lookAt = (tile: number, across: number) => grounds.lookAt((tile + across) * TILE, (1 - across) * TILE);
    return { ...pools, ground, grounds, read, lookAt };
}
const lowBridge: GroundObject = { isBuilding: () => false, isOverlay: () => true, isBridge: () => true, isHighBridge: () => false, rules: {}, art: {} };

describe('looks of tiles', () => {
    test('a road ends in the grass, and dirt on it is still a road', () => {
        const { grounds, read, lookAt } = createRow([
            { terrainType: TerrainType.Pavement, picture: paint((x) => (x < 30 ? ASPHALT : GRASS)) },
            { terrainType: TerrainType.Pavement, picture: paint((x) => (x < 30 ? ASPHALT : EARTH)) },
        ]);
        grounds.setParts(read().looks);
        expect([lookAt(0, 0.2), lookAt(0, 0.8)]).toEqual([Surface.Hard, Surface.Grass]);
        expect([lookAt(1, 0.2), lookAt(1, 0.8)]).toEqual([Surface.Hard, Surface.Hard]);
    });

    test('plain ground is what its picture shows', () => {
        const { grounds, read, lookAt } = createRow([
            { terrainType: TerrainType.Clear, picture: paint(() => GRASS) },
            { terrainType: TerrainType.Clear, picture: paint((x) => (x < 30 ? GRASS : EARTH)) },
        ]);
        expect(lookAt(1, 0.8)).toBe(Surface.Grass);
        grounds.setParts(read().looks);
        expect(lookAt(0, 0.5)).toBe(Surface.Grass);
        expect([lookAt(1, 0.2), lookAt(1, 0.8)]).toEqual([Surface.Grass, Surface.Soil]);
    });

    test('in winter a little bare soil is enough to be covered by new snow', () => {
        const spotted = paint((x, y) => ((x + y) % 3 ? SNOW : EARTH));
        const { grounds, read, lookAt } = createRow([{ terrainType: TerrainType.Clear, picture: spotted }], TheaterType.Snow);
        grounds.setParts(read().looks);
        expect(lookAt(0, 0.5)).toBe(Surface.Soil);
    });

    test('the pictures are read once for a match', () => {
        const { read } = createRow([{ terrainType: TerrainType.Clear, picture: paint(() => GRASS) }]);
        expect(read()).toBe(read());
    });
});

describe('GroundTiles', () => {
    const codeOf = (grounds: GroundTiles, tile: number) => (grounds.uniforms.uFaces.value.image.data as Uint8Array)[tile * 4 + 3];

    test('the picture of a tile does not count as long as a low bridge covers it', () => {
        const { ground, grounds, read, lookAt, place } = createRow([
            { terrainType: TerrainType.Clear, picture: paint((x) => (x < 30 ? GRASS : EARTH)) },
            { terrainType: TerrainType.Clear, picture: paint(() => GRASS) },
        ]);
        grounds.setParts(read().looks);
        place(lowBridge, [[0, 0]], true);
        grounds.update(0);
        expect(ground.pavingOf(0)).toBe(Paving.LowBridge);
        expect([lookAt(0, 0.2), lookAt(0, 0.8), lookAt(1, 0.5)]).toEqual([Surface.Hard, Surface.Hard, Surface.Grass]);
        place(lowBridge, [[0, 0]], false);
        grounds.update(0);
        expect([lookAt(0, 0.2), lookAt(0, 0.8)]).toEqual([Surface.Grass, Surface.Soil]);
    });

    test('knows the tiles that a building paves', () => {
        const plain = { terrainType: TerrainType.Clear, picture: paint(() => GRASS) };
        const { grounds, place } = createRow([plain, plain, plain]);
        const refinery = createBuilding(3);
        refinery.art.bibShape = 'YARD';
        place(createBuilding(3), [[0, 0]], true);
        place(refinery, [[1, 0]], true);
        grounds.update(0);
        expect([0, 1, 2].map((tile) => codeOf(grounds, tile) & Face.Yard)).toEqual([0, Face.Yard, 0]);
        expect([0, 1, 2].map((tile) => codeOf(grounds, tile) & Face.Built)).toEqual([Face.Built, Face.Built, 0]);
        expect(codeOf(grounds, 2) & Face.Sheltered).toBe(Face.Sheltered);
        expect(codeOf(grounds, 1) & 7).toBe(Surface.Grass);
    });
});

describe('HillRims', () => {
    const LAST_ROW = 16;
    /** All edges between two rows of tiles as [x, y, edge]. */
    function find(z: (rx: number, ry: number) => number, top = 0, bottom = LAST_ROW, rampType: (rx: number, ry: number) => number = () => 0) {
        const { map } = createMap(8, (rx, ry) => ({ z: z(rx, ry), rampType: rampType(rx, ry) }));
        const rims = new HillRims(new GroundModel(map, TheaterType.Temperate));
        rims.update(top, bottom);
        const data = rims.uniforms.uRims.value.image.data as Uint8Array;
        const { x: first, y: count } = rims.uniforms.uRimRange.value;
        return Array.from({ length: count }, (_, i) => [data[(first + i) * 4], data[(first + i) * 4 + 1], data[(first + i) * 4 + 3]]);
    }
    const plateau = (rx: number, ry: number) => (rx >= 3 && rx < 5 && ry >= 3 && ry < 5 ? 2 : 0);

    test('are where a hill hides lower ground behind it', () => {
        expect(find(() => 3)).toEqual([]);
        expect(find(plateau)).toEqual([[3, 3, 0], [3, 3, 1], [3, 4, 0], [4, 3, 1]]);
    });

    test('are not where a ramp leads up from behind', () => {
        // One ramp along each row of the back side.
        const slope = (rx: number) => (rx >= 4 ? 1 : 0);
        expect(find(slope, 0, LAST_ROW, (rx) => (rx === 3 ? 1 : 0))).toEqual([]);
        expect(find(slope)).toHaveLength(8);
    });

    test('are only shown for the rows in the view', () => {
        expect(find(plateau, 7, 9)).toEqual([[3, 4, 0], [4, 3, 1]]);
        expect(find(plateau, 9, 40)).toEqual([]);
        expect(find(plateau, -20, -3)).toEqual([]);
    });
});
