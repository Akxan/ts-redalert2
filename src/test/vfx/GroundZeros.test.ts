import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { GroundZeros, Ring } from '@/engine/vfx/core/GroundZeros';
import { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { CELL, PAGE, STRIDE } from '@/engine/vfx/terrain/TerrainPage';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { GameEventBus } from '@/game/GameEventBus';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';
import { createBuilding, createLighting, createMap, createScene } from './fixture';

const warnings = spyOn(console, 'warn').mockImplementation(() => { });
afterEach(() => warnings.mockClear());

/** The middle of the map, where the missile comes down, and the size of its hole. */
const C = 24 * 256, CORE = 710, POWER = 12;
const FOUNDATION: [number, number][] = [[23, 23], [24, 23], [23, 24], [24, 24]];

function createMatch(size = 48) {
    const world = createMap(size);
    const module = new TerrainModule();
    const system = new VfxSystem({
        map: world.map, theater: TheaterType.Temperate, lighting: createLighting().source, scene: createScene(), speed: { value: 2 },
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    system.add(module);
    system.connect({
        game: {
            events: new GameEventBus(), map: world.map,
            getWorld: () => ({ getAllObjects: () => [], onObjectSpawned: new EventDispatcher<any, any>().asEvent(), onObjectRemoved: new EventDispatcher<any, any>().asEvent() }),
        },
        theater: {}, renderableManager: { getRenderableByGameObject: () => undefined },
    } as unknown as MatchView);
    let time = 1000;
    const run = (seconds: number) => {
        for (let i = 0; i < seconds * 20; i++) {
            system.update((time += 50));
        }
    };
    const { grid } = module;
    const strike = (x = C, z = C) => system.ctx.zeros.strike({ x, y: 0, z }, POWER, CORE);
    const sootAt = (x: number, z: number) => {
        const page = grid.pageAt(x, z);
        return page ? page.soot[Math.floor(x / CELL) - page.px * PAGE + 1 + (Math.floor(z / CELL) - page.pz * PAGE + 1) * STRIDE] : 0;
    };
    /** Highest ground up to so far from the centre. */
    const highest = (reach: number) => {
        let level = -Infinity;
        for (let z = C - reach; z <= C + reach; z += CELL) {
            for (let x = C - reach; x <= C + reach; x += CELL) {
                level = Math.hypot(x - C, z - C) < reach ? Math.max(level, grid.dugAt(x, z)) : level;
            }
        }
        return level;
    };
    return { ...world, zeros: system.ctx.zeros, grid, run, strike, sootAt, highest };
}

describe('the strongest explosions', () => {
    test('leave one bowl without islands, also where a building stood', () => {
        const { place, run, strike, highest, grid } = createMatch(), building = createBuilding(3);
        place(building, FOUNDATION, true);
        strike();
        run(1.5);
        expect(grid.dugAt(C, C)).toBe(0);
        place(building, FOUNDATION, false);
        run(3);
        expect(grid.dugAt(C, C)).toBeLessThan(-150);
        expect(highest(CORE * 0.6)).toBeLessThan(-80);
    });

    test('burn the ground black, less and less with the distance', () => {
        const { run, strike, sootAt } = createMatch();
        strike();
        run(3);
        const around = (r: number) => Array.from({ length: 32 }, (_, i) => sootAt(C + Math.cos(i / 5.1) * r, C + Math.sin(i / 5.1) * r)).reduce((a, b) => a + b) / 32;
        expect(around(CORE * 1.4)).toBeGreaterThan(0.5);
        expect(around(CORE * 2.4)).toBeLessThan(around(CORE * 1.4));
        expect(around(CORE * 3.2)).toBeGreaterThan(0.02);
        expect(around(CORE * 4.4)).toBe(0);
    });

    test('leave firm ground below what lives through them, until it falls as well and lies there', () => {
        const { place, run, strike, grid, zeros } = createMatch(), survivor = createBuilding(3);
        const area = { x: 23 * 256, z: 23 * 256, width: 512, depth: 512 };
        place(survivor, FOUNDATION, true);
        strike();
        run(5);
        expect(grid.dugAt(C, C)).toBe(0);
        expect(zeros.holds!(area)).toBe(true);
        zeros.burden(area);
        place(survivor, FOUNDATION, false);
        run(2);
        expect(grid.dugAt(C, C)).toBe(0);
        zeros.relieve(area);
        run(2.5);
        expect(grid.dugAt(C, C)).toBeLessThan(-150);
        expect(zeros.holds!(area)).toBe(false);
    });

    test('leave black earth that shows no outline of a building that was there for a while', () => {
        const { place, run, strike, sootAt } = createMatch(), later = createBuilding(3), tiles: [number, number][] = [[28, 24]];
        strike();
        run(3);
        const x = 28.5 * 256, z = 24.5 * 256, before = sootAt(x, z);
        place(later, tiles, true);
        run(20);
        place(later, tiles, false);
        run(1);
        expect(before).toBeGreaterThan(0.4);
        expect(sootAt(x, z)).toBeGreaterThan(before * 0.9);
    });

    test('let the oldest burnt land grow over before the pages of the ground run out', () => {
        const quality = getVisualQuality(), { tier } = quality.profile.value;
        quality.setDeviceTier(1);
        const { run, strike, sootAt, grid } = createMatch(128);
        quality.setDeviceTier(tier);
        const places = [[24, 24], [64, 24], [104, 24], [24, 64], [64, 64]].map(([x, z]) => [x * 256, z * 256]);
        const { remove } = grid as unknown as { remove(page: { left: number; right: number }): void }, cut: number[] = [];
        (grid as unknown as { remove: typeof remove }).remove = function (page) {
            // Whatever is still black there would leave a straight edge.
            page.left <= page.right && cut.push(page.right - page.left);
            remove.call(this, page);
        };
        for (const [x, z] of places) {
            strike(x, z);
            run(60);
        }
        const [[oldX, oldZ]] = places, [newX, newZ] = places[places.length - 1];
        expect(cut).toEqual([]);
        expect(sootAt(oldX + CORE * 1.9, oldZ)).toBe(0);
        expect(grid.dugAt(newX, newZ)).toBeLessThan(-150);
        expect(sootAt(newX + CORE * 1.4, newZ)).toBeGreaterThan(0.4);
    }, 60000);

    test('tell how hard a place is hit', () => {
        const zeros = new GroundZeros();
        const zero = zeros.strike({ x: 0, y: 0, z: 0 }, POWER, CORE);
        expect([0, 1.5, 3, 4].map((r) => zero.ringAt(r * CORE, 0))).toEqual([Ring.Core, Ring.Flat, Ring.Edge, Ring.None]);
        expect(zeros.findFresh(CORE, 0)).toBe(zero);
        zeros.update(0);
        expect(zeros.findFresh(CORE, 0)).toBeUndefined();
    });
});
