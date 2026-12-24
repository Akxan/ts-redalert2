import { describe, expect, test } from 'bun:test';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { TownFlow } from '@/engine/vfx/air/TownFlow';
import { WindGrid } from '@/engine/vfx/air/WindGrid';
import { createAir, METER, STEP } from './airFixture';

const TILE = 256;
/** Middle of a tile. */
const at = (tile: number) => (tile + 0.5) * TILE;
/** A house of tiles, `width` x `depth`, with its corner at a tile. */
const house = (left: number, top: number, width: number, depth: number, height: number) => (x: number, z: number) =>
    x >= left * TILE && x < (left + width) * TILE && z >= top * TILE && z < (top + depth) * TILE ? height : -1e6;
const VIEW = { centerX: 0, centerY: (at(40) * 2 * 30) / 256 / 2, halfWidth: 480, halfHeight: 300 };
/** A grid around tile (40, 40) with a wind of 1000 along x, which has had its time to settle. */
function blowOver(land: { roofY?: (x: number, z: number) => number; mapY?: (x: number, z: number) => number; surfaceAt?: (x: number, z: number) => Surface; hasTree?: (column: number, row: number) => boolean }, wind = { x: 1000, z: 0, gusts: 0 }) {
    const ground: any = { version: 0, width: 128, height: 128, mapY: () => 0, roofY: () => -1e6, surfaceAt: () => Surface.Grass, ...land };
    const grid = new WindGrid(ground, land.hasTree);
    const settle = (seconds: number) => {
        for (let time = 0; time < seconds; time += STEP) {
            grid.update(STEP, VIEW, wind);
        }
    };
    settle(16);
    return {
        grid, ground, settle, wind,
        ask(column: number, row: number, high = 2 * METER) {
            const flow = { x: 0, y: 0, z: 0 }, x = at(column), z = at(row);
            expect(grid.read(x, ground.mapY(x, z) + high, z, flow)).toBeTrue();
            return flow;
        },
    };
}
describe('the wind of the weather around the view', () => {
    test('is slower near the ground, what is given for a person, and faster further up', () => {
        const { ask } = blowOver({});
        expect(ask(40, 40, 0).x).toBeCloseTo(550, -1);
        expect(ask(40, 40, 2 * METER).x).toBeGreaterThan(950);
        expect(ask(40, 40, 2 * METER).x).toBeLessThan(1030);
        expect(ask(40, 40, 10 * METER).x).toBeCloseTo(1330, -1);
        expect(Math.abs(ask(40, 40).z)).toBeLessThan(1);
        for (let high = 0, last = 0; high < 30 * METER; high += 10) {
            const { x } = ask(40, 40, high);
            expect(x).toBeGreaterThanOrEqual(last - 2);
            last = x;
        }
    });
    test('is faster over open water and slower in a wood and behind it', () => {
        const water = blowOver({ surfaceAt: () => Surface.Water }), wood = blowOver({ hasTree: (column, row) => Math.abs(column - 40) < 4 && Math.abs(row - 40) < 4 });
        const open = blowOver({}).ask(40, 40).x;
        expect(water.ask(40, 40).x).toBeGreaterThan(1.12 * open);
        expect(wood.ask(40, 40).x).toBeLessThan(0.7 * open);
        expect(wood.ask(46, 40).x).toBeLessThan(0.85 * open);
        expect(wood.ask(34, 40).x).toBeGreaterThan(0.97 * open);
    });
    test('goes around a house: calm behind it, faster at its corners, and as before far away', () => {
        const { ask } = blowOver({ roofY: house(39, 39, 3, 4, 420) }), open = blowOver({}).ask(40, 40).x;
        expect(ask(43, 41).x).toBeLessThan(0.45 * open);
        expect(ask(45, 41).x).toBeLessThan(0.75 * open);
        expect(ask(37, 41).x).toBeLessThan(0.85 * open);
        expect(ask(40, 38).x).toBeGreaterThan(1.12 * open);
        expect(ask(40, 43).x).toBeGreaterThan(1.12 * open);
        // In front of it the air parts to both sides.
        expect(ask(38, 39).z).toBeLessThan(-20);
        expect(ask(38, 42).z).toBeGreaterThan(20);
        expect(ask(58, 41).x).toBeGreaterThan(0.95 * open);
        expect(ask(22, 41).x).toBeGreaterThan(0.95 * open);
        // On its roof it is windier than in the open.
        expect(ask(40, 41, 420 + 2 * METER).x).toBeGreaterThan(1.3 * open);
    });
    test('is squeezed through a street between two rows of houses', () => {
        const rows = [house(36, 34, 9, 5, 420), house(36, 41, 9, 5, 420)];
        const street = blowOver({ roofY: (x, z) => Math.max(...rows.map((roof) => roof(x, z))) }), open = blowOver({}).ask(40, 40).x;
        const inside = (street.ask(40, 39).x + street.ask(40, 40).x) / 2;
        // As slow as a town makes it near the ground, but faster than the same town without a street.
        expect(inside).toBeGreaterThan(0.85 * open);
        // A street across the wind is calm.
        const across = blowOver({ roofY: (x, z) => Math.max(...rows.map((roof) => roof(x, z))) }, { x: 0, z: 1000, gusts: 0 });
        expect(across.ask(40, 39).z).toBeLessThan(0.45 * open);
    });
    test('is faster on a hill and calm below a cliff', () => {
        const hill = blowOver({ mapY: (x, z) => Math.max(0, 420 - 0.35 * Math.hypot(x - at(40), z - at(40))) });
        const cliff = blowOver({ mapY: (x) => (x < 40 * TILE ? 420 : 0) }), open = blowOver({}).ask(40, 40).x;
        expect(hill.ask(40, 40).x).toBeGreaterThan(1.2 * open);
        expect(cliff.ask(41, 40).x).toBeLessThan(0.45 * open);
        expect(cliff.ask(38, 40).x).toBeGreaterThan(1.1 * open);
    });
    test('has no jumps in space, and none in time when a house appears', () => {
        const { grid, ground, settle, wind } = blowOver({ roofY: house(39, 39, 3, 4, 420) });
        const flow = { x: 0, y: 0, z: 0 };
        for (const row of [38.2, 40.5, 42.9]) {
            let last = NaN;
            for (let x = 30 * TILE; x < 50 * TILE; x += 8) {
                grid.read(x, 100, row * TILE, flow);
                if (last === last) {
                    expect(Math.abs(flow.x - last)).toBeLessThan(45);
                }
                last = flow.x;
            }
        }
        ground.roofY = house(36, 36, 6, 6, 500);
        ground.version++;
        let last = NaN;
        for (let time = 0; time < 5; time += STEP) {
            grid.update(STEP, VIEW, wind);
            grid.read(at(43), 100, at(38), flow);
            if (last === last) {
                expect(Math.abs(flow.x - last)).toBeLessThan(70);
            }
            last = flow.x;
        }
        settle(1);
    });
    test('does not slide with the camera', () => {
        const { grid, ask, wind } = blowOver({ roofY: house(39, 39, 3, 4, 420) }), before = ask(43, 41).x;
        for (let i = 0; i < 40; i++) {
            grid.update(STEP, { ...VIEW, centerX: i * 7, centerY: VIEW.centerY + i * 9 }, wind);
        }
        expect(ask(43, 41).x).toBeCloseTo(before, 1);
    });
    test('costs nothing when it is calm', () => {
        const { grid } = blowOver({}, { x: 5, z: 0, gusts: 0 });
        expect(grid.isBlowing).toBeFalse();
        expect(grid.read(at(40), 0, at(40), { x: 0, y: 0, z: 0 })).toBeFalse();
    });
    test('keeps the air: as much flows into every tile around a town as out of it', () => {
        const roofs = [house(20, 20, 3, 4, 420), house(26, 18, 4, 3, 300), house(24, 25, 5, 5, 420)];
        const land: any = { version: 0, width: 64, height: 64, mapY: () => 0, roofY: (x: number, z: number) => Math.max(...roofs.map((roof) => roof(x, z))) };
        const town = new TownFlow(land);
        for (let i = 0; i < 2000 && town.isBusy; i++) {
            town.update();
        }
        expect(town.isBusy).toBeFalse();
        const share = { xx: 0, xz: 0, zx: 0, zz: 0 };
        // The same amount passes every line across the wind.
        for (const column of [12, 21, 25, 28, 40]) {
            let sum = 0;
            for (let row = 1; row < 63; row++) {
                town.read(column, row, share);
                sum += share.xx;
            }
            expect(sum / 62).toBeGreaterThan(0.93);
            expect(sum / 62).toBeLessThan(1.05);
        }
    });
});
describe('the field with the weather', () => {
    test('gives a gale its lee, and `extraAt` only says what is different from the wind in the open', () => {
        const { air, wind, run } = createAir(house(4, 4, 3, 3, 420)), flow = { x: 0, y: 0, z: 0 };
        wind.x = 1000;
        run(6);
        expect(air.extraAt(at(7), 100, at(5), flow)).toBeTrue();
        expect(flow.x).toBeLessThan(-500);
        air.at(at(7), 100, at(5), flow);
        expect(flow.x).toBeLessThan(450);
        wind.x = 0;
        run(1);
        expect(air.extraAt(at(7), 100, at(5), flow)).toBeFalse();
    });
});
