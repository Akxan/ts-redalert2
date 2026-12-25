import { describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel, Surface, type GroundObject } from '@/engine/vfx/core/GroundModel';
import { PART_CELLS, PART_COLUMNS, type TileParts } from '@/engine/vfx/terrain/TileParts';
import { Coast, createShade } from '@/engine/vfx/terrain/water/Coast';
import { createShoreField, SHORE_SAMPLES, shoreAt, type ShoreField, type ShoreSource } from '@/engine/vfx/terrain/water/ShoreField';
import { findTiles } from '@/engine/vfx/terrain/water/waterMesh';
import { createMap } from './fixture';

const TILE = 256;

/** A square map whose water is given by a function of the place in tiles. */
function createSource(size: number, isWater: (x: number, y: number) => boolean, changes: Partial<ShoreSource> = {}): ShoreSource {
    const fine = 4;
    return {
        width: size,
        height: size,
        contains: () => true,
        waterAt: (index, column, row) => {
            let count = 0;
            for (let i = 0; i < fine * fine; i++) {
                const x = (index % size) + (column + ((i % fine) + 0.5) / fine) / SHORE_SAMPLES;
                const y = Math.floor(index / size) + (row + (Math.floor(i / fine) + 0.5) / fine) / SHORE_SAMPLES;
                count += isWater(x, y) ? 1 : 0;
            }
            return count / (fine * fine);
        },
        softnessOf: () => 1,
        ...changes,
    };
}
/** Distance to the bank at a place in tiles. */
const at = (field: ShoreField, x: number, y: number) => shoreAt(field, x * TILE, y * TILE);
/** What lies around a place of the field. */
function softnessAt({ left, top, columns, softness }: ShoreField, x: number, y: number): number {
    return softness[Math.floor((x - left) * SHORE_SAMPLES) + Math.floor((y - top) * SHORE_SAMPLES) * columns * SHORE_SAMPLES];
}

describe('the shore field', () => {
    test('grows evenly from a straight coast, positive on the water and negative on land', () => {
        // The coast lies in the middle of a tile, and not where samples meet.
        const field = createShoreField(createSource(24, (x) => x > 8.6))!;
        for (const way of [-1.5, -0.7, -0.2, 0.2, 0.7, 1.5, 3, 5]) {
            expect(at(field, 8.6 + way, 12)).toBeCloseTo(way * TILE, -1.2);
        }
    });

    test('has no steps along a coast that runs across the tiles', () => {
        const field = createShoreField(createSource(32, (x, y) => x + y > 32))!;
        for (let step = 0; step < 24; step++) {
            const along = step / 4 - 3;
            for (const way of [-0.5, 0.5, 2]) {
                const across = way * Math.SQRT1_2;
                expect(Math.abs(at(field, 16 + along + across, 16 - along + across) - way * TILE)).toBeLessThan(20);
            }
        }
    });

    test('knows the nearest bank around an island', () => {
        const field = createShoreField(createSource(32, (x, y) => Math.hypot(x - 16, y - 16) > 3))!;
        for (let turn = 0; turn < 16; turn++) {
            const angle = (turn / 16) * Math.PI * 2;
            expect(Math.abs(at(field, 16 + Math.cos(angle) * 6, 16 + Math.sin(angle) * 6) - 3 * TILE)).toBeLessThan(40);
        }
        expect(at(field, 16, 16)).toBeLessThan(-2 * TILE);
    });

    test('the sea goes on beyond the edge of the map', () => {
        const inside = (index: number) => (index % 20) + Math.floor(index / 20) > 10;
        const field = createShoreField(createSource(20, (_x, y) => y > 8, { contains: inside }))!;
        // At the corner that is cut off there is land above and nothing below, but no bank in the water.
        expect(at(field, 0.5, 14)).toBeGreaterThan(4 * TILE);
        expect(at(field, 19.5, 19.5)).toBeGreaterThan(7 * TILE);
    });

    test('carries the kind of the nearest bank over the water', () => {
        // Rock on the left, a beach on the right.
        const field = createShoreField(createSource(24, (x) => x > 4 && x < 20, { softnessOf: (index) => (index % 24 < 12 ? 0 : 1) }))!;
        expect(softnessAt(field, 6, 12)).toBeLessThan(0.05);
        expect(softnessAt(field, 18, 12)).toBeGreaterThan(0.95);
    });

    test('covers only the part of the map with water', () => {
        const field = createShoreField(createSource(40, (x, y) => x > 20 && x < 24 && y > 10 && y < 13))!;
        expect([field.left, field.top, field.columns, field.rows]).toEqual([18, 8, 8, 7]);
        expect(createShoreField(createSource(10, () => false))).toBeUndefined();
    });
});

const NO_PARTS: TileParts = { kinds: new Uint8Array(24 * 24), numbers: new Uint8Array(24 * 24 * 2), masks: new Uint8Array(0), height: 0 };
const createBridge = (): GroundObject => ({
    isBuilding: () => false, isOverlay: () => true, isBridge: () => true, isHighBridge: () => false, rules: {}, art: {},
});
const RIVER_BRIDGE: [number, number][] = [8, 9, 10, 11, 12, 13].map((rx) => [rx, 12]);
/** A river from x 8 to 14, with a low bridge over it if there is one to place. */
function createRiver(parts: TileParts = NO_PARTS, bridge?: GroundObject) {
    const world = createMap(24, (rx) => ({ terrainType: rx >= 8 && rx < 14 ? TerrainType.Water : rx === 14 ? TerrainType.Shore : TerrainType.Cliff }));
    const ground = new GroundModel(world.map, TheaterType.Temperate);
    if (bridge) {
        world.place(bridge, RIVER_BRIDGE, true);
    }
    return { ...world, ground, coast: new Coast(ground, world.map.tiles.getAll(), parts) };
}

describe('the coast of a map', () => {
    test('a river goes on below a low bridge', () => {
        const bridge = createBridge();
        const { ground, coast, place } = createRiver(NO_PARTS, bridge);
        expect(ground.surfaceOf(10 + 12 * 24)).toBe(Surface.Hard);
        const field = createShoreField(coast)!;
        expect(at(field, 11, 12.5)).toBe(at(createShoreField(createRiver().coast)!, 11, 12.5));
        expect(coast.findBridges(field)).toEqual(RIVER_BRIDGE.map(([rx, ry]) => rx + ry * 24));
        place(bridge, RIVER_BRIDGE, false);
        expect(coast.findBridges(field)).toEqual([]);
    });

    test('a bridge throws its shade a little towards the viewer', () => {
        const { coast } = createRiver();
        const field = createShoreField(coast)!;
        const shade = createShade(field, [10 + 12 * 24], coast.width);
        const isDark = (x: number, y: number) =>
            shade[Math.floor((x - field.left) * SHORE_SAMPLES) + Math.floor((y - field.top) * SHORE_SAMPLES) * field.columns * SHORE_SAMPLES] === 1;
        expect(isDark(10.1, 12.1)).toBe(true);
        expect(isDark(11.1, 12.5)).toBe(true);
        expect(isDark(10.5, 13.1)).toBe(true);
        expect(isDark(11.4, 12.5)).toBe(false);
        expect(isDark(9.9, 12.5)).toBe(false);
        expect(isDark(10.5, 11.9)).toBe(false);
    });

    test('runs through the middle of tiles where their pictures say so', () => {
        const stride = PART_COLUMNS * PART_CELLS;
        const masks = new Uint8Array(stride * PART_CELLS).fill(Surface.Sand);
        for (let row = 0; row < PART_CELLS; row++) {
            masks.fill(Surface.Water, row * stride, row * stride + PART_CELLS / 2);
        }
        const numbers = new Uint8Array(24 * 24 * 2);
        for (let ry = 0; ry < 24; ry++) {
            numbers[(14 + ry * 24) * 2] = 1;
        }
        const { coast } = createRiver({ ...NO_PARTS, numbers, masks, height: PART_CELLS });
        const field = createShoreField(coast)!;
        expect(at(field, 14, 12)).toBeCloseTo(TILE / 2, -1.2);
        expect(at(field, 15, 12)).toBeCloseTo(-TILE / 2, -1.2);
        // Beach on this side, cliffs on the other.
        expect(softnessAt(field, 13.5, 12)).toBeGreaterThan(0.9);
        expect(softnessAt(field, 8.5, 12)).toBeLessThan(0.1);
    });

    test('only tiles that show water or its bank are drawn', () => {
        const { ground, coast } = createRiver();
        const { water, bank } = findTiles(ground, createShoreField(coast)!, { land: 110, water: 60 });
        const columns = (tiles: number[]) => [...new Set(tiles.map((index) => index % 24))].sort((a, b) => a - b);
        expect(columns(water)).toEqual([7, 8, 9, 10, 11, 12, 13, 14]);
        expect(columns(bank)).toEqual([7, 8, 13, 14]);
    });
});
