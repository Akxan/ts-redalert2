import { describe, expect, spyOn, test } from 'bun:test';
import { MOST_RELIEF, RoadShape } from '@/engine/vfx/breach/road/roadShape';
import { RoadBed } from '@/engine/vfx/breach/road/RoadBed';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { Sidestep } from '@/engine/vfx/motion/Sidestep';
import { TerrainGrid } from '@/engine/vfx/terrain/TerrainGrid';
import { PAGE, STRIDE, type TerrainPage } from '@/engine/vfx/terrain/TerrainPage';
import type { TerrainBreachEvent } from '@/game/event/TerrainBreachEvent';
import { createCliff } from './brokenCliff';
const TILE = 256, FRAME = 1 / 30, SHELL = 105;
/** The cliff with the pages of the terrain on it. */
function createScene({ pages = 64, sees = () => true, edge = 18 }: { pages?: number; sees?: () => boolean; edge?: number } = {}) {
    const cliff = createCliff(40, (_rx, ry) => ry < edge), { ground, plan, cuts } = cliff, breach = { cuts, excavation: { plan } } as any;
    const grid = new TerrainGrid(ground, new VfxRandom(7), pages);
    grid.isNear = sees;
    const join = () => (grid.road = new RoadBed(grid, ground, breach));
    const road = join();
    const wait = (seconds: number) => {
        for (let t = 0; t < seconds; t += FRAME) {
            grid.update(FRAME, 40000, sees);
            grid.recall();
        }
    };
    const show = ({ cells, cause }: TerrainBreachEvent) => road.move(cells.map(({ tile: { rx, ry } }) => rx + ry * ground.width), cause);
    return { ...cliff, breach, grid, road, join, wait, show };
}
/** Levels of the relief on a net over some cells of the map. */
function survey(grid: TerrainGrid, left: number, top: number, right: number, bottom: number): number[] {
    const levels: number[] = [];
    for (let z = top * TILE + 8; z < bottom * TILE; z += 16) {
        for (let x = left * TILE + 8; x < right * TILE; x += 16) {
            levels.push(grid.reliefAt(x, z));
        }
    }
    return levels;
}
const middle = (cell: number) => (cell + 0.5) * TILE;
describe('the floor of broken ground', () => {
    test('is uneven, but nobody on it stands higher or lower than 60 cm beside the level of the match', () => {
        const { grid, fall, show, wait, crush, cuts } = createScene();
        show(fall(20));
        wait(3);
        for (let step = 0; step < 4; step++) {
            const levels = survey(grid, 19, 14, 22, 20), mean = levels.reduce((a, b) => a + b, 0) / levels.length;
            expect(Math.max(...levels.map(Math.abs))).toBeLessThanOrEqual(MOST_RELIEF + 3);
            expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(25);
            expect(Math.sqrt(levels.reduce((sum, level) => sum + (level - mean) ** 2, 0) / levels.length)).toBeGreaterThan(5);
            show(crush(cuts[0]));
            wait(3);
        }
    });
    test('leaves the meadow alone a few cells away', () => {
        const { grid, fall, show, wait } = createScene();
        show(fall(20));
        wait(3);
        expect(survey(grid, 4, 4, 14, 30).every((level) => level === 0)).toBe(true);
        expect(survey(grid, 27, 4, 34, 30).every((level) => level === 0)).toBe(true);
    });
    test('comes step by step with the land, not in one frame', () => {
        const { grid, fall, show, wait } = createScene();
        show(fall(20));
        wait(0.1);
        expect(survey(grid, 19, 14, 22, 20).every((level) => level === 0)).toBe(true);
        let before = survey(grid, 19, 14, 22, 20), most = 0;
        for (let i = 0; i < 60; i++) {
            wait(FRAME / 2);
            const now = survey(grid, 19, 14, 22, 20);
            most = Math.max(most, ...now.map((level, n) => Math.abs(level - before[n])));
            before = now;
        }
        expect(most).toBeGreaterThan(0);
        expect(most).toBeLessThan(14);
    });
    test('is there soon on a slow computer, too, with the meadow around it', () => {
        const { grid, road, fall, show } = createScene(), start = performance.now();
        let calls = 0, seconds = 0;
        // Every cell of the map takes a millisecond.
        const clock = spyOn(performance, 'now').mockImplementation(() => start + ++calls);
        try {
            show(fall(20));
            for (; (road as any).moves.size && seconds < 30; seconds += 1 / 15) {
                grid.update(1 / 15, 40000, () => true);
            }
        }
        finally {
            clock.mockRestore();
        }
        expect(seconds).toBeLessThan(3.5);
    });
    test('is the same for whoever joins later', () => {
        const first = createScene(), late = createScene();
        first.show(first.fall(20));
        first.wait(3);
        first.show(first.crush(first.cuts[0]));
        first.wait(3);
        late.fall(20);
        late.crush(late.cuts[0]);
        late.join();
        late.wait(3);
        const own = survey(first.grid, 14, 10, 27, 24), other = survey(late.grid, 14, 10, 27, 24);
        // Two centimetres: what has crumbled a little since then.
        expect(Math.max(...own.map((level, i) => Math.abs(level - other[i])))).toBeLessThan(1);
        expect(own.some((level) => level < -10)).toBe(true);
    });
    test('a page that has been given up comes back as it was', () => {
        let isSeen = true;
        const { grid, fall, show, wait } = createScene({ pages: 40, sees: () => isSeen });
        show(fall(20));
        wait(3);
        grid.dig(middle(20), middle(17), SHELL);
        wait(4);
        const before = survey(grid, 17, 13, 24, 21);
        isSeen = false;
        while ((grid as any).giveUp(true));
        expect(grid.pages.size).toBe(0);
        wait(1);
        expect(grid.pages.size).toBe(0);
        isSeen = true;
        wait(3);
        const after = survey(grid, 17, 13, 24, 21);
        expect(Math.max(...before.map((level, i) => Math.abs(level - after[i])))).toBeLessThan(2);
        expect(Math.min(...before)).toBeLessThan(-MOST_RELIEF);
        const { rubble } = grid.pageAt(middle(20), middle(17))!;
        expect(rubble!.some((share) => share > 0.5)).toBe(true);
    });
});
describe('holes in broken ground', () => {
    test('are there from the very shells that have brought the rock down', () => {
        const [quiet, shelled] = [false, true].map((isShelled) => {
            const scene = createScene();
            scene.grid.dig(middle(20), middle(18), SHELL);
            scene.wait(isShelled ? 0.1 : 5);
            scene.show(scene.fall(20));
            scene.wait(3);
            return Math.min(...survey(scene.grid, 19, 17, 22, 20));
        });
        expect(shelled).toBeLessThan(-20);
        expect(shelled).toBeLessThan(quiet);
    });
    test('get deeper and wider with every hit, but not without end', () => {
        const { grid, fall, show, wait } = createScene();
        show(fall(20));
        wait(3);
        const lie = survey(grid, 18, 13, 23, 20), dug = [0, 0, 0, 0, 0, 0].map(() => {
            grid.dig(middle(20), middle(17), SHELL);
            wait(1);
            const holes = survey(grid, 18, 13, 23, 20).map((level, i) => lie[i] - level);
            return { deep: Math.max(...holes), wide: holes.filter((depth) => depth > 12).length };
        });
        expect(dug[0].deep).toBeGreaterThan(18);
        expect(dug[2].deep).toBeGreaterThan(dug[0].deep);
        expect(dug[2].wide).toBeGreaterThan(dug[0].wide * 1.15);
        expect(dug[5].wide).toBeGreaterThanOrEqual(dug[2].wide);
        expect(dug[5].deep).toBeLessThan(190);
        expect(RoadShape.limit(-1000)).toBeGreaterThan(-119);
    });
    test('stay when the ground moves on, only shallower', () => {
        const { grid, fall, show, wait, crush, cuts } = createScene();
        show(fall(20));
        wait(3);
        const lie = grid.reliefAt(middle(20), middle(16));
        for (let i = 0; i < 4; i++) {
            grid.dig(middle(20), middle(16), SHELL);
            wait(1);
        }
        const hole = Math.min(...survey(grid, 19, 15, 22, 18));
        show(crush(cuts[0]));
        wait(3);
        const left = Math.min(...survey(grid, 19, 15, 22, 18));
        expect(hole).toBeLessThan(lie - 20);
        expect(left).toBeGreaterThan(hole);
        expect(left).toBeLessThan(-MOST_RELIEF - 4);
    });
});
describe('what else happens on broken ground', () => {
    /** The page around a cell of the map and the numbers of the 16 by 16 places on it. */
    const placesOf = (grid: TerrainGrid, rx: number, ry: number) => {
        const page = grid.pageAt(middle(rx), middle(ry))!, places: number[] = [];
        for (let k = 0; k < 256; k++) {
            places.push((rx % 4) * 16 + (k % 16) + 1 + ((ry % 4) * 16 + (k >> 4) + 1) * 66);
        }
        return { page, places };
    };
    test('tracks press ruts into it, but the bars of many tanks dig no row of holes', () => {
        const { grid, fall, show, wait } = createScene();
        show(fall(20));
        wait(3);
        const along = () => Array.from({ length: 40 }, (_, i) => grid.reliefAt(middle(20), 16 * TILE + i * 8)), lie = along();
        for (let tank = 0; tank < 4; tank++) {
            for (let mark = 0; mark < 20; mark++) {
                grid.press(middle(20), 15.8 * TILE + mark * 24, 0, 1, mark & 1 ? 10 : 25, 14, mark & 1 ? 1.35 : 0.5);
            }
        }
        const deep = along().map((level, i) => lie[i] - level);
        expect(Math.max(...deep)).toBeGreaterThan(3);
        expect(Math.max(...deep)).toBeLessThan(22);
    });
    test('fire leaves little soot on bare rock, and stones stay in a hole that many shells have hit', () => {
        const { grid, fall, show, wait } = createScene();
        show(fall(20));
        wait(3);
        for (let i = 0; i < 8; i++) {
            grid.dig(middle(20), middle(17), SHELL);
            grid.scorch(middle(20), middle(17), 200, 1);
            wait(0.5);
        }
        const { page, places } = placesOf(grid, 20, 17);
        expect(Math.max(...places.map((i) => page.soot[i]))).toBeLessThan(0.6);
        expect(places.reduce((sum, i) => sum + page.rubble![i], 0) / places.length).toBeGreaterThan(0.3);
    });
    test('the dust ends before the last page that has any, so that no border of a page is seen', () => {
        for (const edge of [18, 19, 20, 21]) {
            const { grid, fall, show, wait } = createScene({ edge }), pages = new Set<TerrainPage>();
            show(fall(18, edge - 1));
            wait(3);
            const { width, height } = grid['ground'];
            for (let ry = 0; ry < height; ry++) {
                for (let column = 0; column < width; column++) {
                    const page = grid.pageAt(middle(column), middle(ry));
                    page && grid.isInside(page, middle(column), middle(ry)) && pages.add(page);
                }
            }
            let most = 0, borders = 0;
            for (const page of pages) {
                for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    const isOpen = [...pages].some(({ px, pz }) => px === page.px + dx && pz === page.pz + dz);
                    if (!page.dust || isOpen) {
                        continue;
                    }
                    borders++;
                    for (let k = 1; k <= PAGE; k++) {
                        const column = dx > 0 ? PAGE : dx < 0 ? 1 : k, row = dz > 0 ? PAGE : dz < 0 ? 1 : k;
                        most = Math.max(most, page.dust[column + row * STRIDE]);
                    }
                }
            }
            expect(borders).toBeGreaterThan(3);
            expect(most).toBeLessThan(0.05);
        }
    });
    test('the meadow beside it gets dusty, less and less further away', () => {
        const { grid, fall, show, wait } = createScene();
        show(fall(20));
        wait(3);
        const dusts = [22, 23, 26].map((rx) => {
            const { page, places } = placesOf(grid, rx, 16);
            return places.reduce((sum, i) => sum + (page.dust?.[i] ?? 0), 0) / places.length;
        });
        expect(dusts[0]).toBeGreaterThan(0.2);
        expect(dusts[1]).toBeLessThan(dusts[0]);
        expect(dusts[2]).toBeLessThan(0.02);
    });
});
describe('people on foot', () => {
    /** Walks along x over a hole at 0, 0. */
    const walk = (wide: number, offset: number, deep: number) => {
        const step = new Sidestep(), aside: number[] = [];
        const ground = { reliefAt: (x: number, z: number) => -deep * Math.max(0, 1 - (Math.hypot(x, z - offset) / wide) ** 2) };
        for (let x = -300; x < 500; x += 4) {
            step.update(ground, x, 0, FRAME);
            aside.push(step.z);
        }
        return aside;
    };
    test('go around the deepest part of a hole and come back to their way', () => {
        const right = walk(90, -20, 60), left = walk(90, 20, 60);
        expect(Math.max(...right)).toBeGreaterThan(15);
        expect(Math.min(...left)).toBeLessThan(-15);
        expect(Math.abs(right[right.length - 1])).toBeLessThan(1);
        expect(Math.max(...right.map((at, i) => (i ? Math.abs(at - right[i - 1]) : 0)))).toBeLessThan(5);
    });
    test('do not mind shallow ones', () => {
        expect(walk(90, 20, 10).every((at) => at === 0)).toBe(true);
    });
});
