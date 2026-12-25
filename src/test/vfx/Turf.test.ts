import { describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { Demise, Fluid } from '@/engine/vfx/core/Terrain';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { TerrainGrid } from '@/engine/vfx/terrain/TerrainGrid';
import { PAGE_SIZE } from '@/engine/vfx/terrain/TerrainPage';
import { ASH_SECONDS, RUSHES, WITHER_SECONDS, YARD_SECONDS } from '@/engine/vfx/terrain/turf/turfRules';
import { createBuilding, createMap } from './fixture';

const MIDDLE = PAGE_SIZE * 1.5;

function createMeadow({ theater = TheaterType.Temperate, isSeen = true } = {}) {
    const world = createMap(16);
    const ground = new GroundModel(world.map, theater);
    const grid = new TerrainGrid(ground, new VfxRandom(7), 32);
    const rest = (seconds: number) => {
        for (let i = 0; i < seconds / 0.2; i++) {
            grid.update(0.2, 1e6, () => isSeen);
        }
    };
    /** Share of the turf that is left on average on a square around a place. */
    const around = (x: number, z: number, reach: number) => {
        let sum = 0, count = 0;
        for (let dz = -reach; dz <= reach; dz += 16) {
            for (let dx = -reach; dx <= reach; dx += 16) {
                sum += grid.turfAt(x + dx, z + dz);
                count++;
            }
        }
        return sum / count;
    };
    /** Tanks drive over the middle of the map, all on the same line. */
    const cross = (times: number) => {
        for (let n = 0; n < times; n++) {
            for (let x = MIDDLE - 500; x < MIDDLE + 500; x += 25) {
                grid.press(x, MIDDLE, 1, 0, 25, 19, 1);
            }
        }
    };
    return { ...world, ground, grid, rest, around, cross };
}

describe('the turf', () => {
    test('stands one crossing and dies after many', () => {
        const { grid, cross, around } = createMeadow();
        cross(1);
        expect(around(MIDDLE, MIDDLE, 16)).toBeGreaterThan(0.7);
        cross(11);
        expect(around(MIDDLE, MIDDLE, 16)).toBeLessThan(0.35);
        expect(grid.turfAt(MIDDLE, MIDDLE + 130)).toBe(1);
    });

    test('comes back within some ten minutes, from the edge inward, and sleeps then', () => {
        const { grid, rest, around } = createMeadow();
        grid.killTurf(MIDDLE, MIDDLE, 600, 1);
        expect(around(MIDDLE, MIDDLE, 200)).toBe(0);
        rest(60);
        expect(around(MIDDLE, MIDDLE, 200)).toBeLessThan(0.25);
        rest(180);
        expect(around(MIDDLE + 480, MIDDLE, 60)).toBeGreaterThan(around(MIDDLE, MIDDLE, 60) + 0.25);
        rest(400);
        expect(around(MIDDLE, MIDDLE, 600)).toBeGreaterThan(0.98);
        for (let i = 0; i < 40; i++) {
            grid.turf.send(1, () => true);
            rest(8);
        }
        expect(grid.turf.awake).toBe(0);
    });

    test('grows as fast where nobody looks', () => {
        const seen = createMeadow(), unseen = createMeadow({ isSeen: false });
        for (const { grid, rest } of [seen, unseen]) {
            grid.killTurf(MIDDLE, MIDDLE, 500, 1);
            rest(240);
        }
        expect(unseen.around(MIDDLE, MIDDLE, 500)).toBeCloseTo(seen.around(MIDDLE, MIDDLE, 500), 1);
    });

    test('waits under snow, in frost and while somebody drives there', () => {
        for (const state of [{ snow: 1 }, { frozen: true }]) {
            const { grid, rest, around } = createMeadow();
            grid.killTurf(MIDDLE, MIDDLE, 400, 1);
            Object.assign(grid.climate, state);
            rest(300);
            expect(around(MIDDLE, MIDDLE, 100)).toBe(0);
            Object.assign(grid.climate, { snow: 0, frozen: false });
            rest(300);
            expect(around(MIDDLE, MIDDLE, 100)).toBeGreaterThan(0.2);
        }
        const { rest, cross, around } = createMeadow();
        cross(12);
        for (let i = 0; i < 20; i++) {
            rest(20);
            cross(1);
        }
        expect(around(MIDDLE, MIDDLE, 16)).toBeLessThan(0.35);
    });

    test('dies below a building, stays bare when it is sold, and comes back', () => {
        const { rest, place, around } = createMeadow();
        const house = createBuilding(2), tiles: [number, number][] = [[5, 5], [6, 5], [5, 6], [6, 6]];
        const middle = 6 * 256;
        place(house, tiles, true);
        rest(YARD_SECONDS + 4);
        expect(around(middle, middle, 160)).toBeLessThan(0.02);
        rest(300);
        expect(around(middle, middle, 160)).toBeLessThan(0.02);
        place(house, tiles, false);
        rest(1);
        expect(around(middle, middle, 160)).toBeLessThan(0.05);
        rest(640);
        expect(around(middle, middle, 160)).toBeGreaterThan(0.97);
    });

    test('burns at once, and the ash is gone when all has grown', () => {
        const { grid, rest } = createMeadow();
        grid.scorch(MIDDLE, MIDDLE, 150, 0.95);
        expect(grid.turfAt(MIDDLE, MIDDLE)).toBeLessThan(0.1);
        expect(grid.turf.ashAt(MIDDLE, MIDDLE)).toBeGreaterThan(0.95);
        rest(ASH_SECONDS / 2);
        expect(grid.turf.ashAt(MIDDLE, MIDDLE)).toBeCloseTo(0.5, 1);
        rest(ASH_SECONDS / 2 + 10);
        expect(grid.turf.ashAt(MIDDLE, MIDDLE)).toBeLessThan(0.03);
        expect(grid.turfAt(MIDDLE, MIDDLE)).toBeGreaterThan(0.95);
    });

    test('burns while the ground gets black step by step, and dries around the fire', () => {
        const { grid, rest, around } = createMeadow();
        const ring = () => [0, 1, 2, 3, 4, 5, 6, 7].reduce((sum, i) => sum + grid.turfAt(MIDDLE + Math.cos(i * 0.785) * 200, MIDDLE + Math.sin(i * 0.785) * 200) / 8, 0);
        for (const strength of [0.35, 0.65, 0.95]) {
            grid.scorch(MIDDLE, MIDDLE, 160, strength);
        }
        expect(around(MIDDLE, MIDDLE, 48)).toBeLessThan(0.1);
        expect(ring()).toBeGreaterThan(0.9);
        rest(50);
        expect(ring()).toBeLessThan(0.85);
        expect(ring()).toBeGreaterThan(0.4);
        expect(grid.turfAt(MIDDLE + 330, MIDDLE)).toBe(1);
    });

    test('drowns in a hole that fills up when it has long been green, and has rushes on the banks', () => {
        const { grid, rest } = createMeadow();
        grid.dig(MIDDLE, MIDDLE, 170);
        rest(1000);
        for (let i = 0; i < 40; i++) {
            grid.turf.send(1, () => true);
            rest(4);
        }
        expect(grid.turf.awake).toBe(0);
        const missing = (x: number) => grid.turf.bareAt(MIDDLE + x, MIDDLE);
        // The bottom of so deep a hole is never quite dry.
        expect(missing(0)).toBeCloseTo(RUSHES, 2);
        expect(missing(140)).toBe(0);
        Object.assign(grid.climate, { rain: 1, wetness: 1 });
        grid.wake();
        rest(360);
        expect(missing(0)).toBeGreaterThan(0.8);
        // The water stands up to 160 units from the middle.
        for (const x of [170, 185, 200]) {
            expect(missing(x)).toBeCloseTo(RUSHES, 2);
        }
        expect(missing(300)).toBeCloseTo(0, 1);
        Object.assign(grid.climate, { rain: 0, wetness: 0 });
        grid.wake();
        rest(1500);
        expect(grid.waterAt(MIDDLE + 130, MIDDLE)).toBe(0);
        expect(missing(130)).toBeLessThan(0.1);
        expect(missing(200)).toBe(0);
    });

    test('grows everywhere, even if a slow computer has no time for all of it at once', () => {
        const { grid } = createMeadow({ isSeen: false }), places = [0.5, 1.5, 2.5, 3.5].map((n) => n * PAGE_SIZE);
        for (const x of places) {
            for (const z of places) {
                grid.killTurf(x, z, 300, 1);
            }
        }
        for (let i = 0; i < 100; i++) {
            grid.update(10, 1e6, () => false);
        }
        for (const x of places) {
            for (const z of places) {
                expect(grid.turfAt(x, z)).toBeGreaterThan(0.8);
            }
        }
    });

    test('withers before it crumbles', () => {
        const { grid, rest, around } = createMeadow();
        grid.killTurf(MIDDLE, MIDDLE, 400, 1, Demise.Withered);
        expect(around(MIDDLE, MIDDLE, 100)).toBe(1);
        rest(WITHER_SECONDS + 10);
        expect(around(MIDDLE, MIDDLE, 100)).toBeLessThan(0.15);
    });

    test('dies in oil', () => {
        const { grid, rest, around } = createMeadow();
        for (let i = 0; i < 6; i++) {
            grid.spill(Fluid.Oil, MIDDLE, MIDDLE, 1);
        }
        rest(200);
        expect(around(MIDDLE, MIDDLE, 32)).toBeLessThan(0.3);
    });

    test('holds the earth in a long rain, bare ground turns into mud', () => {
        const { grid, rest, around } = createMeadow();
        Object.assign(grid.climate, { rain: 1, wetness: 1, mud: 1 });
        rest(600);
        expect(around(MIDDLE + 900, MIDDLE, 200)).toBe(1);
        grid.killTurf(MIDDLE, MIDDLE, 300, 1);
        rest(2);
        let living = 0, dead = 0;
        for (let i = -4; i <= 4; i++) {
            living += grid.mudAt(MIDDLE + 900 + i * 40, MIDDLE) / 9;
            dead += grid.mudAt(MIDDLE + i * 40, MIDDLE) / 9;
        }
        expect(living).toBeLessThan(0.3);
        expect(dead).toBeGreaterThan(living + 0.3);
    });
});
