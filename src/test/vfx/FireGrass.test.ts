import { afterEach, describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { GlowSpots } from '@/engine/vfx/fire/GlowSpots';
import { CELL_SIZE, GrassField } from '@/engine/vfx/fire/grass/GrassField';
import type { GrassFires } from '@/engine/vfx/fire/grass/GrassFires';
import { Meadows } from '@/engine/vfx/fire/match/Meadows';
import { ASH_SECONDS } from '@/engine/vfx/terrain/turf/turfRules';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { EffectsQuality, getQualityProfile, type QualityTier } from '@/performance/quality/VisualQuality';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { Color } from '@/util/Color';
import { createBuilding, createMap } from './fixture';
import { createFireScene } from './fireFixture';
import { createObject, expectNoErrors, restoreQuality, TILE } from './wreckFixture';

afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const MIDDLE = 12 * TILE;
const TIERS = [1, 2, 3, 4, 5] as QualityTier[];
const ROAD = { terrainType: TerrainType.Pavement };
/** Cells that burn or have burnt. */
const readCells = (field: GrassField) => {
    const cells: { x: number; z: number }[] = [];
    for (let cell = 0; cell < field.width * field.height; cell++) {
        if (!field.isGreen(cell)) {
            cells.push({ x: cell % field.width, z: Math.floor(cell / field.width) });
        }
    }
    return cells;
};

describe('GrassField', () => {
    test('has four cells along the edge of a tile', () => {
        const field = new GrassField(3, 2);
        expect([field.width, field.height, field.texels.length]).toEqual([12, 8, 12 * 8 * 2]);
        expect(field.cellAt(0, 0)).toBe(0);
        expect(field.cellAt(CELL_SIZE * 1.5, CELL_SIZE * 2.5)).toBe(25);
        expect([field.cellAt(-1, 0), field.cellAt(0, -1), field.cellAt(3 * TILE, 0), field.cellAt(0, 2 * TILE)]).toEqual([-1, -1, -1, -1]);
        expect([field.burningAt(-1, 0), field.charredAt(-1, 0)]).toEqual([0, 0]);
    });

    test('burns, glows black and gets green again', () => {
        const field = new GrassField(2, 2);
        const at = [CELL_SIZE * 1.5, CELL_SIZE * 0.5] as const;
        const pass = (seconds: number) => {
            for (let i = 0; i < seconds * 4; i++) {
                field.update(0.25);
            }
        };
        field.setFlames(1, 0.6);
        expect(field.isGreen(1)).toBe(false);
        expect(field.burningAt(...at)).toBeCloseTo(0.6, 2);
        field.burnDown(1, 100);
        expect([field.burningAt(...at), field.charredAt(...at)]).toEqual([0, 1]);
        pass(30);
        expect(field.charredAt(...at)).toBeCloseTo(14 / 15);
        pass(45);
        expect(field.charredAt(...at)).toBeGreaterThan(0.3);
        expect(field.charredAt(...at)).toBeLessThan(0.7);
        pass(30);
        expect(field.isGreen(1)).toBe(true);
    });

    test('tells readers what has changed since they looked', () => {
        const field = new GrassField(20, 20);
        const catchUp = (from: number) => Array.from({ length: field.version - from }, (_, i) => field.changedAt(from + i + 1));
        field.setFlames(5, 1);
        field.setFlames(5, 1);
        field.setFlames(9, 1);
        expect(field.version).toBe(2);
        expect(catchUp(0)).toEqual([5, 9]);
        const seen = field.version;
        field.burnDown(5, 100);
        expect(catchUp(seen)).toEqual([5, 5]);
        for (let i = 0; i < 2100; i++) {
            field.setFlames(i % 1600, i < 1600 ? 0.5 : 0.2);
        }
        // Too much has happened, all has to be read again.
        expect(field.changedAt(seen + 1)).toBeUndefined();
        expect(field.changedAt(field.version)).toBe(499);
        expect(field.changedAt(field.version + 1)).toBeUndefined();
        const before = field.version;
        field.clear();
        expect(field.changedAt(before + 1)).toBeUndefined();
        expect(field.texels.every((value) => value === 0)).toBe(true);
    });

    test('lets the oldest place get green when too many are burnt', () => {
        const field = new GrassField(10, 10);
        field.limit = 3;
        for (const cell of [1, 2, 3, 4]) {
            field.burnDown(cell, 100);
        }
        expect([1, 2, 3, 4].map((cell) => field.isGreen(cell))).toEqual([true, false, false, false]);
    });

    test('is scorched around a place, but not where it burns or outside the map', () => {
        const field = new GrassField(2, 2);
        const black = () => Array.from({ length: 64 }, (_, cell) => cell).filter((cell) => field.texels[cell * 2 + 1]);
        field.setFlames(9, 1);
        field.scorch(CELL_SIZE, CELL_SIZE, 100);
        expect(black()).toEqual([0, 1, 8]);
        expect(field.texels[9 * 2]).toBe(255);
        field.scorch(0, 2 * TILE, 100);
        expect(black()).toEqual([0, 1, 8, 56]);
    });
});

describe('grass fires', () => {
    const start = (options: Parameters<typeof createFireScene>[0] = {}) => {
        const scene = createFireScene(options);
        const { field, grass } = scene.parts as { field: GrassField; grass: GrassFires };
        const wind = (x: number, z: number) => Object.assign(scene.ctx.wind, { x, z });
        /** Not every spot has enough grass, so it takes some attempts. */
        const light = (x = MIDDLE, z = MIDDLE) => {
            let lit = 0;
            for (let i = 0; i < 40 && !lit; i++) {
                lit = grass.ignite(x, z, 60, 4);
            }
            return grass.cells.count;
        };
        return { ...scene, field, grass, wind, light };
    };

    test('spread, die down and leave black ground', () => {
        const { grass, field, light, run } = start();
        // How far one of them gets is chance.
        let most = 0;
        for (let i = 0; i < 60 && most <= 12; i++) {
            if (!grass.cells.count) {
                expect(light(MIDDLE + (i % 5 - 2) * 400, MIDDLE + (i % 3 - 1) * 400)).toBeGreaterThan(0);
            }
            run(1);
            most = Math.max(most, grass.cells.count);
        }
        expect(most).toBeGreaterThan(12);
        run(90);
        expect(grass.cells.count).toBe(0);
        expect(grass.fires.every(({ count }) => count === 0)).toBe(true);
        const burnt = readCells(field);
        expect(burnt.length).toBeGreaterThan(20);
        expect(field.texels.some((value, i) => i % 2 === 0 && value > 0)).toBe(false);
        // As long as its ash lies there.
        run(ASH_SECONDS * 0.6);
        expect(readCells(field)).toHaveLength(0);
    });

    test('run with the wind, fast when it is strong', () => {
        const spread = (windX: number) => {
            const { field, light, run, wind } = start();
            wind(windX, 0);
            light();
            run(3.5);
            const cells = readCells(field);
            const middle = MIDDLE / CELL_SIZE;
            return { size: cells.length, ahead: Math.max(...cells.map(({ x }) => x - middle)), behind: Math.max(...cells.map(({ x }) => middle - x)) };
        };
        const calm = spread(0);
        const storm = spread(420);
        expect(storm.size).toBeGreaterThan(calm.size);
        expect(storm.ahead).toBeGreaterThan(storm.behind * 2);
        expect(storm.ahead).toBeGreaterThan(calm.ahead);
    });

    test('stop at roads, water, rock and slopes of craters', () => {
        for (const terrainType of [TerrainType.Pavement, TerrainType.Water, TerrainType.Rock1]) {
            const { field, light, run, wind } = start({ spec: (rx) => (rx >= 13 ? { terrainType } : {}) });
            wind(500, 0);
            light();
            run(25);
            const cells = readCells(field);
            expect(cells.length).toBeGreaterThan(8);
            expect(Math.max(...cells.map(({ x }) => x))).toBeLessThan(13 * 4);
        }
        const { ctx, grass, light } = start({ hasTerrain: true });
        ctx.terrain.dig(MIDDLE, MIDDLE, 200, 70);
        grass.ignite(MIDDLE, MIDDLE, 40, 30);
        expect(light()).toBe(0);
    });

    test('find nothing to burn on the earth around a crater', () => {
        const { ctx, field, light, run, wind } = start({ hasTerrain: true });
        ctx.terrain.dig(MIDDLE, MIDDLE, 128, 40);
        wind(-300, 0);
        light(MIDDLE + 300, MIDDLE);
        run(25);
        const distances = readCells(field).map(({ x, z }) => Math.hypot((x + 0.5) * CELL_SIZE - MIDDLE, (z + 0.5) * CELL_SIZE - MIDDLE));
        expect(distances.length).toBeGreaterThan(20);
        expect(Math.min(...distances)).toBeGreaterThan(128);
    });

    test('do not start on bare ground, below a roof or in the shroud', () => {
        for (const options of [
            { spec: () => ROAD }, { theater: TheaterType.Snow }, { theater: TheaterType.Lunar }, { theater: TheaterType.Desert }, { isHidden: () => true },
        ]) {
            expect(start(options).light()).toBe(0);
        }
        const { light, world } = start();
        world.place(createBuilding(3), [[11, 11], [12, 11], [11, 12], [12, 12]], true);
        expect(light()).toBe(0);
        expect(start().light(-500, -500)).toBe(0);
    });

    test('need dry weather and end in the rain with steam', () => {
        const damp = [{ wetness: 1 }, { rain: 0.8 }, { snow: 0.6 }, { snowfall: 1 }];
        for (const weather of damp) {
            const { ctx, light } = start();
            Object.assign(ctx.weather, weather);
            expect(light()).toBe(0);
        }
        const { ctx, grass, light, run } = start();
        expect(grass.dryness).toBe(1);
        ctx.weather.kind = WeatherKind.Fog;
        expect(grass.dryness).toBeCloseTo(0.7);
        ctx.weather.kind = WeatherKind.Clear;
        light();
        run(8);
        for (let i = 0; i < 40 && grass.cells.count < 8; i++) {
            light(MIDDLE + (i % 5 - 2) * 400, MIDDLE + (i % 3 - 1) * 400);
            run(0.5);
        }
        const wet: boolean[] = [];
        const tell = grass.onBurntDown;
        grass.onBurntDown = (x, z, seconds, isWet) => {
            wet.push(isWet);
            tell(x, z, seconds, isWet);
        };
        Object.assign(ctx.weather, { rain: 1, wetness: 0.6 });
        run(1.2);
        expect(grass.cells.count).toBe(0);
        expect(wet.length).toBeGreaterThan(5);
        expect(wet.every(Boolean)).toBe(true);
    });

    test('spread faster in heat and not at all on frozen grass', () => {
        const burn = (weather: object) => {
            const { ctx, field, light, run } = start({ size: 40 });
            Object.assign(ctx.weather, weather);
            light();
            run(6);
            return readCells(field).length;
        };
        const mild = burn({});
        expect(burn({ heat: 1 })).toBeGreaterThan(mild * 1.3);
        expect(burn({ ice: 0.8 })).toBe(0);
    });

    test('stay small, on weak devices most of all', () => {
        let before = 0;
        for (const tier of TIERS) {
            const { field, grass, light, run, wind } = start({ tier, size: 40 });
            wind(300, 200);
            const places = [4, 10, 16, 22, 28].map((column) => light(column * TILE, 12 * TILE));
            const alight = grass.fires.filter(({ count }) => count > 0).length;
            expect(alight).toBe(Math.min(places.length, [1, 2, 4, 6, 8][tier - 1]));
            let most = 0;
            for (let i = 0; i < 40; i++) {
                run(0.5);
                most = Math.max(most, grass.cells.count);
            }
            const size = field.texels.filter((value, i) => i % 2 === 1 && value > 0).length;
            expect(most).toBeLessThanOrEqual([40, 90, 200, 340, 480][tier - 1]);
            expect(size).toBeLessThanOrEqual([120, 300, 700, 1200, 1800][tier - 1]);
            expect(size).toBeGreaterThan(before);
            before = size;
        }
    });

    test('that meet become one fire', () => {
        const { grass, light } = start();
        light();
        light(MIDDLE + 150);
        expect(grass.fires.filter(({ count }) => count > 0)).toHaveLength(1);
        light(MIDDLE + 900);
        expect(grass.fires.filter(({ count }) => count > 0)).toHaveLength(2);
    });

    test('are stamped out by soldiers and vehicles', () => {
        const { grass, light, objects, run, field } = start();
        light();
        run(3);
        const tank = createObject('Vehicle', 12, 12);
        const soldier = createObject('Infantry', 13, 12);
        objects.push(tank, soldier);
        run(0.6);
        for (const { position: { worldPosition: { x, z } } } of [tank, soldier]) {
            expect(field.burningAt(x, z)).toBe(0);
        }
        for (let i = 0; i < 30; i++) {
            grass.ignite(MIDDLE, MIDDLE, 20, 4);
        }
        expect(field.burningAt(MIDDLE, MIDDLE)).toBe(0);
        // Units at the edge of the map do no harm.
        objects.push(createObject('Vehicle', 0, 0), createObject('Vehicle', 23.9, 23.9), createObject('Vehicle', -3, 90));
        run(0.6);
    });

    test('carry on in a match whose level of quality changes', () => {
        const { light, run, grass } = start();
        light();
        run(3);
        for (const tier of [...TIERS].reverse()) {
            getVisualQuality().setDeviceTier(tier);
            run(0.5);
        }
        light();
        run(2);
        expect(grass.cells.count).toBeLessThanOrEqual(340);
    });
});

describe('what lights the grass', () => {
    const start = (options: Parameters<typeof createFireScene>[0] = {}) => {
        const scene = createFireScene(options);
        const grass: GrassFires = scene.parts.grass;
        const { signals, random } = scene.ctx;
        const pass = (seconds: number) => scene.parts.signals.update(seconds);
        /** Share of the attempts that light a fire. */
        const measure = (attempt: () => void, tries = 40) => {
            let lit = 0;
            for (let i = 0; i < tries; i++) {
                attempt();
                pass(2);
                lit += grass.cells.count ? 1 : 0;
                grass.clear();
                pass(20);
            }
            return lit / tries;
        };
        const blast = (kind: 'shell' | 'fire' | 'nuke' | 'electric' | 'toxic' | 'building', power = 1) => () =>
            signals.blast.emit({ x: MIDDLE, y: 0, z: MIDDLE, power, kind });
        return { ...scene, grass, signals, random, pass, measure, blast };
    };

    test('is above all fire, shells now and then and bullets hardly ever', () => {
        const { measure, blast, signals, parts } = start();
        expect(measure(blast('fire'))).toBeGreaterThan(0.95);
        expect(measure(blast('nuke', 6))).toBe(1);
        expect(measure(blast('shell'), 200)).toBeWithin(0.1, 0.35);
        expect(measure(blast('toxic'))).toBe(0);
        expect(measure(() => parts.signals.trace(MIDDLE, MIDDLE), 200)).toBeLessThan(0.05);
        expect(measure(() => signals.fire.emit({ x: MIDDLE, y: 0, z: MIDDLE, seconds: 5, size: 1 }))).toBeGreaterThan(0.6);
        expect(measure(() => signals.lightning.emit({ x: MIDDLE, y: 0, z: MIDDLE, strength: 1 } as any))).toBeGreaterThan(0.3);
    });

    test('burns some moments later around the crater', () => {
        const { grass, signals, pass, ctx } = start({ hasTerrain: true });
        ctx.terrain.dig(MIDDLE, MIDDLE, 105, 32);
        for (let i = 0; i < 6 && !grass.cells.count; i++) {
            signals.fire.emit({ x: MIDDLE, y: 0, z: MIDDLE, seconds: 5, size: 1 });
            expect(grass.cells.count).toBe(0);
            pass(2);
        }
        const { count, x, z } = grass.cells;
        expect(count).toBeGreaterThan(0);
        for (let i = 0; i < count; i++) {
            // Farther than without a crater: the earth around it does not burn.
            expect(Math.hypot(x[i] - MIDDLE, z[i] - MIDDLE)).toBeWithin(90, 270);
        }
    });

    test('is limited in a barrage, but not for napalm', () => {
        const { grass, signals, pass, blast } = start({ size: 40 });
        for (let i = 0; i < 200; i++) {
            signals.fire.emit({ x: (5 + (i % 30)) * TILE, y: 0, z: (5 + (i % 7) * 4) * TILE, seconds: 5, size: 1 });
        }
        pass(2);
        expect(grass.fires.filter(({ count }) => count > 0).length).toBeWithin(1, 4);
        grass.clear();
        blast('fire')();
        expect(grass.cells.count).toBeGreaterThan(0);
    });

    test('burns around the crater of a nuclear explosion', () => {
        const { blast, grass } = start();
        blast('nuke', 6)();
        const { count, x, z } = grass.cells;
        expect(count).toBeGreaterThan(8);
        for (let i = 0; i < count; i++) {
            expect(Math.hypot(x[i] - MIDDLE, z[i] - MIDDLE)).toBeGreaterThan(300);
        }
    });

    test('crackles, but does not light itself again', () => {
        const { blast, grass, listen, signals, run } = start();
        const heard = listen(signals.fire);
        blast('fire')();
        run(9);
        expect(heard.length).toBeGreaterThanOrEqual(2);
        expect(heard.length).toBeLessThanOrEqual(3);
        expect(heard[0]).toMatchObject({ seconds: 4 });
        expect(grass.fires.filter(({ count }) => count).length).toBeLessThanOrEqual(1);
        run(60);
        expect(grass.cells.count).toBe(0);
    });
});

describe('Meadows', () => {
    const GREEN = 1;
    const BROWN = 2;
    const isoPalette = { getColor: (index: number) => (index === GREEN ? new Color(60, 120, 40) : new Color(120, 90, 60)) };
    /** A tile picture with one colour per quarter turn: `isGreen` gets places from 0 to 1 along the axes of the map. */
    const createPicture = (isGreen: (x: number, z: number) => boolean) => {
        const tileData: number[] = [];
        // Rows of a diamond of 60 by 30 pixels, as the files of the game hold it.
        for (let y = 0; y < 30; y++) {
            const width = y < 15 ? 4 * (y + 1) : 4 * (29 - y);
            for (let i = 0; i < width; i++) {
                const across = (i + 0.5 - width / 2) / 30;
                const down = (y + 0.5) / 15;
                tileData.push(isGreen((down + across) / 2, (down - across) / 2) ? GREEN : BROWN);
            }
        }
        return { tileData: Uint8Array.from(tileData), height: 0, hasExtraData: false };
    };
    const createMeadows = (pictures: (ReturnType<typeof createPicture> | undefined)[]) => {
        const { map } = createMap(4);
        map.tiles.getAll().forEach((tile, i) => Object.assign(tile, { tileNum: i % pictures.length, subTile: 0 }));
        let reads = 0;
        const theater = {
            isoPalette,
            tileSets: {
                getTile: (tileNum: number) => {
                    reads++;
                    return pictures[tileNum] && { files: [{ images: [pictures[tileNum]] }] };
                },
            },
        };
        return { meadows: new Meadows({ game: { map }, theater }), getReads: () => reads };
    };

    test('finds the green parts of a tile', () => {
        const { meadows } = createMeadows([createPicture(() => true), createPicture(() => false), createPicture((x) => x < 0.5), undefined]);
        expect(meadows.hasGrass(100, 100)).toBe(true);
        expect(meadows.hasGrass(TILE + 100, 100)).toBe(false);
        expect(meadows.hasGrass(2 * TILE + 60, 200)).toBe(true);
        expect(meadows.hasGrass(2 * TILE + 200, 60)).toBe(false);
        expect(meadows.hasGrass(3 * TILE + 60, 60)).toBeUndefined();
        expect(meadows.hasGrass(-5, 9)).toBeUndefined();
        expect(meadows.hasGrass(99 * TILE, 9)).toBeUndefined();
    });
});

describe('traces of a fire', () => {
    test('are limited by the level of quality', () => {
        const scene = createFireScene();
        const { burnt, glow } = scene.parts;
        const add = (count: number) => {
            for (let i = 0; i < count; i++) {
                burnt.add(MIDDLE + (i % 40) * 30, MIDDLE, 100);
                glow.add(MIDDLE, 0, MIDDLE, 100);
            }
        };
        add(2000);
        expect([burnt.count, glow.count]).toEqual([600, 300]);
        getVisualQuality().setDeviceTier(EffectsQuality.Low);
        expect([burnt.count, glow.count]).toEqual([150, 60]);
        getVisualQuality().setDeviceTier(EffectsQuality.Ultra);
        add(2000);
        expect([burnt.count, glow.count]).toEqual([900, 420]);
        burnt.clear();
        glow.clear();
        expect([burnt.count, glow.count]).toEqual([0, 0]);
    });

    test('get darker, green again and lie below fresh snow', () => {
        const { parts: { burnt }, ctx } = createFireScene();
        const coverage = () => [burnt.shown[0], burnt.shown[1]];
        const pass = (seconds: number) => {
            for (let i = 0; i < seconds * 10; i++) {
                burnt.update(0.1);
            }
        };
        burnt.add(MIDDLE, MIDDLE, 100);
        const [black] = coverage();
        expect(black).toBeGreaterThan(4);
        pass(3);
        expect(coverage()).toEqual([16, 0]);
        pass(77);
        const [left, green] = coverage();
        expect(left).toBeLessThan(10);
        expect(green).toBe(16);
        pass(30);
        expect(coverage()).toEqual([0, 0]);
        expect(burnt.count).toBe(0);
        burnt.add(MIDDLE, MIDDLE, 100);
        pass(3);
        Object.assign(ctx.weather, { snowfall: 1, snow: 0.8 });
        pass(75);
        expect(burnt.shown[burnt.next * 2 - 2]).toBeLessThan(7);
    });

    test('do not hang over a crater that is dug into them', () => {
        const { parts: { burnt }, ctx } = createFireScene({ hasTerrain: true });
        const pass = () => {
            for (let i = 0; i < 20; i++) {
                burnt.update(0.1);
            }
        };
        burnt.add(MIDDLE, MIDDLE, 100);
        burnt.add(MIDDLE + 400, MIDDLE, 100);
        pass();
        expect([burnt.shown[0], burnt.shown[2]]).toEqual([16, 16]);
        ctx.terrain.dig(MIDDLE + 100, MIDDLE, 105, 32);
        pass();
        expect([burnt.shown[0], burnt.shown[2]]).toEqual([0, 16]);
    });

    test('glow for a while, shorter in the rain', () => {
        const { ctx } = createFireScene();
        const createGlow = () => {
            const glow = new GlowSpots({ ...ctx, quality: getQualityProfile(EffectsQuality.High), weather: ctx.weather } as typeof ctx, {} as any, 0);
            glow.add(0, 0, 0, 10);
            return glow;
        };
        const dry = createGlow();
        dry.update(9);
        expect(dry.count).toBe(1);
        dry.update(2);
        expect(dry.count).toBe(0);
        ctx.weather.rain = 1;
        const wet = createGlow();
        wet.update(2);
        expect(wet.count).toBe(0);
    });

    test('glow brighter and darker without a step', () => {
        const { ctx } = createFireScene({}), sprite = { frames: 5, variants: 4 } as any, frames: number[] = [];
        const glow = new GlowSpots({ ...ctx, quality: getQualityProfile(EffectsQuality.High), weather: ctx.weather, view: { contains: () => true } } as any, sprite, 0);
        glow.add(0, 0, 0, 20);
        for (let i = 0; i < 19 * 60; i++) {
            glow.update(1 / 60);
            glow.draw({ addCloud: (_sprite: unknown, _first: number, frame: number) => frames.push(frame) } as any, i / 60);
        }
        expect(frames.length).toBe(19 * 60);
        // They went from one picture to the next in a single frame, some two hundred of them in every second.
        expect(Math.max(...frames.slice(1).map((frame, i) => Math.abs(frame - frames[i])))).toBeLessThan(0.04);
        expect(Math.max(...frames.slice(0, 600)) - Math.min(...frames.slice(0, 600))).toBeGreaterThan(1);
    });
});
