import { describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { Coords } from '@/game/Coords';
import { Surface, type GroundObject } from '@/engine/vfx/core/GroundModel';
import type { TileArt } from '@/engine/vfx/traffic/GroundLook';
import { createBuilding } from './fixture';
import { createTraffic } from './trafficFixture';

const TILE = 256;
const middle = (n: number) => (n + 0.5) * TILE;
const COLORS = {
    grass: { r: 80, g: 100, b: 34 }, earth: { r: 96, g: 71, b: 44 }, sand: { r: 174, g: 148, b: 104 }, road: { r: 67, g: 66, b: 63 },
    water: { r: 24, g: 72, b: 96 }, snow: { r: 190, g: 212, b: 220 },
};
type ColorName = keyof typeof COLORS;
const NAMES = Object.keys(COLORS) as ColorName[];
/** Tiles in a row along x. Each is filled with one colour, or with one colour in its upper and another in its lower half. */
function createPaintedMap(looks: (ColorName | [ColorName, ColorName])[], terrainType: TerrainType, theater?: TheaterType) {
    const traffic = createTraffic(looks.length, () => ({ terrainType }), theater);
    looks.forEach((_, i) => Object.assign(traffic.getTile(i, 0)!, { tileNum: i, subTile: 0 }));
    const art: TileArt = {
        tileSets: {
            getTileImage: (tileNum) => {
                const [upper, lower] = [looks[tileNum]].flat();
                return { tileData: Array.from({ length: 900 }, (_, i) => NAMES.indexOf(i < 450 ? upper : lower ?? upper)) };
            },
        },
        isoPalette: { getColor: (index) => COLORS[NAMES[index]] },
    };
    traffic.kit.footing.look.setArt(art);
    const lookAt = (tile: number, along = 0.5) => traffic.kit.footing.look.surfaceAt((tile + along) * TILE, along * TILE, 0);
    return { ...traffic, lookAt };
}

describe('Footing', () => {
    const terrains = [TerrainType.Dirt, TerrainType.Pavement, TerrainType.Clear, TerrainType.Water];
    const [dirt, road, grass, lake] = [0, 1, 2, 3].map(middle);

    test('dry ground gives dust and wet ground gives mud, roads hardly any of both', () => {
        const { ctx, kit: { footing } } = createTraffic(4, (rx) => ({ terrainType: terrains[rx] }));
        const read = (x: number) => ({ ...footing.read(x, 0, 200) });
        expect(read(dirt).dust).toBeGreaterThan(read(grass).dust);
        expect(read(grass).dust).toBeGreaterThan(read(road).dust);
        expect(read(lake).dust).toBe(0);
        expect(read(dirt).mud).toBe(0);
        ctx.weather.wetness = 1;
        expect(read(dirt)).toMatchObject({ dust: 0, wet: 1 });
        expect(read(dirt).mud).toBeGreaterThan(read(grass).mud);
        expect(read(road)).toMatchObject({ dust: 0, mud: 0 });
    });

    test('snow covers everything but water, and its powder sticks in the rain', () => {
        const { ctx, ground, kit: { footing } } = createTraffic(4, (rx) => ({ terrainType: terrains[rx] }));
        ground.snow = () => 0.9;
        for (const x of [dirt, road, grass]) {
            expect(footing.read(x, 0, 200)).toMatchObject({ surface: Surface.Snow, mud: 0 });
            expect(footing.dust).toBeGreaterThan(0.5);
        }
        expect(footing.read(lake, 0, 200).surface).toBe(Surface.Water);
        ctx.weather.rain = 1;
        expect(footing.read(grass, 0, 200).dust).toBe(0);
    });

    test('a film of water is no puddle', () => {
        const { ground, kit: { footing } } = createTraffic(2);
        ground.water = (x) => (x < TILE ? 1.5 : 9);
        expect(footing.read(middle(0), 0, 200).puddle).toBe(0);
        expect(footing.isWater(middle(0), 200, 0)).toBe(false);
        expect(footing.read(middle(1), 0, 200)).toMatchObject({ puddle: 9, dust: 0, mud: 0 });
        expect(footing.isWater(middle(1), 200, 0)).toBe(true);
    });

    test('blood is only seen while the setting allows it', () => {
        const { ground, settings, kit: { footing } } = createTraffic(2);
        ground.blood = () => 0.8;
        expect(footing.read(200, 0, 200).blood).toBe(0.8);
        settings.gore.value = false;
        expect(footing.read(200, 0, 200).blood).toBe(0);
    });

    test('a bridge and the floor of a building are concrete, whatever lies below', () => {
        const { ground, place, kit: { footing } } = createTraffic(3);
        const deck: GroundObject = {
            isBuilding: () => false, isOverlay: () => true, isBridge: () => true, isHighBridge: () => true,
            rules: {}, art: {}, tile: { z: 0 }, tileElevation: 4,
        };
        place(deck, [[0, 0]], true);
        place(createBuilding(2), [[1, 0]], true);
        ground.water = ground.blood = ground.snow = () => 1;
        const height = Coords.tileHeightToWorld(4);
        expect(footing.read(middle(0), height + 5, 100)).toMatchObject({ onDeck: true, surface: Surface.Hard, puddle: 0, blood: 0 });
        expect(footing.y).toBeCloseTo(height, 3);
        ground.snow = () => 0;
        expect(footing.read(middle(1), 0, 100).surface).toBe(Surface.Hard);
    });
});

describe('GroundLook', () => {
    test('the pictures of the tiles tell earth, sand and concrete from grass', () => {
        const { lookAt } = createPaintedMap(['grass', 'earth', 'sand', 'road'], TerrainType.Clear);
        expect([0, 1, 2, 3].map((tile) => lookAt(tile))).toEqual([Surface.Grass, Surface.Soil, Surface.Sand, Surface.Hard]);
    });

    test('a beach is water up to the line that is painted on it, and always damp', () => {
        const { lookAt, kit: { footing } } = createPaintedMap([['water', 'sand'], ['sand', 'water']], TerrainType.Shore);
        expect([lookAt(0, 0.2), lookAt(0, 0.8)]).toEqual([Surface.Water, Surface.Sand]);
        expect([lookAt(1, 0.2), lookAt(1, 0.8)]).toEqual([Surface.Sand, Surface.Water]);
        expect(footing.read(0.8 * TILE, 0, 0.8 * TILE)).toMatchObject({ dust: 0, wet: 1 });
    });

    test('winter maps have bare earth and snow down to the water', () => {
        const winter = TheaterType.Snow;
        const open = createPaintedMap(['snow', 'earth'], TerrainType.Clear, winter);
        expect([open.lookAt(0), open.lookAt(1)]).toEqual([Surface.Snow, Surface.Rock]);
        const shore = createPaintedMap([['snow', 'water']], TerrainType.Shore, winter);
        expect([shore.lookAt(0, 0.2), shore.lookAt(0, 0.8)]).toEqual([Surface.Snow, Surface.Water]);
        // The terrain knows only the snow of the map there.
        open.ground.snow = () => 1;
        expect(open.kit.footing.read(middle(1), 0, middle(0)).surface).toBe(Surface.Rock);
        open.ctx.weather.snow = 1;
        expect(open.kit.footing.read(middle(1), 0, middle(0)).surface).toBe(Surface.Snow);
    });

    test('a missing picture changes nothing', () => {
        const { kit: { footing } } = createTraffic(2);
        footing.look.setArt({
            tileSets: { getTileImage: () => { throw new Error('missing'); } }, isoPalette: { getColor: () => ({ r: 0, g: 0, b: 0 }) },
        });
        expect(footing.look.surfaceAt(100, 100, 0)).toBe(Surface.Grass);
        expect(footing.look.surfaceAt(-100, 100, 0)).toBe(Surface.Soil);
    });
});
