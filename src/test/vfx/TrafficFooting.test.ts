import { describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { Coords } from '@/game/Coords';
import { Surface, type GroundObject } from '@/engine/vfx/core/GroundModel';
import type { TileArt } from '@/engine/vfx/terrain/GroundLook';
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

const BRIDGE: GroundObject = {
    isBuilding: () => false, isOverlay: () => true, isBridge: () => true, isHighBridge: () => true,
    rules: {}, art: {}, tile: { z: 0 }, tileElevation: 4,
};

describe('Footing', () => {
    const terrains = [TerrainType.Dirt, TerrainType.Pavement, TerrainType.Clear, TerrainType.Water];
    const [dirt, road, grass, lake] = [0, 1, 2, 3].map(middle);

    test('dry ground gives dust, wet ground nothing and soaked ground mud, but not a road', () => {
        const { ctx, ground, kit: { footing } } = createTraffic(4, (rx) => ({ terrainType: terrains[rx] }));
        const read = (x: number) => ({ ...footing.read(x, 0, 200) });
        expect(read(dirt).dust).toBeGreaterThan(read(grass).dust);
        expect(read(grass).dust).toBeGreaterThan(read(road).dust);
        expect(read(lake).dust).toBe(0);
        ctx.weather.wetness = 1;
        expect(read(dirt)).toMatchObject({ dust: 0, wet: 1, mud: 0 });
        ctx.weather.wetness = 0;
        ground.mud = () => 0.7;
        const { mud } = footing.tones;
        for (const x of [dirt, grass]) {
            expect(read(x)).toMatchObject({ dust: 0, mud: 0.7, row: mud, printRow: mud, waterRow: mud });
        }
        expect(read(road)).toMatchObject({ mud: 0, waterRow: footing.tones.water });
        expect(read(road).dust).toBeGreaterThan(0);
        expect(read(lake)).toMatchObject({ mud: 0, waterRow: footing.tones.water });
    });

    test('snow on mud is slush as soon as it is trodden into it', () => {
        const { ground, kit: { footing } } = createTraffic(2);
        ground.snow = () => 0.6;
        ground.mud = () => 0.3;
        expect(footing.read(200, 0, 200)).toMatchObject({ surface: Surface.Snow, mud: 0, row: footing.tones.solid[Surface.Snow] });
        ground.mud = () => 0.6;
        expect(footing.read(200, 0, 200)).toMatchObject({ surface: Surface.Grass, mud: 0.6, row: footing.tones.mud });
    });

    test('snow covers everything but water, and its powder sticks in the rain', () => {
        const { ctx, ground, kit: { footing } } = createTraffic(4, (rx) => ({ terrainType: terrains[rx] }));
        ground.snow = () => 0.9;
        ctx.weather.snow = 0.9;
        for (const x of [dirt, road, grass]) {
            expect(footing.read(x, 0, 200)).toMatchObject({ surface: Surface.Snow, slush: false, mud: 0 });
            expect(footing.dust).toBeGreaterThan(0.5);
        }
        expect(footing.read(lake, 0, 200).surface).toBe(Surface.Water);
        ctx.weather.rain = 1;
        expect(footing.read(grass, 0, 200)).toMatchObject({ slush: true, dust: 0 });
    });

    test('snow turns to slush when it is thin and no more falls, but not on a winter map', () => {
        const isSlush = (theater: TheaterType, snowfall: number) => {
            const { ctx, ground, kit: { footing } } = createTraffic(2, () => ({ terrainType: TerrainType.Clear }), theater);
            ground.snow = () => 0.5;
            Object.assign(ctx.weather, { snow: 0.4, snowfall });
            return footing.read(200, 0, 200).slush;
        };
        expect(isSlush(TheaterType.Temperate, 0)).toBe(true);
        expect(isSlush(TheaterType.Temperate, 0.5)).toBe(false);
        expect(isSlush(TheaterType.Snow, 0)).toBe(false);
    });

    test('what breaks off a glaze is ice, and no dust comes from below it', () => {
        const { ctx, kit: { footing } } = createTraffic(4, (rx) => ({ terrainType: terrains[rx] }));
        const { solid, dust } = footing.tones;
        ctx.weather.ice = 1;
        for (const x of [dirt, road, grass]) {
            expect(footing.read(x, 0, 200)).toMatchObject({ ice: 1, dust: 0, row: solid[Surface.Snow], dustRow: dust[Surface.Snow] });
        }
        expect(footing.read(lake, 0, 200).ice).toBe(0);
        ctx.weather.ice = 0.2;
        expect(footing.read(grass, 0, 200).row).toBe(solid[Surface.Grass]);
    });

    test('a film of water is no puddle', () => {
        const { ground, kit: { footing } } = createTraffic(2);
        ground.water = (x) => (x < TILE ? 1.5 : 9);
        expect(footing.read(middle(0), 0, 200).puddle).toBe(0);
        expect(footing.isWater(middle(0), 200, 0)).toBe(false);
        expect(footing.read(middle(1), 0, 200)).toMatchObject({ puddle: 9, dust: 0, mud: 0 });
        expect(footing.isWater(middle(1), 200, 0)).toBe(true);
    });

    test('the water of a crater is muddy up to its edge, and red with blood in it', () => {
        const { ground, kit: { footing } } = createTraffic(4, () => ({ terrainType: TerrainType.Clear }));
        const { water, murky, bloody } = footing.tones;
        const rowAt = (x: number) => footing.read(x, 0, 400).waterRow;
        ground.water = () => 9;
        ground.relief = (x) => (x > 400 && x < 600 ? -30 : -3);
        expect([500, 390, 300].map(rowAt)).toEqual([murky, murky, water]);
        ground.blood = () => 0.5;
        expect(rowAt(500)).toBe(bloody);
    });

    test('a weight sinks into snow and breaks dry earth, but marks no water, roads and bridges', () => {
        const { ctx, ground, place, kit: { footing } } = createTraffic(4, (rx) => ({ terrainType: terrains[rx] }));
        const press = (y = 0) => [dirt, road, grass, lake].map((x) => footing.pressureAt(x, 200, y));
        expect(press()).toEqual([2, 0, 2, 0]);
        // Mud outlasts the wetness.
        ground.mud = () => 1;
        expect(press()).toEqual([1, 0, 1, 0]);
        ground.mud = () => 0;
        ctx.weather.wetness = 1;
        expect(press()).toEqual([1, 0, 1, 0]);
        ctx.weather.snow = 1;
        expect(press()).toEqual([2, 2, 2, 0]);
        place(BRIDGE, [[0, 0]], true);
        expect(press(Coords.tileHeightToWorld(4))[0]).toBe(0);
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
        place(BRIDGE, [[0, 0]], true);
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

    test('soaked sand is soft, but never brown', () => {
        const { ctx, ground, kit: { footing } } = createPaintedMap(['sand'], TerrainType.Clear);
        ground.mud = () => 1;
        expect(footing.read(200, 0, 200).mud).toBe(0);
        ctx.weather.wetness = 1;
        const { solid, water } = footing.tones;
        expect(footing.read(200, 0, 200)).toMatchObject({ surface: Surface.Sand, mud: 0.5, dust: 0, row: solid[Surface.Sand], waterRow: water });
    });

    test('winter maps have bare earth and snow down to the water', () => {
        const winter = TheaterType.Snow;
        const open = createPaintedMap(['snow', 'earth', ['earth', 'snow']], TerrainType.Clear, winter);
        expect([open.lookAt(0), open.lookAt(1)]).toEqual([Surface.Snow, Surface.Rock]);
        expect([open.lookAt(2, 0.2), open.lookAt(2, 0.8)]).toEqual([Surface.Rock, Surface.Snow]);
        const shore = createPaintedMap([['snow', 'water']], TerrainType.Shore, winter);
        expect([shore.lookAt(0, 0.2), shore.lookAt(0, 0.8)]).toEqual([Surface.Snow, Surface.Water]);
    });

    test('bare earth is as hard as rock in winter, white after new snow and soft when it thaws', () => {
        const { ground, kit: { footing } } = createPaintedMap(['earth'], TerrainType.Clear, TheaterType.Snow);
        const read = () => footing.read(middle(0), 0, middle(0));
        expect(read()).toMatchObject({ surface: Surface.Rock, mud: 0 });
        expect(footing.pressureAt(middle(0), middle(0), 0)).toBe(0);
        ground.snow = () => 1;
        expect(read().surface).toBe(Surface.Snow);
        ground.snow = () => 0;
        ground.mud = () => 0.5;
        expect(read()).toMatchObject({ surface: Surface.Soil, mud: 0.5, row: footing.tones.mud });
        expect(footing.pressureAt(middle(0), middle(0), 0)).toBe(1);
    });

    test('says what most of a tile is, whatever the frost makes of it', () => {
        const kinds = (...options: Parameters<typeof createPaintedMap>) => {
            const { look } = createPaintedMap(...options).kit.footing;
            return options[0].map((_, tile) => look.kindOf(tile));
        };
        expect(kinds(['grass', 'earth', 'sand', 'road'], TerrainType.Clear)).toEqual([Surface.Grass, Surface.Soil, Surface.Sand, Surface.Hard]);
        expect(kinds(['snow', 'earth', ['earth', 'snow']], TerrainType.Clear, TheaterType.Snow)).toEqual([Surface.Snow, Surface.Soil, Surface.Snow]);
        expect(kinds([['water', 'sand']], TerrainType.Shore)).toEqual([Surface.Sand]);
        expect(kinds(['road'], TerrainType.Cliff)).toEqual([Surface.Rock]);
    });

    test('a road ends where the picture of its edge does, not at the border of a tile', () => {
        const summer = createPaintedMap([['road', 'grass'], ['sand', 'road']], TerrainType.Clear);
        expect([summer.lookAt(0, 0.2), summer.lookAt(0, 0.8)]).toEqual([Surface.Hard, Surface.Grass]);
        expect([summer.lookAt(1, 0.2), summer.lookAt(1, 0.8)]).toEqual([Surface.Sand, Surface.Hard]);
        const winter = createPaintedMap([['road', 'snow'], 'road'], TerrainType.Clear, TheaterType.Snow);
        expect([winter.lookAt(0, 0.2), winter.lookAt(0, 0.8), winter.lookAt(1)]).toEqual([Surface.Hard, Surface.Snow, Surface.Hard]);
        // The terrain knows only the snow of the map there.
        winter.ground.snow = () => 1;
        expect(winter.kit.footing.read(0.2 * TILE, 0, 0.2 * TILE).surface).toBe(Surface.Hard);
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
