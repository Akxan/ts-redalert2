import { describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel, Surface } from '@/engine/vfx/core/GroundModel';
import { getPartKind, PART_CELLS, PART_COLUMNS, readTileParts } from '@/engine/vfx/terrain/TileParts';
import { createMap } from './fixture';

const SEA = 10;
const BEACH = 60;
const GRASS = 90;
const ROCK = 120;
/** Used by coasts only, close to the colour of the sea. */
const SURF = 11;
const COLORS: Record<number, [number, number, number]> = {
    [SEA]: [20, 40, 90], [SURF]: [40, 70, 120], [BEACH]: [180, 160, 110], [GRASS]: [60, 90, 40], [ROCK]: [90, 80, 80],
};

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

function read(kinds: Record<string, TerrainType>, rows: string[], pictures: Record<string, ReturnType<typeof paint>>) {
    const names = Object.keys(kinds);
    const at = (rx: number, ry: number) => rows[ry][rx];
    const { map } = createMap(rows.length, (rx, ry) => ({ terrainType: kinds[at(rx, ry)] }));
    const ground = new GroundModel(map, TheaterType.Temperate);
    const tiles = map.tiles.getAll().map(({ rx, ry }) => ({ rx, ry, subTile: 0, tileNum: names.indexOf(at(rx, ry)) }));
    const palette = { getColor: (index: number) => { const [r, g, b] = COLORS[index] ?? [0, 0, 0]; return { r, g, b }; } };
    const parts = readTileParts(ground, tiles, { getTile: (n) => ({ files: [{ images: [pictures[names[n]]] }] }) }, palette);
    /** Share of each surface in the mask of a tile, undefined if it has none. */
    const sharesAt = (rx: number, ry: number) => {
        const index = (rx + ry * ground.width) * 2;
        const number = parts.numbers[index] + parts.numbers[index + 1] * 256;
        if (!number) {
            return undefined;
        }
        const shares = new Array<number>(7).fill(0);
        const left = ((number - 1) % PART_COLUMNS) * PART_CELLS;
        const top = Math.floor((number - 1) / PART_COLUMNS) * PART_CELLS;
        for (let row = 0; row < PART_CELLS; row++) {
            for (let column = 0; column < PART_CELLS; column++) {
                shares[parts.masks[left + column + (top + row) * PART_COLUMNS * PART_CELLS]] += 1 / PART_CELLS ** 2;
            }
        }
        return shares;
    };
    return { parts, sharesAt };
}

const kinds = { w: TerrainType.Water, s: TerrainType.Shore, g: TerrainType.Clear, c: TerrainType.Cliff };
const plain = { w: paint(() => SEA), g: paint(() => GRASS) };

describe('parts of a tile', () => {
    test('the coast is found inside of beach and water tiles, open water and land need no mask', () => {
        const rows = ['gggggg', 'gggggg', 'ssssss', 'wwwwww', 'wwwwww', 'wwwwww'];
        // Left half of the picture is water, with foam that no other tile has.
        const { parts, sharesAt } = read(kinds, rows, { ...plain, c: plain.g, s: paint((x) => (x < 28 ? SEA : x < 32 ? SURF : BEACH)) });
        const beach = sharesAt(2, 2)!;
        expect(beach[Surface.Water]).toBeGreaterThan(0.45);
        expect(beach[Surface.Water]).toBeLessThan(0.62);
        expect(beach[Surface.Sand]).toBeCloseTo(1 - beach[Surface.Water], 5);
        expect(sharesAt(2, 0)).toBeUndefined();
        expect(sharesAt(2, 4)).toBeUndefined();
        // All tiles with the same picture share one mask.
        expect(parts.height).toBe(PART_CELLS);
        expect(Math.max(...parts.numbers)).toBe(1);
    });

    test('left on the screen is towards smaller x and larger z', () => {
        const rows = ['gggg', 'ssss', 'wwww', 'wwww'];
        const { parts } = read(kinds, rows, { ...plain, c: plain.g, s: paint((x) => (x < 30 ? SEA : BEACH)) });
        const cell = (column: number, row: number) => parts.masks[column + row * PART_COLUMNS * PART_CELLS];
        expect(cell(4, 28)).toBe(Surface.Water);
        expect(cell(28, 4)).toBe(Surface.Sand);
        // The same as a question about a place on the map: tile 1, 1 and one without a mask.
        const kindAt = (x: number, z: number) => getPartKind(parts, Math.floor(x) + Math.floor(z) * rows.length, x * 256, z * 256);
        expect(kindAt(1.12, 1.9)).toBe(Surface.Water);
        expect(kindAt(1.9, 1.12)).toBe(Surface.Sand);
        expect(kindAt(1.5, 0.5)).toBeUndefined();
    });

    test('ground above and below a cliff is told from the rock', () => {
        const rows = ['ggggg', 'ggggg', 'ccccc', 'ggggg', 'ggggg'];
        const { sharesAt } = read(kinds, rows, { ...plain, s: plain.g, c: paint((_x, y) => (y < 10 ? GRASS : ROCK)) });
        const cliff = sharesAt(2, 2)!;
        expect(cliff[Surface.Grass]).toBeGreaterThan(0.12);
        expect(cliff[Surface.Rock]).toBeGreaterThan(0.6);
        expect(cliff[Surface.Water]).toBe(0);
    });

    test('missing pictures do no harm', () => {
        const { sharesAt } = read(kinds, ['ws', 'cg'], {} as any);
        expect([sharesAt(0, 0), sharesAt(1, 0), sharesAt(0, 1), sharesAt(1, 1)]).toEqual([undefined, undefined, undefined, undefined]);
    });
});
