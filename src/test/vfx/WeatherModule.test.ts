import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import type * as THREE from 'three';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { createBattlefieldVfx } from '@/engine/vfx/createBattlefieldVfx';
import type { VfxWorld } from '@/engine/vfx/core/VfxContext';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import type { WeatherStage } from '@/engine/vfx/weather/WeatherStage';
import { DustDevils } from '@/engine/vfx/weather/DustDevils';
import { BoltLayer } from '@/engine/vfx/weather/layers/BoltLayer';
import { Lightning } from '@/engine/vfx/weather/Lightning';
import type { MatchWeather } from '@/engine/vfx/weather/WeatherDirector';
import { WeatherModule } from '@/engine/vfx/weather/WeatherModule';
import { currentWeather, WeatherKind } from '@/engine/vfx/WeatherInfo';
import { GameEventBus } from '@/game/GameEventBus';
import { WeatherPlan } from '@/game/weather/WeatherPlan';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createBuilding, createLighting, createMap, createScene, createSurface, createWeather } from './fixture';

const SIZE = 64;
const TILE = 256;
const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    const messages = errors.mock.calls.map((call) => call.join(' '));
    errors.mockClear();
    getVisualQuality().setDeviceTier(EffectsQuality.High);
    expect(messages).toEqual([]);
});

function createUnit(rx: number, ry: number, isSpawned = true) {
    return { isSpawned, position: { worldPosition: { x: rx * TILE, y: 0, z: ry * TILE } } };
}
function setUp({ mode = WeatherMode.Random, theater = TheaterType.Temperate, weather = undefined as MatchWeather | undefined } = {}) {
    const world = createMap(SIZE, (rx, ry) => ({ terrainType: rx < 10 ? TerrainType.Water : TerrainType.Clear, z: ry < 8 ? 3 : 0 }));
    const lighting = createLighting();
    const speed = { value: 2 };
    const settings = { weather: new BoxedVar(mode), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) };
    const scene = createScene();
    scene.camera.position.set((SIZE / 2) * TILE, 0, (SIZE / 2) * TILE);
    const system = new VfxSystem({ map: world.map, theater, lighting: lighting.source, scene, speed, settings, weather });
    system.ctx.view.update();
    let now = 1000;
    const run = (seconds: number, fps = 30) => {
        for (let i = 0; i < seconds * fps; i++) {
            system.update(now += 1000 / fps);
        }
    };
    const scan = { vehicles: [] as any[], infantry: [] as any[], aircraft: [] as any[], buildings: [] as any[] };
    const view = {
        scan, isRevealed: () => true, guard: (handler: any) => handler, onDispose: () => { }, lighting: undefined,
    } as unknown as VfxWorld & { isRevealed: (x: number, z: number) => boolean };
    return { ...world, lighting, speed, settings, system, ctx: system.ctx, run, scan, view };
}
function addWeather(place: ReturnType<typeof setUp>) {
    const module = new WeatherModule();
    place.system.add(module);
    module.connect(place.view);
    return module;
}

describe('WeatherModule', () => {
    test('tells other effects and the display about the weather', () => {
        const place = setUp({ mode: WeatherMode.Storm });
        const { ctx, run } = place;
        addWeather(place);
        expect(currentWeather.value?.kind).toBe(WeatherKind.Storm);
        run(40);
        expect(ctx.weather).toMatchObject({ kind: WeatherKind.Storm, snowfall: 0, snow: 0 });
        expect(ctx.weather.rain).toBeWithin(0.7, 1.001);
        expect(ctx.weather.wetness).toBeGreaterThan(0.95);
        expect(ctx.weather.intensity).toBeWithin(0.5, 1.001);
        expect(Math.hypot(ctx.wind.x, ctx.wind.z)).toBeGreaterThan(200);
        expect(currentWeather.value!.intensity).toBeCloseTo(ctx.weather.intensity, 1);
        expect(Math.abs(currentWeather.value!.wind)).toBeWithin(0.2, 1.001);
        expect(Math.sign(currentWeather.value!.wind)).toBe(Math.sign(ctx.wind.x - ctx.wind.z));
        place.system.dispose();
    });

    test('the display is not told about every little breeze', () => {
        const place = setUp({ mode: WeatherMode.Rain });
        addWeather(place);
        let changes = 0;
        const count = () => changes++;
        currentWeather.onChange.subscribe(count);
        place.run(60);
        currentWeather.onChange.unsubscribe(count);
        expect(changes).toBeWithin(1, 200);
        place.system.dispose();
    });

    test('nothing changes while the match is paused', () => {
        const place = setUp();
        const { ctx, run, speed } = place;
        const module = addWeather(place);
        run(3);
        module.set(WeatherKind.Storm, 1, 10);
        run(2);
        speed.value = Number.EPSILON;
        run(0.1);
        const before = JSON.stringify([ctx.weather, ctx.wind, currentWeather.value]);
        run(400, 10);
        expect(JSON.stringify([ctx.weather, ctx.wind, currentWeather.value])).toBe(before);
        speed.value = 2;
        run(2);
        expect(JSON.stringify([ctx.weather, ctx.wind, currentWeather.value])).not.toBe(before);
        place.system.dispose();
    });

    test('can be switched off and on during a match', () => {
        const place = setUp({ mode: WeatherMode.Storm });
        const { ctx, run, settings } = place;
        addWeather(place);
        run(2);
        settings.weather.value = WeatherMode.Off;
        run(6);
        expect(currentWeather.value).toBeUndefined();
        expect(ctx.weather).toMatchObject({ kind: WeatherKind.Clear, intensity: 0, rain: 0, snowfall: 0 });
        settings.weather.value = WeatherMode.Fog;
        run(6);
        expect(currentWeather.value?.kind).toBe(WeatherKind.Fog);
        place.system.dispose();
    });

    test('in the weather of a match the setting only takes away what falls', () => {
        const plan = new WeatherPlan(5, TheaterType.Temperate, WeatherMode.Storm);
        const match = { plan, tick: 0 };
        const place = setUp({ weather: match });
        const { ctx, settings, run } = place;
        const module = addWeather(place) as any;
        const pass = (seconds: number) => {
            for (let i = 0; i < seconds * 30; i++) {
                plan.advance(++match.tick);
                run(1 / 30);
            }
        };
        const countDrops = () => module.view.rain.count;
        pass(60);
        expect(countDrops()).toBeGreaterThan(0);
        settings.weather.value = WeatherMode.Off;
        pass(1);
        expect(ctx.weather.falling).toBeCloseTo(0.5, 1);
        pass(1.5);
        expect(ctx.weather.falling).toBe(0);
        expect(countDrops()).toBe(0);
        expect(ctx.weather.kind).toBe(WeatherKind.Storm);
        expect(currentWeather.value?.kind).toBe(WeatherKind.Storm);
        expect(ctx.weather.rain).toBeGreaterThan(0.7);
        expect(ctx.weather.wetness).toBeCloseTo(plan.ground.wetness, 2);
        expect(ctx.weather.soil!.mud).toBeCloseTo(plan.soil.mud, 2);
        expect(plan.wetness).toBeGreaterThan(80);
        settings.weather.value = WeatherMode.Rain;
        pass(3);
        expect(countDrops()).toBeGreaterThan(0);
        expect(ctx.weather.kind).toBe(WeatherKind.Storm);
        place.system.dispose();
    });

    test('leaves nothing behind', () => {
        const place = setUp({ mode: WeatherMode.Storm });
        const { ctx, run, settings, system } = place;
        addWeather(place);
        run(5);
        system.dispose();
        expect(currentWeather.value).toBeUndefined();
        expect(ctx.wind).toEqual({ x: 0, z: 0 });
        expect(ctx.weather).toMatchObject({ kind: WeatherKind.Clear, intensity: 0, rain: 0, snowfall: 0, wetness: 0, snow: 0 });
        expect(Object.values(ctx.weather).filter((value) => value)).toEqual([]);
        settings.weather.value = WeatherMode.Snow;
        expect(currentWeather.value).toBeUndefined();
    });

    test('all kinds work in all theaters and on all devices', () => {
        const { Lunar, Desert, Snow, Temperate } = TheaterType;
        for (const theater of [Temperate, Snow, Desert, Lunar]) {
            const place = setUp({ theater });
            const module = addWeather(place);
            place.scan.vehicles.push(createUnit(30, 32), createUnit(31, 33, false));
            place.scan.infantry.push(createUnit(32, 32));
            place.scan.aircraft.push(createUnit(34, 32));
            for (const tier of [EffectsQuality.Minimal, EffectsQuality.Low, EffectsQuality.Medium, EffectsQuality.High] as const) {
                getVisualQuality().setDeviceTier(tier);
                for (let kind = WeatherKind.Clear; kind <= WeatherKind.Aurora; kind++) {
                    module.set(kind, 1);
                    module.blow({ x: 32 * TILE, z: 32 * TILE, power: 12 });
                    module.strike(32 * TILE, 32 * TILE);
                    module.whirl(32 * TILE, 30 * TILE);
                    place.run(1);
                    expect(place.ctx.weather.kind).toBe(kind);
                }
            }
            const { weather } = place.ctx;
            expect(Object.values(weather).filter((value) => typeof value === 'number' && !Number.isFinite(value))).toEqual([]);
            expect(weather.gustAt!(32 * TILE, 32 * TILE)).toBeWithin(0, 1.001);
            place.system.dispose();
        }
    });

    test('stays within the limits of the device, whatever the sky does', () => {
        const place = setUp();
        const module = addWeather(place);
        const { Minimal, Low, High, Ultra } = EffectsQuality;
        for (const [tier, maxQuads, maxLayers] of [[Minimal, 3800, 9], [Low, 10500, 15], [High, 33000, 17], [Ultra, 44000, 18]] as const) {
            getVisualQuality().setDeviceTier(tier);
            let quads = 0;
            let layers = 0;
            for (let kind = WeatherKind.Clear; kind <= WeatherKind.Aurora; kind++) {
                module.set(kind, 1, 0.01);
                for (let i = 0; i < 12; i++) {
                    place.run(1);
                    const counts: number[] = [];
                    place.ctx.root.traverse((mesh) => {
                        const count = mesh.visible ? (mesh as THREE.Mesh<THREE.InstancedBufferGeometry>).geometry?.instanceCount : 0;
                        if (count > 0 && Number.isFinite(count)) {
                            counts.push(count);
                        }
                    });
                    quads = Math.max(quads, counts.reduce((sum, count) => sum + count, 0));
                    layers = Math.max(layers, counts.length);
                }
            }
            expect(quads).toBeWithin(1, maxQuads);
            expect(layers).toBeWithin(1, maxLayers);
        }
        place.system.dispose();
    });

    test('nothing gives away a tank that poses as a tree', () => {
        const place = setUp({ mode: WeatherMode.Fog });
        const module = addWeather(place);
        const posing = { ...createUnit(26, 32), disguiseTrait: { hasTerrainDisguise: () => true } };
        const moving = { ...createUnit(38, 32), disguiseTrait: { hasTerrainDisguise: () => false } };
        place.scan.vehicles.push(posing, moving);
        place.run(1);
        const { field } = (module as any).view;
        expect(field.levelAt(38 * TILE, 32 * TILE)).toBeGreaterThan(0.3);
        expect(field.levelAt(26 * TILE, 32 * TILE)).toBe(0);
        const drops: number[] = [];
        spyOn((module as any).splashes, 'splash').mockImplementation(((x: number) => drops.push(x)) as any);
        module.set(WeatherKind.Storm, 1);
        place.run(5);
        expect(drops.length).toBeGreaterThan(5);
        expect(drops.every((x) => Math.abs(x - 38 * TILE) < 100)).toBe(true);
        place.system.dispose();
    });

    test('wind lifts dry snow, but not in the rain and not while it thaws', () => {
        const place = setUp({ theater: TheaterType.Snow });
        const module = addWeather(place);
        const { powder } = (module as any).view;
        module.set(WeatherKind.Snow, 1);
        place.run(30);
        expect(powder.count).toBeGreaterThan(0);
        module.set(WeatherKind.Storm, 1);
        place.run(1);
        expect(powder.count).toBe(0);
        place.system.dispose();
    });

    /** A match in which something changes the light of the whole map. */
    function setUpLight() {
        const place = setUp({ mode: WeatherMode.Storm });
        const usual = { ambient: 1, ground: 0, level: 0, red: 1, green: 1, blue: 1 };
        let now = usual;
        const listeners = new Set<() => void>();
        const cleanups: (() => void)[] = [];
        Object.assign(place.view, {
            onDispose: (cleanup: () => void) => cleanups.push(cleanup),
            lighting: {
                getAmbient: () => now, getBaseAmbient: () => ({ ...usual }),
                onChange: { subscribe: (listener: () => void) => listeners.add(listener), unsubscribe: (listener: () => void) => listeners.delete(listener) },
            },
        });
        const module = addWeather(place);
        const change = (light: Partial<typeof usual>) => {
            now = { ...usual, ...light };
            listeners.forEach((listener) => listener());
        };
        return { ...place, module, change, listeners, cleanups };
    }

    test('gives way while a superweapon lights the map', () => {
        const { ctx, run, change, listeners, cleanups, system } = setUpLight();
        let flashes = 0;
        ctx.signals.lightning.on(() => flashes++);
        run(120);
        expect(flashes).toBeGreaterThan(5);
        change({ ambient: 0.4 });
        flashes = 0;
        run(120);
        expect(flashes).toBe(0);
        change({});
        run(120);
        expect(flashes).toBeGreaterThan(5);
        cleanups.forEach((cleanup) => cleanup());
        expect(listeners.size).toBe(0);
        system.dispose();
    });

    test('the storm of a weapon makes a gloomy day neither bright nor twice as dark', () => {
        const { module, run, change, system } = setUpLight();
        const { shade } = (module as any).view.sky;
        // A bolt may light up the sky at any moment, the darkest one of two seconds is that of the clouds.
        const read = () => Math.min(...Array.from({ length: 40 }, () => (run(0.05), shade.x)));
        // Every weather begins weak.
        run(60);
        const alone = read();
        expect(alone).toBeLessThan(0.75);
        for (const ambient of [0.97, 0.9, 0.8, 0.7, 0.6, 0.5]) {
            change({ ambient });
            run(3);
            const together = read() * ambient;
            expect(together).toBeLessThan(alone * 1.15);
            expect(together).toBeGreaterThan(Math.min(alone, ambient) * 0.9);
        }
        change({ ambient: 0.8, red: 0.65, green: 0.65, blue: 0.9 });
        run(3);
        expect(shade.x).toBe(1);
        change({});
        run(3);
        // The clouds have moved on in the meantime.
        expect(read()).toBeLessThan(0.95);
        system.dispose();
    });

    test('is part of the effects of a match', () => {
        const place = setUp();
        const match = {
            game: { events: new GameEventBus(), map: place.map, speed: place.speed, getWorld: () => ({ getAllObjects: () => [] }) },
            theater: {
                type: TheaterType.Temperate,
                tileSets: { getTile: () => undefined }, isoPalette: { getColor: () => ({ r: 0, g: 0, b: 0 }) },
            },
            worldScene: createScene(),
            lighting: { ...place.lighting.source, getAmbient: () => ({}), getBaseAmbient: () => ({}) },
        } as unknown as MatchView;
        const system = createBattlefieldVfx(match, place.settings);
        system.update(1000);
        system.update(1050);
        expect(currentWeather.value).toBeDefined();
        system.dispose();
        expect(currentWeather.value).toBeUndefined();
        place.system.dispose();
        // Other modules may miss parts of a real match here.
        errors.mockClear();
    });
});

describe('DustDevils', () => {
    function createDevils() {
        const place = setUp({ theater: TheaterType.Desert });
        const devils = new DustDevils(place.ctx, { shared: {} } as WeatherStage);
        devils.connect(place.view);
        const alive = () => (devils as any).devils as { x: number; z: number }[];
        const run = (seconds: number, isDry: boolean, each = () => { }) => {
            for (let time = 0; time < seconds; time += 0.05) {
                devils.update(0.05, 0.5, isDry);
                each();
            }
        };
        return { ...place, devils, alive, run };
    }

    test('wander over dry sand, a few at a time, and never over water', () => {
        const { alive, run, ctx, system } = createDevils();
        ctx.wind.x = -500;
        let most = 0;
        let seen = 0;
        run(600, true, () => {
            most = Math.max(most, alive().length);
            for (const { x, z } of alive()) {
                seen++;
                expect(ctx.ground.isWater(x, z)).toBe(false);
            }
        });
        expect(seen).toBeGreaterThan(1000);
        expect(most).toBeLessThanOrEqual(2);
        system.dispose();
    });

    test('fall apart when it rains, and none rises in the shroud', () => {
        const { devils, alive, run, view, system } = createDevils();
        devils.spawn(32 * TILE, 32 * TILE);
        expect(alive()).toHaveLength(1);
        run(1.5, false);
        expect(alive()).toHaveLength(0);
        run(300, false);
        expect(alive()).toHaveLength(0);
        view.isRevealed = () => false;
        run(300, true);
        expect(alive()).toHaveLength(0);
        system.dispose();
    });
});

describe('Lightning', () => {
    function createStorm() {
        const place = setUp();
        const lightning = new Lightning(place.ctx, new BoltLayer(1), false);
        lightning.connect(place.view);
        const strikes: { x: number; z: number; strength: number }[] = [];
        place.ctx.signals.lightning.on((strike) => strikes.push({ ...strike }));
        return { ...place, lightning, strikes };
    }

    test('hits empty ground far away from units and buildings', () => {
        const { lightning, scan, place, system } = createStorm();
        scan.vehicles.push(createUnit(30, 30), createUnit(40, 26));
        scan.infantry.push(createUnit(24, 36));
        place(createBuilding(4), [[36, 36], [37, 36], [36, 37], [37, 37]], true);
        let found = 0;
        for (let i = 0; i < 400; i++) {
            const spot = lightning.findPlace();
            if (spot) {
                found++;
                for (const [rx, ry] of [[30, 30], [40, 26], [24, 36]]) {
                    expect(Math.hypot(spot.x - rx * TILE, spot.z - ry * TILE)).toBeGreaterThanOrEqual(6 * TILE);
                }
                expect(Math.max(Math.abs(spot.x - 37 * TILE), Math.abs(spot.z - 37 * TILE))).toBeGreaterThan(3 * TILE);
            }
        }
        expect(found).toBeGreaterThan(200);
        system.dispose();
    });

    test('stays a flash behind the horizon when there is no free place or nothing is explored', () => {
        const { lightning, view, scan, strikes, system } = createStorm();
        const center = (SIZE / 2) * TILE;
        view.isRevealed = (x, z) => x < 0 || z < 0 || x >= SIZE * TILE || z >= SIZE * TILE;
        expect(lightning.findPlace()).toBeUndefined();
        for (let i = 0; i < 6000; i++) {
            lightning.update(0.1, 0.1, 10);
        }
        expect(strikes.length).toBeWithin(60, 151);
        for (const { x, z, strength } of strikes) {
            expect(view.isRevealed(x, z)).toBe(true);
            expect(Math.hypot(x - center, z - center)).toBeGreaterThan(34 * TILE);
            expect(strength).toBeWithin(0, 1.001);
        }
        view.isRevealed = () => true;
        for (let rx = 10; rx < 54; rx += 5) {
            for (let ry = 10; ry < 54; ry += 5) {
                scan.vehicles.push(createUnit(rx, ry));
            }
        }
        expect(lightning.findPlace()).toBeUndefined();
        system.dispose();
    });

    test('flashes in every storm, no matter how slowly it builds up', () => {
        const { lightning, strikes, system } = createStorm();
        let flashes = 0;
        for (let storm = 0; storm < 60; storm++) {
            for (let seconds = 0; seconds < 15; seconds += 0.1) {
                lightning.update(0.1, 0.1, 6 * (seconds / 15) ** 3);
            }
            strikes.length = 0;
            for (let seconds = 0; seconds < 100; seconds += 0.1) {
                lightning.update(0.1, 0.1, 6);
            }
            expect(strikes.length).toBeGreaterThan(0);
            flashes += strikes.length;
        }
        // Six per minute.
        expect(flashes).toBeWithin(480, 720);
        system.dispose();
    });

    test('flashes for a moment, even if the match is paused in between', () => {
        const { lightning, system } = createStorm();
        lightning.strike(32 * TILE, 32 * TILE, 1);
        let brightest = 0;
        let seconds = 0;
        for (; seconds < 2; seconds += 0.016) {
            lightning.update(0, 0.016, 0);
            brightest = Math.max(brightest, lightning.flash);
            if (seconds > 0.1 && !lightning.flash) {
                break;
            }
        }
        expect(brightest).toBe(1);
        expect(seconds).toBeLessThan(0.45);
        system.dispose();
    });

    test('burns the ground it hits, but not water', () => {
        const { lightning, ctx, strikes, system } = createStorm();
        const burnt: number[] = [];
        const fires: number[] = [];
        ctx.signals.fire.on(({ x }) => fires.push(x));
        ctx.terrain.install(createSurface({ scorch: (x) => burnt.push(x), waterAt: (x) => (x > 40 * TILE ? 9 : 0) }));
        for (const rx of [30, 5, 45]) {
            lightning.strike(rx * TILE, 32 * TILE, 1);
            lightning.update(0.016, 0.2, 0);
        }
        expect(burnt).toEqual([30 * TILE]);
        expect(fires).toEqual([30 * TILE]);
        expect(strikes).toHaveLength(3);
        system.dispose();
    });

    test('is one soft light for people who want less motion', () => {
        const { ctx, system } = createStorm();
        const lightning = new Lightning(ctx, new BoltLayer(1), true);
        lightning.flicker(1);
        const levels = Array.from({ length: 30 }, () => {
            lightning.update(0, 0.016, 0);
            return lightning.flash;
        });
        expect(Math.max(...levels)).toBeLessThanOrEqual(0.25);
        const turns = levels.filter((level, i) => i > 0 && i < 29 && level > levels[i - 1] && levels.slice(i).some((next) => next < level));
        expect(new Set(turns).size).toBeLessThanOrEqual(3);
        system.dispose();
    });

    test('grows a bolt that ends where it hits, with a bounded number of strokes', () => {
        const bolt = new BoltLayer(1);
        for (let seed = 0; seed < 300; seed++) {
            bolt.grow(new VfxRandom(seed), 100, 200, 560 + seed * 10);
            bolt.draw(1, 4, 1);
            expect(bolt.count).toBeWithin(20, 221);
            const strokes: Float32Array = (bolt as any).strokes;
            const ends = Array.from({ length: bolt.count }, (_, i) => [strokes[i * 4 + 2], strokes[i * 4 + 3]]);
            expect(ends).toContainEqual([0, 0]);
        }
        bolt.draw(1, 0, 0);
        expect(bolt.count).toBe(0);
        bolt.dispose();
    });
});
