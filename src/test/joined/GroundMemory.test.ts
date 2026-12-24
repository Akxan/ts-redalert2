import { describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { GroundZeros } from '@/engine/vfx/core/GroundZeros';
import type { ModelPlaces } from '@/engine/vfx/core/ModelPlaces';
import type { VfxContext } from '@/engine/vfx/core/VfxContext';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { StrikeCraters } from '@/engine/vfx/terrain/crater/StrikeCraters';
import { Levelling } from '@/engine/vfx/terrain/Levelling';
import { TerrainGrid } from '@/engine/vfx/terrain/TerrainGrid';
import { FULL_SECONDS } from '@/engine/vfx/terrain/turf/turfRules';
import { createBuilding, createMap } from '../vfx/fixture';

const MIDDLE = 16 * 256;
const CORE = 700;

function createMeadow() {
    const world = createMap(32), random = new VfxRandom(3);
    const ground = new GroundModel(world.map, TheaterType.Temperate), grid = new TerrainGrid(ground, random, 200);
    const rest = (seconds: number, also = (_: number) => { }) => {
        const step = seconds > 200 ? 1.5 : seconds > 20 ? 0.4 : 0.1;
        for (let i = 0; i < seconds / step; i++) {
            grid.update(step, 1e6, () => true);
            also(step);
        }
    };
    const sootAt = (x: number, z: number) => {
        const page = grid.pageAt(x, z);
        return page ? page.soot[(Math.floor(x / 16) & 63) + 1 + ((Math.floor(z / 16) & 63) + 1) * 66] : 0;
    };
    return { ...world, ground, grid, random, rest, sootAt };
}

/** Whole maps of ground take their time on a machine that is busy, in milliseconds. */
const SECONDS = 120_000;
describe('the meadow and the strongest explosions', () => {
    function strike() {
        const meadow = createMeadow(), { ground, random, grid, rest } = meadow, zeros = new GroundZeros();
        const ctx = {
            ground, random, zeros, quality: { tier: 4 }, weather: { rain: 0, snowfall: 0 }, view: { contains: () => false }, amount: () => 0, kit: {}, particles: { spawn: () => { } },
        } as unknown as VfxContext;
        const craters = new StrikeCraters(ctx, grid);
        craters.start(zeros.strike({ x: MIDDLE, y: 0, z: MIDDLE }, 12, CORE));
        const wait = (seconds: number) => rest(seconds, (dt) => {
            craters.update(dt, 1e6);
            zeros.update(dt);
        });
        /** Share of the turf that is left on average on a circle around the middle. */
        const ring = (way: number) => Array.from({ length: 24 }, (_, i) => grid.turfAt(MIDDLE + Math.cos(i * 0.2618) * way * CORE, MIDDLE + Math.sin(i * 0.2618) * way * CORE)).reduce((sum, one) => sum + one / 24, 0);
        return { ...meadow, wait, ring };
    }

    test('not a blade is left in the hole and around it, and it stays black', () => {
        const { grid, sootAt, wait } = strike();
        wait(6);
        for (const way of [0, 0.5, 1, 1.5]) {
            expect(grid.turfAt(MIDDLE + way * CORE, MIDDLE)).toBeLessThan(0.05);
            expect(grid.turf.ashAt(MIDDLE + way * CORE, MIDDLE)).toBeGreaterThan(0.9);
        }
        // Without the turf the grass would close over the soot in the next step.
        expect(sootAt(MIDDLE + 1.5 * CORE, MIDDLE)).toBeGreaterThan(0.4);
        expect(grid.reliefAt(MIDDLE, MIDDLE)).toBeLessThan(-80);
    }, SECONDS);

    test('further out the heat dries what it does not burn, and nothing happens far away', () => {
        const { wait, ring } = strike();
        wait(2);
        const before = ring(3.2);
        expect(before).toBeGreaterThan(0.75);
        wait(40);
        expect(ring(3.2)).toBeLessThan(before - 0.12);
        expect(ring(5.4)).toBeCloseTo(1, 5);
    }, SECONDS);

    test('it closes from outside, the hole last of all', () => {
        const { wait, ring } = strike();
        wait(FULL_SECONDS * 0.6);
        expect(ring(2.8)).toBeGreaterThan(ring(1.4) + 0.1);
        expect(ring(1.4)).toBeGreaterThan(ring(0.3) + 0.1);
    }, SECONDS);
});

describe('the meadow and building sites', () => {
    test('diggers tear out the grass as far as they have come, long before it is trodden down', () => {
        const { grid, place } = createMeadow(), house = createBuilding(2), tiles: [number, number][] = [[15, 15], [16, 15], [15, 16], [16, 16]];
        const site = { share: 0, dugAt: () => site.share }, levelling = new Levelling(grid, { isShown: true, findSite: () => site } as unknown as ModelPlaces);
        place(house, tiles, true);
        tiles.forEach(([rx, ry]) => levelling.add(rx, ry, house));
        levelling.update();
        expect(grid.turfAt(MIDDLE, MIDDLE)).toBe(1);
        site.share = 0.5;
        levelling.update();
        expect(grid.turfAt(MIDDLE, MIDDLE)).toBeLessThan(0.6);
        site.share = 1;
        levelling.update();
        expect(grid.turfAt(MIDDLE, MIDDLE)).toBeLessThan(0.05);
        expect(grid.turfAt(MIDDLE + 600, MIDDLE)).toBe(1);
    }, SECONDS);

    test('burnt earth stays black below a new building', () => {
        const { grid, place } = createMeadow(), house = createBuilding(2);
        grid.scorch(MIDDLE + 128, MIDDLE + 128, 500, 1);
        const site = { dugAt: () => 1 }, levelling = new Levelling(grid, { isShown: true, findSite: () => site } as unknown as ModelPlaces);
        place(house, [[16, 16]], true);
        levelling.add(16, 16, house);
        levelling.update();
        expect(grid.turf.ashAt(MIDDLE + 128, MIDDLE + 128)).toBeGreaterThan(0.9);
    }, SECONDS);
});
