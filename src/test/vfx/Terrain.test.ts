import { describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { Fluid } from '@/engine/vfx/core/Terrain';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { MAX_RIM } from '@/engine/vfx/terrain/crater/Digging';
import { MAX_DEPTH } from '@/engine/vfx/terrain/crater/strata';
import { TerrainGrid } from '@/engine/vfx/terrain/TerrainGrid';
import { PAGE, PAGE_SIZE, STRIDE, type TerrainPage } from '@/engine/vfx/terrain/TerrainPage';
import { createBuilding, createMap, type TileSpec } from './fixture';

const CENTER = PAGE_SIZE * 1.5;

function createGrid(spec?: (rx: number, ry: number) => TileSpec, maxPages = 32, theater = TheaterType.Temperate) {
    const world = createMap(16, spec);
    const ground = new GroundModel(world.map, theater);
    const grid = new TerrainGrid(ground, new VfxRandom(7), maxPages);
    ground.relief = (x, z) => grid.reliefAt(x, z);
    const run = (seconds: number) => {
        for (let i = 0; i < seconds / 0.16; i++) {
            grid.update(0.16, 1e6, () => true);
        }
    };
    return { ...world, ground, grid, run };
}
function sum(grid: TerrainGrid, pick: (page: TerrainPage) => Float32Array): number {
    let total = 0;
    for (const page of grid.pages.values()) {
        const field = pick(page);
        for (let row = 1; row <= PAGE; row++) {
            for (let column = 1; column <= PAGE; column++) {
                total += field[column + row * STRIDE];
            }
        }
    }
    return total;
}
function getDeepestWater(grid: TerrainGrid): number {
    return Math.max(...[...grid.pages.values()].map(({ water }) => water.reduce((most, depth) => Math.max(most, depth), 0)));
}
const water = (page: TerrainPage) => page.water;
const blood = (page: TerrainPage) => page.blood;

describe('craters', () => {
    test('have a hollow, a rim and end somewhere', () => {
        const { grid, ground } = createGrid();
        grid.dig(CENTER, CENTER, 128, 48);
        expect(grid.reliefAt(CENTER, CENTER)).toBeLessThan(-44);
        let rim = 0;
        for (let angle = 0; angle < 6.28; angle += 0.1) {
            rim = Math.max(rim, grid.reliefAt(CENTER + Math.cos(angle) * 140, CENTER + Math.sin(angle) * 140));
        }
        expect(rim).toBeGreaterThan(8);
        expect(grid.reliefAt(CENTER + 330, CENTER)).toBeCloseTo(0, 1);
        expect(ground.groundY(CENTER, CENTER)).toBeCloseTo(grid.reliefAt(CENTER, CENTER), 3);
        const slope = { x: 0, y: 0 };
        ground.slope(CENTER + 90, CENTER, slope);
        expect(slope.x).toBeGreaterThan(0.2);
    });

    test('that overlap become one and stay within limits', () => {
        const { grid } = createGrid();
        for (let i = 0; i < 40; i++) {
            grid.dig(CENTER + (i % 5) * 20, CENTER, 128);
        }
        for (const page of grid.pages.values()) {
            for (const value of page.relief) {
                expect(value).toBeGreaterThanOrEqual(-MAX_DEPTH);
                expect(value).toBeLessThanOrEqual(MAX_RIM);
            }
        }
    });

    test('are not dug into water, cliffs and below buildings', () => {
        const { grid, place } = createGrid((rx) => (rx < 6 ? { terrainType: TerrainType.Water } : rx > 9 ? { terrainType: TerrainType.Cliff } : {}));
        place(createBuilding(2), [[7, 7]], true);
        for (const x of [5.5, 7.5, 10.5]) {
            grid.dig(x * 256, 7.5 * 256, 80);
            expect(grid.reliefAt(x * 256, 7.5 * 256)).toBe(0);
        }
        grid.dig(8.5 * 256, 7.5 * 256, 80);
        expect(grid.reliefAt(8.5 * 256, 7.5 * 256)).toBeLessThan(-20);
    });

    test('disappear below a new building', () => {
        const { grid, place } = createGrid();
        grid.dig(CENTER + 128, CENTER + 128, 100);
        const tile = Math.floor((CENTER + 128) / 256);
        place(createBuilding(2), [[tile, tile]], true);
        grid.level(tile, tile);
        expect(grid.reliefAt(CENTER + 128, CENTER + 128)).toBe(0);
    });

    test('know what is built and torn down on their page and right behind its edge', () => {
        const { ground, grid, place } = createGrid();
        const reread = () => {
            const fresh = new TerrainGrid(ground, new VfxRandom(1), 8);
            fresh.dig(6 * 256, 6 * 256, 120);
            return [...fresh.pages.values()][0].bed;
        };
        grid.dig(6 * 256, 6 * 256, 120);
        const page = grid.pageAt(6 * 256, 6 * 256)!;
        const open = page.bed.slice();
        const wall = createBuilding(1);
        for (const [tile, exists] of [[[5, 5], true], [[8, 6], true], [[5, 5], false], [[8, 6], false]] as [[number, number], boolean][]) {
            place(wall, [tile], exists);
            grid.update(0.01, 0, () => true);
            expect(page.bed).toEqual(reread());
        }
        expect(page.bed).toEqual(open);
    });
});

describe('water', () => {
    test('is neither lost nor created while it runs', () => {
        const { grid, run } = createGrid();
        grid.dig(CENTER, CENTER, 200, 60);
        for (let i = 0; i < 12; i++) {
            grid.spill(Fluid.Water, CENTER + Math.cos(i) * 90, CENTER + Math.sin(i) * 90, 3);
        }
        const before = sum(grid, water);
        run(2);
        const evaporated = 2.1 * 0.07 * 500;
        expect(sum(grid, water)).toBeLessThanOrEqual(before + 0.01);
        expect(sum(grid, water)).toBeGreaterThan(before - evaporated);
    });

    test('gathers at the bottom of a crater and becomes level', () => {
        const { grid, run } = createGrid();
        grid.dig(CENTER, CENTER, 160, 60);
        grid.spill(Fluid.Water, CENTER + 100, CENTER, 15);
        run(20);
        expect(grid.waterAt(CENTER, CENTER)).toBeGreaterThan(3);
        const surface = (x: number, z: number) => grid.reliefAt(x, z) + grid.waterAt(x, z);
        const middle = surface(CENTER, CENTER);
        for (const [dx, dz] of [[24, 0], [-24, 0], [0, 24], [0, -24]]) {
            if (grid.waterAt(CENTER + dx, CENTER + dz) > 1) {
                expect(Math.abs(surface(CENTER + dx, CENTER + dz) - middle)).toBeLessThan(1);
            }
        }
        expect(grid.waterAt(CENTER + 130, CENTER)).toBe(0);
    });

    test('fills a crater while it rains, never rises above the rim and dries up later', () => {
        const { grid, run } = createGrid();
        grid.dig(CENTER, CENTER, 128, 42);
        grid.climate.rain = 1;
        grid.climate.wetness = 1;
        grid.wake();
        const levels: number[] = [];
        for (let i = 0; i < 8; i++) {
            run(20);
            levels.push(grid.waterAt(CENTER, CENTER));
        }
        expect(levels[0]).toBeGreaterThan(3);
        for (let i = 1; i < levels.length; i++) {
            expect(levels[i]).toBeGreaterThanOrEqual(levels[i - 1] - 0.5);
        }
        const top = grid.reliefAt(CENTER, CENTER) + levels[7];
        expect(top).toBeLessThan(8);
        grid.climate.rain = 0;
        grid.climate.wetness = 0;
        run(900);
        expect(grid.waterAt(CENTER, CENTER)).toBeCloseTo(0, 1);
        expect(grid.reliefAt(CENTER, CENTER)).toBeLessThan(-35);
    });

    test('runs down a slope into a crater at its foot', () => {
        // Ramp type 1 rises towards larger x.
        const { grid, run } = createGrid((rx) => (rx === 6 ? { rampType: 1 } : rx > 6 ? { z: 1 } : {}));
        grid.dig(5.4 * 256, 6.5 * 256, 110, 40);
        grid.climate.rain = 0.2;
        for (let i = 0; i < 20; i++) {
            grid.spill(Fluid.Water, 6.6 * 256, 6.5 * 256, 3);
            run(1);
        }
        // How much one holds depends on its shape, and no two are the same.
        expect(grid.waterAt(5.4 * 256, 6.5 * 256)).toBeGreaterThan(3);
    });

    test('from a lake floods a crater at its shore', () => {
        const { grid, run } = createGrid((rx) => (rx < 6 ? { terrainType: TerrainType.Water } : {}));
        for (let i = 0; i < 6; i++) {
            grid.dig(6 * 256 + 90, 6.5 * 256, 128, 42);
        }
        run(20);
        expect(grid.waterAt(6 * 256 + 90, 6.5 * 256)).toBeGreaterThan(50);
        run(60);
        // The lake lies a little lower than the land.
        const surface = grid.reliefAt(6 * 256 + 90, 6.5 * 256) + grid.waterAt(6 * 256 + 90, 6.5 * 256);
        expect(surface).toBeLessThan(-5);
        expect(surface).toBeGreaterThan(-9);
    });
});

describe('snow', () => {
    test('fills a crater, melts to water and leaves the crater', () => {
        const { grid, run } = createGrid();
        grid.dig(CENTER, CENTER, 128, 42);
        Object.assign(grid.climate, { snowfall: 1, snow: 1, frozen: true });
        grid.wake();
        run(120);
        const filled = grid.reliefAt(CENTER, CENTER);
        expect(filled).toBeGreaterThan(-30);
        expect(grid.snowAt(CENTER, CENTER)).toBeGreaterThan(0.8);
        expect(grid.waterAt(CENTER, CENTER)).toBe(0);
        Object.assign(grid.climate, { snowfall: 0, snow: 0, frozen: false });
        grid.wake();
        run(30);
        expect(getDeepestWater(grid)).toBeGreaterThan(1);
        run(1500);
        expect(grid.reliefAt(CENTER, CENTER)).toBeLessThan(-35);
        expect(grid.waterAt(CENTER, CENTER)).toBe(0);
    });

    test('closes over tracks again', () => {
        const { grid, run } = createGrid(undefined, 32, TheaterType.Snow);
        Object.assign(grid.climate, { snow: 1, frozen: true });
        grid.press(CENTER, CENTER, 1, 0, 60, 16, 1);
        expect(grid.reliefAt(CENTER, CENTER)).toBeLessThan(-3);
        const once = grid.snowAt(CENTER, CENTER);
        expect(once).toBeLessThan(0.9);
        for (let i = 0; i < 4; i++) {
            grid.press(CENTER, CENTER, 1, 0, 60, 16, 1);
        }
        expect(grid.snowAt(CENTER, CENTER)).toBeLessThan(once * 0.5);
        grid.climate.snowfall = 1;
        grid.wake();
        run(200);
        expect(grid.snowAt(CENTER, CENTER)).toBeGreaterThan(0.95);
        expect(grid.reliefAt(CENTER, CENTER)).toBeGreaterThan(-1);
    });
});

describe('blood', () => {
    test('spreads to a pool, dries to a stain and disappears after minutes', () => {
        const { grid, run } = createGrid();
        grid.spill(Fluid.Blood, CENTER, CENTER, 1);
        const fresh = sum(grid, blood);
        run(4);
        const page = [...grid.pages.values()][0];
        const pool = [...page.blood].filter((value) => value > 0.05).length;
        expect(pool).toBeGreaterThan(30);
        expect(pool).toBeLessThan(110);
        expect(sum(grid, blood)).toBeGreaterThan(fresh * 0.6);
        expect(grid.bloodAt(CENTER, CENTER)).toBeGreaterThan(0.15);
        run(120);
        expect(sum(grid, blood)).toBe(0);
        expect(sum(grid, (p) => p.stain)).toBeGreaterThan(5);
        run(3000);
        expect(grid.pages.size).toBe(0);
    });

    test('runs into a crater next to it', () => {
        const { grid, run } = createGrid();
        grid.dig(CENTER, CENTER, 128, 48);
        const bottom = () => {
            let total = 0;
            for (let dz = -40; dz <= 40; dz += 16) {
                for (let dx = -40; dx <= 40; dx += 16) {
                    total += grid.bloodAt(CENTER + dx, CENTER + dz);
                }
            }
            return total;
        };
        for (let i = 0; i < 4; i++) {
            grid.spill(Fluid.Blood, CENTER + 95, CENTER, 1);
        }
        const before = bottom();
        run(6);
        expect(bottom()).toBeGreaterThan(before + 2);
    });

    test('swims in the water of a crater', () => {
        const { grid, run } = createGrid();
        grid.dig(CENTER, CENTER, 128, 42);
        grid.spill(Fluid.Water, CENTER, CENTER, 60);
        run(8);
        grid.spill(Fluid.Blood, CENTER, CENTER, 1.5);
        const start = grid.bloodAt(CENTER, CENTER);
        run(20);
        expect(grid.bloodAt(CENTER, CENTER)).toBeLessThan(start * 0.7);
        expect(grid.bloodAt(CENTER, CENTER)).toBeGreaterThan(0.02);
        expect(grid.bloodAt(CENTER + 60, CENTER)).toBeGreaterThan(0.02);
    });

    test('is gone at once when the player switches it off, also what dried or lies below snow', () => {
        const { grid, run } = createGrid();
        grid.spill(Fluid.Blood, CENTER, CENTER, 2);
        run(60);
        grid.spill(Fluid.Blood, CENTER, CENTER, 1);
        grid.climate.snow = 1;
        run(5);
        grid.wipeBlood();
        run(5);
        expect(sum(grid, (p) => p.blood) + sum(grid, (p) => p.stain) + sum(grid, (p) => p.redSnow) + sum(grid, (p) => p.buried)).toBe(0);
    });

    test('is washed away faster by rain', () => {
        const wet = createGrid();
        const dry = createGrid();
        for (const { grid, run } of [wet, dry]) {
            grid.climate.rain = grid === wet.grid ? 1 : 0;
            grid.spill(Fluid.Blood, CENTER, CENTER, 1);
            run(60);
        }
        const left = (grid: TerrainGrid) => sum(grid, blood) + sum(grid, (page) => page.stain);
        expect(left(wet.grid)).toBeLessThan(left(dry.grid) * 0.4);
    });
});

describe('blood, water and snow together', () => {
    const redSnow = (page: TerrainPage) => page.redSnow;
    test('blood colours the snow it falls on and spreads in it', () => {
        const { grid, run } = createGrid(undefined, 32, TheaterType.Snow);
        Object.assign(grid.climate, { snow: 1, frozen: true });
        grid.spill(Fluid.Blood, CENTER, CENTER, 1);
        run(1);
        expect(sum(grid, redSnow)).toBeGreaterThan(1);
        expect(sum(grid, blood)).toBeGreaterThan(5);
        run(20);
        expect(sum(grid, blood)).toBeLessThan(1);
        expect(sum(grid, redSnow)).toBeGreaterThan(12);
        const page = [...grid.pages.values()][0];
        expect(page.redSnow.filter((value) => value > 0.05).length).toBeGreaterThan(30);
        expect(grid.snowAt(CENTER, CENTER)).toBeLessThan(0.95);
    });

    test('new snow hides it, and it comes back as red water when the snow melts', () => {
        const { grid, run } = createGrid();
        Object.assign(grid.climate, { snow: 1, frozen: true });
        grid.dig(CENTER + 200, CENTER, 100, 30);
        for (let i = 0; i < 3; i++) {
            grid.spill(Fluid.Blood, CENTER + 200, CENTER, 1);
        }
        grid.climate.snowfall = 0.8;
        grid.wake();
        run(240);
        const hidden = sum(grid, (page) => page.buried);
        expect(sum(grid, redSnow)).toBeLessThan(hidden * 0.1);
        expect(hidden).toBeGreaterThan(20);
        Object.assign(grid.climate, { snowfall: 0, snow: 0.2, frozen: false, wetness: 0.6 });
        grid.wake();
        run(60);
        expect(sum(grid, blood)).toBeGreaterThan(8);
        expect(grid.waterAt(CENTER + 200, CENTER)).toBeGreaterThan(1);
        expect(grid.bloodAt(CENTER + 200, CENTER)).toBeGreaterThan(0.05);
    });

    test('blood spreads in a puddle on flat ground', () => {
        const { grid, run } = createGrid(() => ({ terrainType: TerrainType.Dirt }));
        grid.climate.wetness = 1;
        let place = { x: 0, z: 0, depth: 0 };
        for (let z = 300; z < 3700; z += 32) {
            for (let x = 300; x < 3700; x += 32) {
                const depth = grid.waterAt(x, z);
                place = depth > place.depth ? { x, z, depth } : place;
            }
        }
        expect(place.depth).toBeGreaterThan(5);
        const reach = (inPuddle: boolean) => {
            grid.climate.wetness = inPuddle ? 1 : 0;
            grid.spill(Fluid.Blood, place.x, place.z, 1);
            run(12);
            const cells = [...grid.pages.values()].reduce((count, page) => count + page.blood.filter((value) => value > 0.02).length, 0);
            [...grid.pages.values()].forEach((page) => page.fields.forEach((field) => field.fill(field === page.cover ? 1 : 0)));
            return cells;
        };
        const dry = reach(false);
        expect(reach(true)).toBeGreaterThan(dry * 1.3);
    });

    test('dried blood dissolves again when water stands on it', () => {
        const { grid, run } = createGrid();
        grid.dig(CENTER, CENTER, 128, 42);
        grid.spill(Fluid.Blood, CENTER, CENTER, 1);
        run(180);
        // No two holes are the same: some keep a little more of it than others.
        expect(sum(grid, blood)).toBeLessThan(5);
        expect(sum(grid, (page) => page.stain)).toBeGreaterThan(3);
        grid.spill(Fluid.Water, CENTER, CENTER, 30);
        run(15);
        expect(sum(grid, blood)).toBeGreaterThan(0.8);
    });

    test('snow that falls into open water melts and raises it', () => {
        const { grid, run } = createGrid();
        grid.dig(CENTER, CENTER, 128, 42);
        grid.spill(Fluid.Water, CENTER, CENTER, 30);
        run(8);
        const before = sum(grid, water);
        grid.climate.snowfall = 1;
        grid.wake();
        run(10);
        expect(sum(grid, water)).toBeGreaterThan(before);
        expect(grid.snowAt(CENTER, CENTER)).toBe(0);
    });
});

describe('tracks', () => {
    test('are deep in mud, faint on dry grass, invisible on a road and grow over', () => {
        const { grid, run } = createGrid((rx) => (rx >= 8 ? { terrainType: TerrainType.Pavement } : {}));
        grid.press(CENTER, CENTER, 1, 0, 60, 16, 1);
        const dry = grid.reliefAt(CENTER, CENTER);
        grid.climate.wetness = 1;
        grid.press(CENTER, CENTER + 200, 1, 0, 60, 16, 1);
        const mud = grid.reliefAt(CENTER, CENTER + 200);
        grid.press(8.5 * 256, CENTER, 1, 0, 60, 16, 1);
        expect(dry).toBeLessThan(-0.3);
        expect(mud).toBeLessThan(dry * 2);
        expect(grid.reliefAt(8.5 * 256, CENTER)).toBe(0);
        grid.climate.wetness = 0;
        // The groove stays as a shallow trace while the grass closes above it.
        run(500);
        expect(grid.reliefAt(CENTER, CENTER + 200)).toBeLessThan(-0.1);
        expect(grid.reliefAt(CENTER, CENTER + 200)).toBeGreaterThan(mud * 0.4);
        run(900);
        expect(grid.reliefAt(CENTER, CENTER + 200)).toBeGreaterThan(-0.1);
    });

    test('neither fill a crater nor dig through its bottom', () => {
        const { grid } = createGrid();
        grid.dig(CENTER, CENTER, 128, 48);
        const before = grid.reliefAt(CENTER, CENTER);
        for (let i = 0; i < 50; i++) {
            grid.press(CENTER, CENTER, 1, 0, 60, 16, 1);
        }
        expect(before - grid.reliefAt(CENTER, CENTER)).toBeWithin(1, 12);
    });
});

describe('pages', () => {
    test('have no seam: liquids cross the border and both sides agree', () => {
        const { grid, run } = createGrid();
        const edge = PAGE_SIZE * 2;
        grid.dig(edge, CENTER, 128, 48);
        grid.spill(Fluid.Water, edge - 60, CENTER, 40);
        run(20);
        expect(grid.waterAt(edge + 30, CENTER)).toBeGreaterThan(2);
        for (let offset = -100; offset < 100; offset += 20) {
            const left = grid.reliefAt(edge - 0.01, CENTER + offset) + grid.waterAt(edge - 0.01, CENTER + offset);
            const right = grid.reliefAt(edge + 0.01, CENTER + offset) + grid.waterAt(edge + 0.01, CENTER + offset);
            for (const page of grid.pages.values()) {
                grid.pullBorder(page);
            }
            expect(Math.abs(left - right)).toBeLessThan(1.5);
        }
    });

    test('lose nothing at the edge to a page that does not exist yet', () => {
        const { grid, run } = createGrid(undefined, 32, TheaterType.Snow);
        Object.assign(grid.climate, { snow: 1, frozen: true });
        const total = () => sum(grid, blood) + sum(grid, (page) => page.redSnow) + sum(grid, (page) => page.stain) / 1.8;
        for (let i = 0; i < 6; i++) {
            grid.spill(Fluid.Blood, PAGE_SIZE + 30, PAGE_SIZE + 30, 1);
        }
        const before = total();
        run(20);
        expect(total()).toBeGreaterThan(before * 0.95);
        expect(total()).toBeLessThanOrEqual(before + 0.01);
    });

    test('are limited, and craters stay longer than tracks', () => {
        const { grid } = createGrid(undefined, 4);
        const removed: string[] = [];
        grid.onPage = (page, exists) => void (exists || removed.push(`${page.px},${page.pz}`));
        const at = (page: number) => (page + 0.5) * PAGE_SIZE;
        grid.dig(at(0), at(0), 100);
        grid.time = 10;
        for (const [px, pz] of [[1, 0], [2, 0], [3, 0], [0, 1], [1, 1]]) {
            grid.press(at(px), at(pz), 1, 0, 40, 16, 1);
            grid.time += 10;
        }
        expect(grid.pages.size).toBe(4);
        expect(removed).toEqual(['1,0', '2,0']);
        expect(new Set([...grid.pages.values()].map(({ slot }) => slot)).size).toBe(4);
    });

    test('glow after a shell, but not where somebody has dug with his hands', () => {
        const hottest = (isCool: boolean) => {
            const { grid } = createGrid();
            grid.dig(600, 600, 60, 12);
            isCool && grid.cool(600, 600, 60);
            return Math.max(...[...grid.pages.values()].map(({ stir }) => Math.max(...stir)));
        };
        expect(hottest(false)).toBe(1);
        // See `embers`: from 0.29 on they can be seen.
        expect(hottest(true)).toBe(0.25);
    });
    test('survive calls outside the map and strange numbers', () => {
        const { grid, run } = createGrid();
        for (const [x, z] of [[-500, 100], [1e7, 100], [100, -1e6], [4096, 4096], [NaN, 100], [100, Infinity]]) {
            grid.dig(x, z, 128);
            grid.scorch(x, z, 128, 1);
            grid.spill(Fluid.Blood, x, z, 1);
            grid.press(x, z, 1, 0, 60, 16, 1);
            expect(grid.reliefAt(x, z)).toBe(0);
            expect(grid.waterAt(x, z)).toBe(0);
            expect(grid.bloodAt(x, z)).toBe(0);
        }
        run(2);
        grid.dig(0, 0, 128);
        grid.dig(16 * 256 - 1, 16 * 256 - 1, 128);
        grid.climate.rain = 1;
        grid.climate.wetness = 1;
        run(30);
        for (const page of grid.pages.values()) {
            for (const field of page.fields) {
                expect(field.every((value) => Number.isFinite(value))).toBe(true);
            }
        }
    });
});

describe('puddles', () => {
    test('cover part of flat ground after long rain, none of a ramp or of sand', () => {
        const { grid, ground } = createGrid((rx, ry) => (rx === 3 ? { rampType: 1 } : ry === 3 ? { terrainType: TerrainType.Shore } : {}));
        const share = (match: (rx: number, ry: number) => boolean) => {
            let wet = 0;
            let all = 0;
            for (let z = 8; z < 16 * 256; z += 16) {
                for (let x = 8; x < 16 * 256; x += 16) {
                    if (match(x >> 8, z >> 8)) {
                        all++;
                        wet += grid.waterAt(x, z) > 0 ? 1 : 0;
                    }
                }
            }
            return wet / all;
        };
        grid.climate.wetness = 0.3;
        expect(share(() => true)).toBe(0);
        grid.climate.wetness = 1;
        expect(share((rx, ry) => rx !== 3 && ry !== 3)).toBeGreaterThan(0.08);
        expect(share((rx, ry) => rx !== 3 && ry !== 3)).toBeLessThan(0.35);
        expect(share((rx) => rx === 3)).toBe(0);
        expect(share((rx, ry) => ry === 3 && rx !== 3)).toBe(0);
        expect(ground.isRamp(3)).toBe(true);
    });
});
