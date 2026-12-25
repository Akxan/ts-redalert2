import { describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import { Veil } from '@/engine/view3d/pipeline/Veil';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { Terrain, type TerrainSurface } from '@/engine/vfx/core/Terrain';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { ViewWindow } from '@/engine/vfx/core/ViewWindow';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { describeAir } from '@/engine/vfx/weather/climate';
import { FogField } from '@/engine/vfx/weather/FogField';
import { GroundWeather } from '@/engine/vfx/weather/GroundWeather';
import { DriftLayer } from '@/engine/vfx/weather/layers/DriftLayer';
import { toPlace } from '@/engine/vfx/weather/places';
import { BARE, PUDDLE_CELL_HEIGHT, PUDDLE_CELL_WIDTH, PUDDLE_CELLS, PuddleMap, UNTOUCHED } from '@/engine/vfx/weather/PuddleMap';
import { HEIGHT_RANGE, Landing, TileMap } from '@/engine/vfx/weather/TileMap';
import { WindModel } from '@/engine/vfx/weather/WindModel';
import { Coords } from '@/game/Coords';
import { createBuilding, createMap, createScene, createSurface } from './fixture';

const air = (kind: WeatherKind, strength = 0.5) => describeAir(kind, strength, TheaterType.Temperate);
/** Seconds until `isDone`, at most half an hour. */
function measure(step: (seconds: number) => void, isDone: () => boolean): number {
    let time = 0;
    while (!isDone() && time < 1800) {
        step(0.1);
        time += 0.1;
    }
    return time;
}

describe('GroundWeather', () => {
    test('the ground gets wet within half a minute to a good minute of rain', () => {
        for (const strength of [0.1, 0.5, 1]) {
            const ground = new GroundWeather(TheaterType.Temperate);
            const rain = air(WeatherKind.Rain, strength);
            const limit = Math.min(1, 0.55 + rain.rain);
            const seconds = measure((dt) => ground.update(dt, rain, 0), () => ground.wetness >= limit - 1e-6);
            expect(seconds / limit).toBeGreaterThan(30);
            expect(seconds / limit).toBeLessThan(76);
        }
    });

    test('it stays wet for minutes after the rain, less long in the sun and in the wind', () => {
        const dry = (kind: WeatherKind, wind: number, strength = 1) => {
            const ground = new GroundWeather(TheaterType.Temperate);
            ground.wetness = 1;
            return measure((dt) => ground.update(dt, air(kind, strength), wind), () => ground.wetness === 0);
        };
        const cloudy = dry(WeatherKind.Fog, 0);
        const sunny = dry(WeatherKind.Clear, 0, 0);
        const windy = dry(WeatherKind.Clear, 600, 0);
        expect(cloudy).toBeLessThan(500);
        expect(windy).toBeGreaterThan(200);
        expect(sunny).toBeLessThan(cloudy);
        expect(windy).toBeLessThan(sunny);
    });

    test('snow settles in some minutes and leaves water when it melts', () => {
        for (const strength of [0, 1]) {
            const ground = new GroundWeather(TheaterType.Temperate);
            const seconds = measure((dt) => ground.update(dt, air(WeatherKind.Snow, strength), 0), () => ground.snow === 1);
            expect(seconds).toBeGreaterThan(149);
            expect(seconds).toBeLessThan(301);
            expect(ground.wetness).toBe(0);
            measure((dt) => ground.update(dt, air(WeatherKind.Cloudy), 0), () => ground.snow < 0.4);
            expect(ground.wetness).toBeGreaterThan(0.2);
            expect(measure((dt) => ground.update(dt, air(WeatherKind.Cloudy), 0), () => ground.snow === 0)).toBeLessThan(200);
        }
    });

    test('snow melts faster in rain and slower in the winter', () => {
        const melt = (theater: TheaterType, kind: WeatherKind) => {
            const ground = new GroundWeather(theater);
            ground.snow = 1;
            return measure((dt) => ground.update(dt, air(kind), 0), () => ground.snow === 0);
        };
        const usual = melt(TheaterType.Temperate, WeatherKind.Fog);
        expect(melt(TheaterType.Temperate, WeatherKind.Rain)).toBeLessThan(usual * 0.6);
        expect(melt(TheaterType.Snow, WeatherKind.Fog)).toBeGreaterThan(usual * 1.5);
    });

    test('never jumps, stays between 0 and 1 and stands still in a pause', () => {
        const ground = new GroundWeather(TheaterType.Temperate);
        const random = new VfxRandom(3);
        let last = { wetness: 0, snow: 0 };
        for (let i = 0; i < 5000; i++) {
            const now = air(random.int(0, 6), random.next());
            ground.update(0.05, now, random.range(0, 900));
            for (const key of ['wetness', 'snow'] as const) {
                expect(ground[key]).toBeWithin(0, 1.0001);
                expect(Math.abs(ground[key] - last[key])).toBeLessThan(0.01);
            }
            last = { wetness: ground.wetness, snow: ground.snow };
        }
        ground.update(0, air(WeatherKind.Storm), 900);
        expect({ wetness: ground.wetness, snow: ground.snow }).toEqual(last);
    });
});

describe('WindModel', () => {
    test('follows the weather, blows in gusts and keeps its main direction', () => {
        const wind = new WindModel(new VfxRandom(5), 60);
        const direction = Math.atan2(wind.z, wind.x);
        const speeds: number[] = [];
        let largestTurn = 0;
        let largestStep = 0;
        let last = wind.strength;
        for (let i = 0; i < 20 * 600; i++) {
            wind.update(0.05, 500, 0.8);
            const turn = Math.atan2(wind.z, wind.x) - direction;
            largestTurn = Math.max(largestTurn, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))));
            largestStep = Math.max(largestStep, Math.abs(wind.strength - last));
            last = wind.strength;
            speeds.push(wind.strength);
        }
        const later = speeds.slice(400);
        expect(Math.max(...later)).toBeGreaterThan(650);
        expect(Math.max(...later)).toBeLessThan(900);
        expect(Math.min(...later)).toBeGreaterThan(400);
        expect(Math.min(...later)).toBeLessThan(440);
        expect(largestTurn).toBeWithin(0.1, 0.51);
        expect(largestStep).toBeLessThan(130);
        expect(speeds[2]).toBeLessThan(100);
    });

    test('no gust of a gale is weak, in a breeze some are', () => {
        const readPeaks = (gusts: number) => {
            const wind = new WindModel(new VfxRandom(2), 500);
            const peaks: number[] = [];
            let peak = 0;
            for (let i = 0; i < 20 * 400; i++) {
                wind.update(0.05, 500, gusts);
                peak = Math.max(peak, wind.gust);
                if (peak && !wind.gust) {
                    peaks.push(peak);
                    peak = 0;
                }
            }
            return peaks;
        };
        const [breeze, gale] = [0, 1].map(readPeaks);
        expect(gale.length).toBeGreaterThan(breeze.length);
        expect(Math.min(...gale)).toBeGreaterThan(0.75);
        expect(Math.min(...breeze)).toBeLessThan(0.6);
    });

    test('every match has its own wind and a pause does not change it', () => {
        const winds = Array.from({ length: 60 }, (_, seed) => new WindModel(new VfxRandom(seed), 100));
        const across = winds.map(({ x, z }) => (x - z) / Math.SQRT2);
        expect(across.filter((speed) => speed > 0).length).toBeWithin(15, 46);
        expect(new Set(across.map(Math.round)).size).toBeGreaterThan(30);
        // Never straight towards the viewer or away from him.
        expect(Math.min(...across.map(Math.abs))).toBeGreaterThan(40);
        const wind = new WindModel(new VfxRandom(1), 100);
        wind.update(1, 300, 0.5);
        const before = JSON.stringify(wind);
        wind.update(0, 900, 1);
        expect(JSON.stringify(wind)).toBe(before);
    });

    test('there is none without air', () => {
        const wind = new WindModel(new VfxRandom(1), 0);
        for (let i = 0; i < 100; i++) {
            wind.update(0.1, 0, 0);
        }
        expect(wind.strength).toBe(0);
    });
});

describe('FogField', () => {
    const run = (field: FogField, seconds: number, each?: () => void, driftX = 0) => {
        for (let time = 0; time < seconds; time += 0.02) {
            if (field.update(0.02, 0.13, driftX * 0.02, 0)) {
                each?.();
            }
        }
    };

    test('an explosion opens the fog at once, it closes slowly from the edge', () => {
        const field = new FogField();
        field.blow(2560, 2560, 768);
        run(field, 0.5);
        expect(field.levelAt(2560, 2560)).toBeGreaterThan(0.9);
        expect(field.levelAt(2560 + 1100, 2560)).toBe(0);
        run(field, 4);
        expect(field.levelAt(2560, 2560)).toBeGreaterThan(0.3);
        expect(field.levelAt(2560 + 600, 2560)).toBe(0);
        run(field, 5);
        expect(field.levelAt(2560, 2560)).toBe(0);
    });

    test('something that moves leaves a trail that closes behind it', () => {
        const field = new FogField();
        let x = 1000;
        run(field, 4, () => field.stir(x += 60, 1000, 430, 0.45));
        expect(field.levelAt(x, 1000)).toBeGreaterThan(0.25);
        expect(field.levelAt(x - 700, 1000)).toBeWithin(0.05, field.levelAt(x, 1000));
        expect(field.levelAt(1000, 1000)).toBeLessThan(0.1);
    });

    test('a hole drifts along with the fog', () => {
        const field = new FogField();
        field.blow(2560, 2560, 768);
        run(field, 0.5);
        run(field, 3, undefined, 256);
        expect(field.levelAt(2560 + 768, 2560)).toBeGreaterThan(field.levelAt(2560, 2560));
        expect(field.levelAt(2560 + 768, 2560)).toBeGreaterThan(0.4);
    });

    test('the number of explosions it remembers is bounded, negative places are fine', () => {
        const field = new FogField();
        for (let i = 0; i < 500; i++) {
            field.blow(-i * 300, -i * 100, 900);
        }
        run(field, 1);
        expect((field as any).blasts).toHaveLength(0);
        expect(field.levelAt(-499 * 300, -499 * 100)).toBeGreaterThan(0.5);
    });

    test('stands still in a pause', () => {
        const field = new FogField();
        field.blow(2560, 2560, 768);
        run(field, 0.5);
        const before = field.levelAt(2560, 2560);
        for (let i = 0; i < 1000; i++) {
            expect(field.update(0, 0.13, 0, 0)).toBe(false);
        }
        expect(field.levelAt(2560, 2560)).toBe(before);
    });
});

describe('TileMap', () => {
    const SIZE = 32;
    const LEVEL = Coords.tileHeightToWorld(1);
    const LEVEL_PIXELS = 15;
    function createTiles(ground: GroundModel, terrain = new Terrain()): TileMap {
        const scene = createScene();
        scene.camera.position.set((SIZE / 2) * 256, 0, (SIZE / 2) * 256);
        const view = new ViewWindow(scene);
        view.update();
        return new TileMap(ground, terrain, view);
    }
    function read(tiles: TileMap, rx: number, ry: number): number[] {
        const start = (rx + ry * SIZE) * 4;
        return [...(tiles.texture.image.data as Uint8Array).slice(start, start + 4)];
    }
    /** Height of the surface that fog lies on, in pixels, read like the graphics card does it. */
    function blanketAt(map: TileMap, tileX: number, tileY: number): number {
        const data = map.texture.image.data as Uint8Array;
        const at = (rx: number, ry: number) =>
            data[(Math.min(SIZE - 1, Math.max(0, rx)) + Math.min(SIZE - 1, Math.max(0, ry)) * SIZE) * 4 + 3] / 255 * HEIGHT_RANGE;
        const [x, y] = [Math.floor(tileX - 0.5), Math.floor(tileY - 0.5)];
        const [fx, fy] = [tileX - 0.5 - x, tileY - 0.5 - y];
        return (at(x, y) * (1 - fx) + at(x + 1, y) * fx) * (1 - fy) + (at(x, y + 1) * (1 - fx) + at(x + 1, y + 1) * fx) * fy;
    }

    test('fog never sinks into the ground, not even at the edge of a cliff or on a single high tile', () => {
        const random = new VfxRandom(8);
        const { map } = createMap(SIZE, (rx, ry) => {
            if (ry > 22) {
                // Uphill over four ramps.
                return { z: Math.min(4, Math.max(0, rx - 12)), rampType: rx >= 12 && rx < 16 ? 1 : 0 };
            }
            return { z: rx > 8 && rx < 14 && ry > 8 && ry < 12 ? 4 : rx === 20 && ry === 14 ? 6 : random.chance(0.03) ? random.int(1, 4) : 0 };
        });
        const ground = new GroundModel(map, TheaterType.Temperate);
        const tiles = createTiles(ground);
        for (let ry = 0; ry < SIZE; ry++) {
            for (let rx = 0; rx < SIZE; rx++) {
                for (const [fx, fy] of [[0.001, 0.001], [0.999, 0.001], [0.001, 0.999], [0.999, 0.999], [0.5, 0.5]]) {
                    const height = ground.groundY((rx + fx) * 256, (ry + fy) * 256) / LEVEL * LEVEL_PIXELS;
                    // A pixel is lost to the steps of the texture.
                    expect(blanketAt(tiles, rx + fx, ry + fy)).toBeGreaterThan(height - 1.1);
                }
            }
        }
        tiles.dispose();
    });

    test('drops land on roofs and in the sea, and find a new building soon', () => {
        const world = createMap(SIZE, (rx) => ({ terrainType: rx < 4 ? TerrainType.Water : TerrainType.Clear }));
        const tiles = createTiles(new GroundModel(world.map, TheaterType.Temperate));
        expect(read(tiles, 2, 9).slice(0, 2)).toEqual([0, Landing.Water]);
        expect(read(tiles, 9, 9).slice(0, 2)).toEqual([0, Landing.Soft]);
        const { version } = tiles.texture;
        const wait = () => {
            for (let i = 0; i < 40; i++) {
                tiles.update(1 / 60, false);
            }
        };
        const ore = { ...createBuilding(0), isBuilding: () => false, isOverlay: () => true };
        world.place(ore, [[5, 5]], true);
        wait();
        expect(tiles.texture.version).toBe(version);
        world.place(createBuilding(4), [[9, 9]], true);
        wait();
        expect(tiles.texture.version).toBe(version + 1);
        expect(read(tiles, 9, 9)[0] / 255 * HEIGHT_RANGE).toBeCloseTo(4 * LEVEL_PIXELS, 0);
        expect(read(tiles, 9, 9)[1]).toBe(Landing.Hard);
        tiles.dispose();
    });

    test('fog gathers over water, in valleys and in craters', () => {
        const world = createMap(SIZE, (rx, ry) => ({ terrainType: rx < 4 ? TerrainType.Water : TerrainType.Clear, z: ry > 24 ? 0 : 3 }));
        const terrain = new Terrain();
        let hasCrater = true;
        terrain.install(createSurface({ reliefAt: (x, z) => (hasCrater && x > 4096 && x < 4608 && z > 4096 && z < 4608 ? -70 : 12) }));
        const tiles = createTiles(new GroundModel(world.map, TheaterType.Temperate), terrain);
        const fogAt = (rx: number, ry: number) => read(tiles, rx, ry)[2];
        const usual = fogAt(16, 16);
        expect(fogAt(2, 10)).toBeGreaterThan(usual + 40);
        expect(fogAt(20, 26)).toBeGreaterThan(usual + 40);
        const wait = (isFoggy: boolean) => {
            for (let i = 0; i < 120; i++) {
                tiles.update(1 / 60, isFoggy);
            }
        };
        wait(false);
        expect(fogAt(16, 16)).toBe(usual);
        wait(true);
        expect(fogAt(16, 16)).toBeGreaterThan(usual + 40);
        expect(fogAt(17, 17)).toBeGreaterThan(usual + 40);
        expect(fogAt(16, 18)).toBeWithin(usual - 10, usual + 10);
        hasCrater = false;
        wait(true);
        expect(fogAt(16, 16)).toBe(usual);
        tiles.dispose();
    });
});

describe('PuddleMap', () => {
    const isInside = (x: number, z: number, from: number, to: number) => x > from && x < to && z > from && z < to;
    const isHole = (x: number, z: number) => isInside(x, z, 5300, 5700);
    const isWet = (x: number, z: number) => isInside(x, z, 5000, 6000);
    /** From above one looks past the rim of the hole at the water 10 below it, or at its wall. */
    const isRimOfHole = (x: number, z: number) => isInside(x, z, 5260, 5740) && !isInside(x, z, 5340, 5660);
    function createPuddles(changes: Partial<TerrainSurface> = { waterAt: (x, z) => (isWet(x, z) ? 20 : 1), reliefAt: (x, z) => (isHole(x, z) ? -30 : 0) }) {
        const scene = createScene();
        const view = new ViewWindow(scene);
        const terrain = new Terrain();
        terrain.install(createSurface(changes));
        const look = (x: number, z: number) => {
            scene.camera.position.set(x, 0, z);
            view.update();
        };
        look(5500, 5500);
        return { view, look, puddles: new PuddleMap(terrain, view, 60) };
    }
    /** Depth of the water and state of the ground at a cell. */
    function readCell(puddles: PuddleMap, column: number, row: number): number[] {
        const index = (column & (PUDDLE_CELLS - 1)) + (row & (PUDDLE_CELLS - 1)) * PUDDLE_CELLS;
        return [...(puddles.texture.image.data as Uint8Array).subarray(index * 2, index * 2 + 2)];
    }
    /** Compares all cells in the view with the ground. */
    function check(puddles: PuddleMap, view: ViewWindow) {
        let wet = 0;
        let holes = 0;
        let wrong = 0;
        for (let y = view.centerY - view.halfHeight + 4; y < view.centerY + view.halfHeight; y += PUDDLE_CELL_HEIGHT) {
            for (let x = view.centerX - view.halfWidth + 8; x < view.centerX + view.halfWidth; x += PUDDLE_CELL_WIDTH) {
                const [column, row] = [Math.floor(x / PUDDLE_CELL_WIDTH), Math.floor(y / PUDDLE_CELL_HEIGHT)];
                const place = toPlace((column + 0.5) * PUDDLE_CELL_WIDTH, (row + 0.5) * PUDDLE_CELL_HEIGHT);
                const [depth, state] = readCell(puddles, column, row), isLow = state < BARE;
                wet += Number(depth > 0);
                holes += Number(isLow);
                wrong += Number(!isRimOfHole(place.x, place.z) && (depth > 0 !== isWet(place.x, place.z) || isLow !== isHole(place.x, place.z)));
            }
        }
        return { wet, holes, wrong };
    }

    test('finds standing water in the view and how low it is, a film of water does not count', () => {
        const { puddles, view } = createPuddles();
        for (let i = 0; i < 200; i++) {
            puddles.update(0.03, 450);
        }
        const { wet, holes, wrong } = check(puddles, view);
        expect(wet).toBeGreaterThan(50);
        expect(holes).toBeGreaterThan(20);
        expect(wrong).toBe(0);
        puddles.dispose();
    });

    test('forgets places that share a texel with the ones in the view', () => {
        const { puddles, view, look } = createPuddles();
        const wetCells = () => (puddles.texture.image.data as Uint8Array).filter((value, i) => i % 2 === 0 && value > 0).length;
        for (let i = 0; i < 200; i++) {
            puddles.update(0.03, 450);
        }
        // Exactly one round along x: every cell falls on its old texel.
        const units = (PUDDLE_CELLS * PUDDLE_CELL_WIDTH * 256) / 60;
        look(5500 + units, 5500 - units);
        puddles.update(0.03, 0);
        expect(wetCells()).toBe(0);
        look(5500, 5500);
        for (let i = 0; i < 200; i++) {
            puddles.update(0.03, 450);
        }
        for (let i = 0; i < 60; i++) {
            look(5500 + i * 9, 5500 - i * 23);
            puddles.update(0.03, 450);
        }
        for (let i = 0; i < 200; i++) {
            puddles.update(0.03, 450);
        }
        const { wet, wrong } = check(puddles, view);
        expect(wet).toBeGreaterThan(20);
        expect(wrong).toBe(0);
        expect(puddles.corner.x).toBe(Math.floor((view.centerX - view.halfWidth) / PUDDLE_CELL_WIDTH));
        puddles.dispose();
    });

    /** A pit with straight walls, 80 deep, and the water ends 50 below the ground. `at` reads on the line from its far corner to the near one. */
    test('knows whether one could see ripples on some of the ground, also after the view has moved on', () => {
        const dry = createPuddles({ waterAt: () => 0.9, reliefAt: () => 0, soilAt: () => 0 }).puddles, wet = lookIntoPit(5000, 5600).puddles;
        dry.update(0.03, 450);
        expect(dry.isWet).toBe(false);
        expect(wet.isWet).toBe(true);
        (wet as any).moveTo(PUDDLE_CELLS * 4, 0);
        expect(wet.isWet).toBe(false);
        dry.dispose();
        wet.dispose();
    });

    function lookIntoPit(from: number, to: number) {
        const isPit = (x: number, z: number) => isInside(x, z, from, to), isBank = (x: number, z: number) => !isPit(x, z) && isInside(x, z, from - 100, to + 100);
        const { puddles } = createPuddles({
            waterAt: (x, z) => (isPit(x, z) ? 30 : 0), reliefAt: (x, z) => (isPit(x, z) ? -80 : isBank(x, z) ? 12 : 0), soilAt: (x, z) => (isPit(x, z) || isBank(x, z) ? 1 : 0),
        });
        for (let i = 0; i < 200; i++) {
            puddles.update(0.03, 450);
        }
        return { puddles, at: (place: number) => readCell(puddles, 0, Math.floor((place * Coords.ISO_TILE_SIZE) / Coords.LEPTONS_PER_TILE / PUDDLE_CELL_HEIGHT)) };
    }

    test('sees the pool of a crater further down on the screen, below its far wall', () => {
        const [from, to] = [5000, 5600], { puddles, at } = lookIntoPit(from, to);
        expect(at(from - 300)).toEqual([0, UNTOUCHED]);
        expect(at(from - 50)).toEqual([0, BARE]);
        // The wall is seen until the line of sight reaches the water, 50 times 1.22 further.
        expect(at(from + 30)).toEqual([0, BARE - 80]);
        expect(at(from + 90)).toEqual([255, BARE - 80]);
        expect(at(to - 20)).toEqual([255, BARE - 80]);
        expect(at(to + 50)).toEqual([0, BARE]);
        puddles.dispose();
    });

    test('tells the 3D view at every place how low its pool is there', () => {
        viewFrame.isSolid = true;
        const [from, to] = [5000, 5600], { puddles, at } = lookIntoPit(from, to);
        viewFrame.isSolid = false;
        expect(at(from - 50)).toEqual([0, BARE]);
        expect(at(from + 30)).toEqual([255, BARE - 50]);
        expect(at(to - 20)).toEqual([255, BARE - 50]);
        puddles.dispose();
    });
});

describe('DriftLayer', () => {
    test('streaks fade away before they follow a wind that has turned', () => {
        const view = new ViewWindow(createScene());
        view.update();
        const tone = [1, 1, 1] as const;
        const layer = new DriftLayer(view, 0, { rise: 5, tones: [tone, tone, tone], cover: [0.1, 0.2] }, {}, 1, new Veil(1));
        const { uAmount, uAxis } = (layer as any).uniforms;
        const run = (seconds: number, windX: number, windY: number, each = () => { }) => {
            for (let time = 0; time < seconds; time += 0.05) {
                layer.update(0.05, 0.8, windX, windY);
                each();
            }
        };
        run(3, 200, 0);
        expect(uAmount.value).toBeCloseTo(0.8, 5);
        expect(uAxis.value.x).toBeCloseTo(1, 5);
        run(3, 200, 40);
        expect(uAxis.value.x).toBeCloseTo(1, 5);
        let faintest = 1;
        let direction = uAxis.value.x;
        run(4, 100, 170, () => {
            faintest = Math.min(faintest, uAmount.value);
            if (uAxis.value.x !== direction) {
                direction = uAxis.value.x;
                expect(uAmount.value).toBeLessThan(0.06);
            }
        });
        expect(faintest).toBeLessThan(0.06);
        expect(uAxis.value.x).toBeCloseTo(100 / Math.hypot(100, 170), 5);
        expect(uAmount.value).toBeCloseTo(0.8, 5);
        layer.dispose();
    });
});
