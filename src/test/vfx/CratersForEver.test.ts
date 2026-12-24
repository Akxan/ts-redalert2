import { describe, expect, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { Fluid } from '@/engine/vfx/core/Terrain';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { TerrainGrid } from '@/engine/vfx/terrain/TerrainGrid';
import { PAGE, PAGE_SIZE, STRIDE, type TerrainPage } from '@/engine/vfx/terrain/TerrainPage';
import { createMap } from './fixture';

const TILE = 256;
/** Not one of the cells around a page that it copies from its neighbours. */
const isOwn = (i: number) => i % STRIDE > 0 && i % STRIDE <= PAGE && i >= STRIDE && i < STRIDE * (PAGE + 1);
/** A flat meadow whose screen shows some pages around a place. */
function createBattlefield(size: number, pages: number) {
    const world = createMap(size, () => ({})), ground = new GroundModel(world.map, TheaterType.Temperate), grid = new TerrainGrid(ground, new VfxRandom(7), pages);
    const screen = { px: 0, pz: 0, reach: 1 }, lost: string[] = [];
    grid.isNear = (px, pz) => Math.abs(px - screen.px) <= screen.reach && Math.abs(pz - screen.pz) <= screen.reach;
    grid.onPage = (page, exists) => {
        if (!exists && !grid.isKept(page) && page.soil.some((soil, i) => soil > 0.2 && page.grit[i] > 0 && isOwn(i))) {
            lost.push(`${page.px},${page.pz}`);
        }
    };
    const look = (x: number, z: number) => {
        Object.assign(screen, { px: Math.floor(x / PAGE_SIZE), pz: Math.floor(z / PAGE_SIZE) });
        for (let i = 0; i < 40; i++) {
            grid.recall();
        }
    };
    const run = (seconds: number) => {
        for (let left = seconds; left > 0; left -= 0.2) {
            grid.update(0.2, 1e6, ({ px, pz }: TerrainPage) => grid.isNear(px, pz));
        }
    };
    return { ...world, ground, grid, screen, lost, look, run };
}
describe('craters stay for the whole match', () => {
    test('also when there are far more of them than pages', () => {
        const { grid, look, run, lost } = createBattlefield(96, 12);
        look(3 * TILE, 3 * TILE);
        grid.dig(3 * TILE, 3 * TILE, 160, 60);
        run(12);
        const at = [0, 40, 80, 120, 160, 200, 260].map((way) => [3 * TILE + way, 3 * TILE + way / 3]), before = at.map(([x, z]) => grid.reliefAt(x, z));
        expect(Math.min(...before)).toBeLessThan(-30);
        // The fight goes on elsewhere.
        for (let k = 0; k < 60; k++) {
            const x = (30 + (k * 7) % 60) * TILE, z = (30 + (k * 13) % 60) * TILE;
            look(x, z);
            grid.dig(x, z, 150, 50);
        }
        expect(grid.pageAt(3 * TILE, 3 * TILE)).toBeUndefined();
        expect(grid.pages.size).toBe(12);
        expect(grid.memory.size).toBeGreaterThan(30);
        run(1200);
        look(3 * TILE, 3 * TILE);
        at.forEach(([x, z], i) => expect(Math.abs(grid.reliefAt(x, z) - before[i])).toBeLessThan(before[i] < -5 ? 1 : 12));
        expect(grid.pageAt(3 * TILE, 3 * TILE)!.dug).toBe(true);
        // Only single crumbs may be forgotten, never a hole or its rim.
        expect(lost).toEqual([]);
    });
    test('and tracks alone need not come back', () => {
        const { grid, look } = createBattlefield(96, 4);
        look(TILE, TILE);
        grid.press(TILE, TILE, 1, 0, 60, 30, 1);
        for (let k = 1; k < 6; k++) {
            look((8 * k + 2) * TILE, 40 * TILE);
            grid.dig((8 * k + 2) * TILE, 40 * TILE, 140, 40);
        }
        expect(grid.pageAt(TILE, TILE)).toBeUndefined();
        expect(grid.memory.has(0)).toBe(false);
    });
    test('no page in view makes room for another one in view', () => {
        const { grid, screen, look } = createBattlefield(96, 4);
        for (let k = 0; k < 8; k++) {
            look((4 * k + 2) * TILE, 2 * TILE);
            grid.dig((4 * k + 2) * TILE, 2 * TILE, 100, 40);
        }
        screen.reach = 20;
        for (let i = 0; i < 20; i++) {
            const before = [...grid.pages.keys()].join();
            grid.recall();
            expect([...grid.pages.keys()].join()).toBe(before);
        }
        expect(grid.pages.size + grid.memory.size).toBeGreaterThanOrEqual(8);
    });
    test('a building levels a crater that nobody sees, and blood can be switched off there', () => {
        const { grid, look } = createBattlefield(96, 4);
        look(2.5 * TILE, 2.5 * TILE);
        grid.dig(2.5 * TILE, 2.5 * TILE, 200, 60);
        grid.spill(Fluid.Blood, 1.2 * TILE, 1.2 * TILE, 3);
        for (let k = 1; k < 7; k++) {
            look((8 * k + 2) * TILE, 40 * TILE);
            grid.dig((8 * k + 2) * TILE, 40 * TILE, 140, 40);
        }
        expect(grid.memory.has(0)).toBe(true);
        grid.wipeBlood();
        look(2.5 * TILE, 2.5 * TILE);
        expect(grid.bloodAt(1.2 * TILE, 1.2 * TILE)).toBe(0);
        expect(grid.reliefAt(2.5 * TILE, 2.5 * TILE)).toBeLessThan(-30);
        for (let k = 1; k < 7; k++) {
            look((8 * k + 2) * TILE, 60 * TILE);
            grid.dig((8 * k + 2) * TILE, 60 * TILE, 140, 40);
        }
        expect(grid.memory.has(0)).toBe(true);
        grid.level(2, 2);
        look(2.5 * TILE, 2.5 * TILE);
        expect(grid.reliefAt(2.5 * TILE, 2.5 * TILE)).toBeGreaterThan(-6);
    });
});
