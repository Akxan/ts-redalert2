import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { GroundZeros, Ring } from '@/engine/vfx/core/GroundZeros';
import { scorched } from '@/engine/vfx/core/scorched';
import { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { CELL, PAGE, PAGE_SIZE, STRIDE, type TerrainPage } from '@/engine/vfx/terrain/TerrainPage';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { getSinge } from '@/engine/vfx/wreck/death/blow';
import type { Figure } from '@/engine/view3d/model/Figure';
import { Scorch } from '@/engine/view3d/things/look';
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
    }, 60000);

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

    test('leave burnt land that comes back when somebody looks, however few pages the ground has', () => {
        const quality = getVisualQuality(), { tier } = quality.profile.value;
        quality.setDeviceTier(1);
        const { run, strike, sootAt, grid } = createMatch(128);
        quality.setDeviceTier(tier);
        const places = [[24, 24], [64, 24], [104, 24], [24, 64], [64, 64]].map(([x, z]) => [x * 256, z * 256]);
        const { remove } = grid as unknown as { remove(page: TerrainPage): void }, cut: number[] = [];
        (grid as unknown as { remove: typeof remove }).remove = function (page) {
            // Whatever is still black there and not remembered would leave a straight edge.
            page.soot.some((soot) => soot > 0.15) && !grid.isKept(page) && cut.push(page.right - page.left);
            remove.call(this, page);
        };
        for (const [x, z] of places) {
            strike(x, z);
            run(60);
        }
        const [[oldX, oldZ]] = places, [newX, newZ] = places[places.length - 1];
        expect(cut).toEqual([]);
        expect(grid.dugAt(newX, newZ)).toBeLessThan(-150);
        expect(sootAt(newX + CORE * 1.4, newZ)).toBeGreaterThan(0.4);
        const middle = [Math.floor(oldX / PAGE_SIZE), Math.floor(oldZ / PAGE_SIZE)];
        grid.isNear = (px, pz) => Math.abs(px - middle[0]) <= 1 && Math.abs(pz - middle[1]) <= 1;
        for (let i = 0; i < 40; i++) {
            grid.recall();
        }
        // As before the pages are drawn.
        grid.pages.forEach((page) => grid.pullBorder(page));
        expect(grid.dugAt(oldX, oldZ)).toBeLessThan(-150);
        expect(sootAt(oldX + CORE * 1.4, oldZ)).toBeGreaterThan(0.3);
    }, 60000);

    test('tell how hard a place is hit', () => {
        const zeros = new GroundZeros();
        const zero = zeros.strike({ x: 0, y: 0, z: 0 }, POWER, CORE);
        expect([0, 1.5, 3, 4].map((r) => zero.ringAt(r * CORE, 0))).toEqual([Ring.Core, Ring.Flat, Ring.Edge, Ring.None]);
        expect(zeros.findFresh(CORE, 0)).toBe(zero);
        zeros.update(0);
        expect(zeros.findFresh(CORE, 0)).toBeUndefined();
    });

    test('blacken what falls at the edge, and nothing that dies of anything else', () => {
        const zero = new GroundZeros().strike({ x: 0, y: 0, z: 0 }, POWER, CORE), size = { width: 512, depth: 512 };
        const singeAt = (radii: number) => getSinge({ blow: { zero }, x: radii * CORE - 256, z: -256, ...size });
        expect(singeAt(2.3)).toBeGreaterThan(0.85);
        expect(singeAt(3.3)).toBeWithin(0.5, 0.75);
        expect(singeAt(3.7)).toBe(0);
        expect(getSinge({ blow: {}, x: 0, z: 0, ...size })).toBe(0);
        expect(getSinge({ x: 0, z: 0, ...size })).toBe(0);
    });

    test('soot of a great fire comes on top of what the damage has left, and goes with a repair', () => {
        const thing = {}, scorch = new Scorch(thing), figure = { soot: 0, seared: 0, searedFrom: 0 } as Figure;
        const show = (seconds: number, health: number) => {
            for (let i = 0; i < seconds * 10; i++) {
                figure.soot = 0.6;
                scorch.update(figure, 0.1, health);
            }
            return figure;
        };
        expect(show(1, 40)).toMatchObject({ soot: 0.6, seared: 0 });
        scorched.burns.set(thing, { soot: 0.6, side: 0.9, from: 1 });
        scorched.version++;
        expect(show(2, 40).soot).toBeGreaterThan(0.8);
        expect(figure.seared).toBeGreaterThan(0.85);
        expect(figure.searedFrom).toBe(1);
        expect(show(1, 100).soot).toBeLessThan(0.7);
    });
});
