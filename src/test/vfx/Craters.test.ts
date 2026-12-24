import { describe, expect, mock, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel, Paving, Surface } from '@/engine/vfx/core/GroundModel';
import { Fluid } from '@/engine/vfx/core/Terrain';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { createOutline, createRays } from '@/engine/vfx/terrain/crater/outline';
import { Patch } from '@/engine/vfx/terrain/crater/Patch';
import { getDrying } from '@/engine/vfx/terrain/crater/pitFlow';
import { HIGHEST_WAVE } from '@/engine/vfx/terrain/crater/PoolWaves';
import { Layer, layerAt, MATERIALS, MAX_DEPTH, STRATA } from '@/engine/vfx/terrain/crater/strata';
import { TerrainGrid } from '@/engine/vfx/terrain/TerrainGrid';
import { Bed, CELL, PAGE, PAGE_SIZE, STRIDE, type TerrainPage } from '@/engine/vfx/terrain/TerrainPage';
import { createMap, type TileSpec } from './fixture';

const CENTER = PAGE_SIZE * 1.5;
/** Radius of a tank shell. */
const SHELL = 128;

function createGrid(spec?: (rx: number, ry: number) => TileSpec) {
    const { map } = createMap(16, spec);
    const ground = new GroundModel(map, TheaterType.Temperate);
    const grid = new TerrainGrid(ground, new VfxRandom(11), 32);
    ground.relief = (x, z) => grid.reliefAt(x, z);
    const run = (seconds: number) => {
        for (let i = 0; i < seconds / 0.16; i++) {
            grid.update(0.16, 1e6, () => true);
        }
    };
    /** Hits close to each other, with time for the walls to slide. */
    const shell = (hits: number, x = CENTER, z = CENTER, radius = SHELL, depth = 42) => {
        for (let i = 0; i < hits; i++) {
            grid.dig(x + Math.sin(i * 2.4) * 30, z + Math.cos(i * 2.4) * 30, radius, depth);
            run(0.7);
        }
    };
    return { ground, grid, run, shell };
}
function forCells(grid: TerrainGrid, visit: (page: TerrainPage, i: number) => void): void {
    for (const page of grid.pages.values()) {
        for (let row = 1; row <= PAGE; row++) {
            for (let column = 1; column <= PAGE; column++) {
                visit(page, column + row * STRIDE);
            }
        }
    }
}
function sum(grid: TerrainGrid, pick: (page: TerrainPage) => Float32Array): number {
    let total = 0;
    forCells(grid, (page, i) => (total += pick(page)[i]));
    return total;
}
function getDeepest(grid: TerrainGrid): number {
    let deepest = 0;
    forCells(grid, (page, i) => (deepest = Math.max(deepest, -page.relief[i])));
    return deepest;
}
/** Cells that are lower than untouched ground. */
function getArea(grid: TerrainGrid): number {
    let area = 0;
    forCells(grid, (page, i) => (area += page.relief[i] < -8 ? 1 : 0));
    return area;
}
/** Greatest rise from one cell to the next, away from the edges of the pages. */
function getSteepest(grid: TerrainGrid): number {
    let steepest = 0;
    forCells(grid, ({ relief }, i) => {
        if (i % STRIDE < PAGE && i < PAGE * STRIDE) {
            steepest = Math.max(steepest, Math.abs(relief[i] - relief[i + 1]), Math.abs(relief[i] - relief[i + STRIDE]));
        }
    });
    return steepest / CELL;
}

describe('layers of the ground', () => {
    test('follow each other down to the bottom of the deepest crater', () => {
        for (const strata of Object.values(STRATA)) {
            strata.forEach(([layer, until], n) => {
                expect(until).toBeGreaterThan(strata[n - 1]?.[1] ?? 0);
                expect(MATERIALS[layer].stands).toBeGreaterThan(0.5);
            });
            expect(strata[strata.length - 1][1]).toBe(Infinity);
        }
        expect([0, 20, 60, 100, MAX_DEPTH].map((depth) => layerAt(Surface.Grass, depth))).toEqual([Layer.Turf, Layer.Topsoil, Layer.Clay, Layer.Gravel, Layer.Bedrock]);
        expect([0, 20].map((depth) => layerAt(Surface.Hard, depth))).toEqual([Layer.Asphalt, Layer.Hardcore]);
        expect(layerAt(Surface.Snow, 20)).toBe(Layer.FrozenEarth);
    });
});

describe('digging', () => {
    test('goes deeper with every hit, by less and less, and makes the hole wider', () => {
        const depths: number[] = [];
        const areas: number[] = [];
        for (const hits of [1, 2, 4, 8, 16, 32]) {
            const { grid, shell } = createGrid();
            shell(hits);
            depths.push(getDeepest(grid));
            areas.push(getArea(grid));
        }
        for (let n = 1; n < depths.length; n++) {
            expect(depths[n]).toBeGreaterThan(depths[n - 1] + 3);
            expect(areas[n]).toBeGreaterThan(areas[n - 1]);
        }
        expect(depths[0]).toBeGreaterThan(30);
        expect(depths[1] - depths[0]).toBeGreaterThan((depths[5] - depths[4]) / 16);
        expect(depths[5]).toBeGreaterThan(140);
        expect(depths[5]).toBeLessThanOrEqual(MAX_DEPTH);
    });

    test('a grenade never gets as deep as a bomb', () => {
        const small = createGrid();
        small.shell(40, CENTER, CENTER, 50, 9);
        const large = createGrid();
        large.shell(4, CENTER, CENTER, 240, 100);
        expect(getDeepest(small.grid)).toBeLessThan(80);
        expect(getDeepest(large.grid)).toBeGreaterThan(130);
    });

    test('is harder on a road than in soil', () => {
        const [grass, road] = [TerrainType.Clear, TerrainType.Pavement].map((terrainType) => {
            const { grid, shell } = createGrid(() => ({ terrainType }));
            shell(1);
            return getDeepest(grid);
        });
        expect(road).toBeLessThan(grass * 0.85);
    });

    test('leaves the level of the earth that never moved below what lies loose', () => {
        const { grid, shell } = createGrid();
        shell(6);
        let rim = 0;
        forCells(grid, ({ relief, firm, grit }, i) => {
            expect(firm[i]).toBeLessThanOrEqual(Math.max(0, relief[i]) + 1e-3);
            if (relief[i] > 5) {
                rim++;
                expect(firm[i]).toBeGreaterThan(-MAX_DEPTH);
                expect(grit[i]).toBeGreaterThan(0);
            }
        });
        expect(rim).toBeGreaterThan(40);
    });

    test('runs out beside ground that cannot be dug, also hit after hit', () => {
        const { grid, shell } = createGrid((rx) => (rx > 6 ? { terrainType: TerrainType.Cliff } : {}));
        const cliff = 7 * 256;
        shell(12, cliff - 130);
        expect(grid.reliefAt(cliff - 150, CENTER)).toBeLessThan(-80);
        for (let z = CENTER - 200; z < CENTER + 200; z += CELL) {
            expect(grid.reliefAt(cliff - CELL / 2, z)).toBeGreaterThan(-25);
            expect(grid.reliefAt(cliff - 2.5 * CELL, z)).toBeGreaterThan(-62);
        }
    });

    test('stays on its own level of a cliff, and no earth falls over the edge', () => {
        for (const side of [-1, 1]) {
            const { ground, grid, shell } = createGrid((rx) => ({ z: rx < 6 ? 4 : 0 }));
            const x = CENTER + side * 90;
            shell(6, x);
            const height = ground.mapY(x, CENTER);
            expect(getDeepest(grid)).toBeGreaterThan(60);
            forCells(grid, ({ base, relief }, i) => {
                if (Math.abs(base[i] - height) > 200) {
                    expect(relief[i]).toBe(0);
                }
            });
            expect(grid.reliefAt(CENTER + (side * CELL) / 2, CENTER)).toBeGreaterThan(-18);
        }
    });

    test('from another time is cold, flat and overgrown, and at rest without a sound', () => {
        const { grid } = createGrid();
        const fresh = createGrid();
        const heard = mock(() => { });
        grid.slides.onSlide = heard;
        grid.dig(CENTER, CENTER, SHELL, 42, true);
        fresh.shell(1);
        expect([grid.slides.count, heard.mock.calls.length]).toEqual([0, 0]);
        expect(sum(grid, ({ stir }) => stir) + sum(grid, ({ damp }) => damp)).toBe(0);
        expect(sum(grid, ({ soil }) => soil)).toBeLessThan(0.75 * sum(fresh.grid, ({ soil }) => soil));
        expect(getDeepest(grid)).toBeGreaterThan(15);
        expect(getDeepest(grid)).toBeLessThan(0.85 * getDeepest(fresh.grid));
        expect(getSteepest(grid)).toBeLessThan(getSteepest(fresh.grid));
    });

    test('is filled up around a new house, and its water runs off', () => {
        const { grid, run, shell } = createGrid();
        const house = 7 * 256;
        shell(12, house - 30, 6.5 * 256);
        grid.climate.rain = 1;
        run(100);
        grid.climate.rain = 0;
        const places = Array.from({ length: 9 }, (_, i) => house - CELL * (i + 0.5));
        const surface = () => places.map((x) => grid.reliefAt(x, 6.5 * 256) + grid.waterAt(x, 6.5 * 256));
        const before = surface();
        expect(grid.waterAt(places[0], 6.5 * 256)).toBeGreaterThan(20);
        expect(grid.reliefAt(places[0], 6.5 * 256)).toBeLessThan(-60);
        grid.level(7, 6);
        expect(grid.reliefAt(house + CELL, 6.5 * 256)).toBe(0);
        expect(grid.reliefAt(places[0], 6.5 * 256)).toBeGreaterThan(-18);
        expect(grid.reliefAt(places[8], 6.5 * 256)).toBeLessThan(-60);
        surface().forEach((level, i) => expect(level).toBeLessThanOrEqual(Math.max(before[i], grid.reliefAt(places[i], 6.5 * 256)) + 0.01));
    });

    test('does nothing to a deck that lies on the water', () => {
        const { map, place } = createMap(16, (rx) => (rx > 4 && rx < 8 ? { terrainType: TerrainType.Water } : {}));
        const ground = new GroundModel(map, TheaterType.Temperate);
        place({ isBuilding: () => false, isOverlay: () => true, isBridge: () => true, isHighBridge: () => false, rules: {}, art: {} }, [[5, 6], [6, 6], [7, 6]], true);
        const grid = new TerrainGrid(ground, new VfxRandom(5), 32);
        expect(ground.pavingOf(6 + 6 * ground.width)).toBe(Paving.LowBridge);
        expect(ground.pavingOf(4 + 6 * ground.width)).toBe(Paving.None);
        grid.dig(6.5 * 256, 6.5 * 256, 200, 60);
        expect(grid.reliefAt(6.5 * 256, 6.5 * 256)).toBe(0);
        expect(ground.surfaceOf(6 + 6 * ground.width)).toBe(Surface.Hard);
    });

    test('has an outline that closes and stays close to a circle, and throws its earth in lobes that reach further', () => {
        const range = (line: (angle: number) => number) => {
            const factors = Array.from({ length: 200 }, (_, n) => line((n / 100 - 1) * Math.PI));
            return Math.max(...factors) - Math.min(...factors);
        };
        for (let seed = 1; seed < 20; seed++) {
            const outline = createOutline(new VfxRandom(seed), 0.2);
            expect(outline(-Math.PI)).toBeCloseTo(outline(Math.PI), 5);
            expect(range(outline)).toBeGreaterThan(0.05);
            expect(range(outline)).toBeLessThan(0.8);
            const rays = createRays(new VfxRandom(seed), 0.6);
            expect(rays(-Math.PI)).toBeCloseTo(rays(Math.PI), 5);
            expect(range(rays)).toBeGreaterThan(range(outline));
            // No star: far fewer lobes than there are places in the finest wave.
            const around = Array.from({ length: 240 }, (_, n) => rays((n / 120 - 1) * Math.PI)), mean = around.reduce((sum, ray) => sum + ray) / 240;
            expect(around.filter((ray, n) => ray > mean !== around.at(n - 1)! > mean).length / 2).toBeLessThan(14);
        }
    });
});

describe('slides', () => {
    test('end soon, and neither lose nor create earth', () => {
        const { grid } = createGrid();
        const moved: number[] = [];
        grid.slides.onSlide = (_x, _z, amount) => moved.push(amount);
        for (let i = 0; i < 6; i++) {
            grid.dig(CENTER, CENTER, SHELL, 42);
        }
        const before = sum(grid, (page) => page.relief);
        const steep = getSteepest(grid);
        expect(grid.slides.count).toBe(1);
        let seconds = 0;
        while (grid.slides.count && seconds < 3) {
            grid.slides.update(0.05, 1e6);
            seconds += 0.05;
        }
        expect(seconds).toBeLessThan(1);
        expect(moved.length).toBeGreaterThan(2);
        expect(sum(grid, (page) => page.relief)).toBeCloseTo(before, 0);
        expect(getSteepest(grid)).toBeLessThan(steep);
    });

    test('leave steeper walls in soil than in sand, and gentler ones in mud', () => {
        const slope = (terrainType: TerrainType, wetness = 0) => {
            const { grid, shell } = createGrid(() => ({ terrainType }));
            grid.climate.wetness = wetness;
            shell(3);
            return getSteepest(grid);
        };
        const soil = slope(TerrainType.Clear);
        const sand = slope(TerrainType.Shore);
        expect(sand).toBeLessThan(0.95);
        expect(soil).toBeGreaterThan(sand + 0.15);
        expect(soil).toBeLessThan(1.7);
        expect(slope(TerrainType.Clear, 1)).toBeLessThan(soil - 0.1);
    });

    test('take a wall between two craters away once it is shot at', () => {
        const { grid, shell } = createGrid();
        shell(6, CENTER - 150);
        shell(6, CENTER + 150);
        const ridge = grid.reliefAt(CENTER, CENTER);
        expect(ridge).toBeGreaterThan(grid.reliefAt(CENTER - 150, CENTER) + 40);
        shell(6);
        expect(grid.reliefAt(CENTER, CENTER)).toBeLessThan(ridge - 50);
        expect(grid.reliefAt(CENTER, CENTER)).toBeLessThan(grid.reliefAt(CENTER - 150, CENTER) + 25);
    });

    test('are limited, however many places are hit at once', () => {
        const { grid } = createGrid();
        for (let i = 0; i < 60; i++) {
            grid.dig(400 + (i % 8) * 400, 400 + Math.floor(i / 8) * 400, 100, 60);
        }
        expect(grid.slides.count).toBeLessThanOrEqual(12);
        for (let i = 0; i < 400 && grid.slides.count; i++) {
            grid.slides.update(0.05, 3000);
        }
        expect(grid.slides.count).toBe(0);
    });

    test('stop at cliffs and at the edge of the map', () => {
        const { grid } = createGrid((rx) => (rx > 8 ? { terrainType: TerrainType.Cliff } : {}));
        for (let i = 0; i < 5; i++) {
            grid.dig(8.7 * 256, 6.5 * 256, 160, 60);
            grid.dig(10, 10, 160, 60);
            grid.update(0.7, 1e6, () => true);
        }
        forCells(grid, ({ bed, relief }, i) => {
            if (bed[i] >= Bed.Drain) {
                expect(relief[i]).toBe(0);
            }
            expect(Number.isFinite(relief[i])).toBe(true);
        });
    });
});

describe('water in deep craters', () => {
    test('a full one overflows into the next one through the gap in its rim', () => {
        const { grid, run } = createGrid();
        // Two basins with a bank around them that is lower in one place.
        grid.stamp(CENTER, CENTER, 480, (page, i, x, z) => {
            const isBasin = Math.abs(z - CENTER) < 100 && Math.abs(Math.abs(x - CENTER) - 150) < 100;
            const isGap = Math.abs(x - CENTER) < 60 && Math.abs(z - CENTER) < 20;
            page.relief[i] = page.firm[i] = isBasin ? -40 : isGap ? 4 : 25;
            // As a shell leaves it: what wheels have pressed in closes again.
            page.soil[i] = page.grit[i] = 1;
        });
        grid.climate.wetness = 1;
        const next = () => {
            let water = 0;
            forCells(grid, (page, i) => (water += page.relief[i] === -40 && page.px * PAGE + (i % STRIDE) > CENTER / CELL ? page.water[i] : 0));
            return water;
        };
        for (let i = 0; i < 40; i++) {
            grid.spill(Fluid.Water, CENTER - 150, CENTER, 2);
            run(1);
        }
        expect(next()).toBe(0);
        for (let i = 0; i < 100; i++) {
            grid.spill(Fluid.Water, CENTER - 150, CENTER, 2);
            run(1);
        }
        expect(next()).toBeGreaterThan(150);
        for (const [x, z] of [[-350, 0], [-150, 200], [-150, -200], [350, 0]]) {
            expect(grid.waterAt(CENTER + x, CENTER + z)).toBeLessThan(0.1);
        }
    });

    test('is level again soon, except where a ridge parts it', () => {
        const { grid, run } = createGrid();
        // A trench that lies in three pages, with a ridge that sticks out of one part of it.
        const isTrench = (x: number, z: number) => Math.abs(z - CENTER) < 60 && Math.abs(x - CENTER) < 700;
        const isRidge = (x: number) => Math.abs(x - CENTER - 350) < 20;
        grid.stamp(CENTER, CENTER, 800, (page, i, x, z) => {
            page.relief[i] = page.firm[i] = isTrench(x, z) ? (isRidge(x) ? -30 : -100) : 20;
            page.water[i] = !isTrench(x, z) ? 0 : x > CENTER + 370 ? 60 : x < CENTER - 400 ? 50 : 0;
            page.soil[i] = 1;
        });
        const before = sum(grid, (page) => page.water);
        run(10);
        expect(sum(grid, (page) => page.water)).toBeGreaterThan(before * 0.96);
        expect(sum(grid, (page) => page.water)).toBeLessThanOrEqual(before * 1.001);
        for (const x of [-650, -450, -200, 0, 250]) {
            // Seventeen on average, bumps of the ground change it a little.
            expect(grid.waterAt(CENTER + x, CENTER)).toBeGreaterThan(10);
            expect(grid.waterAt(CENTER + x, CENTER)).toBeLessThan(22);
        }
        expect(grid.waterAt(CENTER + 500, CENTER)).toBeGreaterThan(55);
    });

    test('comes in from the sea in frost as well and stays open there, while a pond freezes', () => {
        const { grid, run, shell } = createGrid((rx) => (rx < 6 ? { terrainType: TerrainType.Water } : {}));
        const shore = 6 * 256 + 90;
        const inland = 10.5 * 256;
        shell(6, inland, CENTER);
        grid.climate.rain = grid.climate.wetness = 1;
        run(60);
        Object.assign(grid.climate, { rain: 0, wetness: 0, snow: 1, frozen: true });
        shell(6, shore, CENTER);
        run(40);
        expect(grid.waterAt(shore, CENTER)).toBeGreaterThan(50);
        expect(grid.reliefAt(shore, CENTER)).toBeLessThan(-60);
        expect(grid.waterAt(inland, CENTER)).toBe(0);
        const ice = grid.reliefAt(inland, CENTER);
        expect(ice).toBeGreaterThan(grid.dugAt(inland, CENTER) + 5);
        run(60);
        expect(grid.reliefAt(inland, CENTER)).toBeCloseTo(ice, 0);
    });

    test('dries first on roads and last in deep holes', () => {
        expect(getDrying(Bed.Hard, -40)).toBeGreaterThan(getDrying(Bed.Open, -40));
        expect(getDrying(Bed.Open, -40)).toBeGreaterThan(getDrying(Bed.Open, -150) * 1.8);
    });

    test('comes out of the ground without rain, but only far down and only a little', () => {
        const { grid, run, shell } = createGrid();
        shell(24);
        const bottom = getDeepest(grid);
        expect(bottom).toBeGreaterThan(120);
        run(900);
        let deepest = 0;
        forCells(grid, ({ water }, i) => (deepest = Math.max(deepest, water[i])));
        expect(deepest).toBeGreaterThan(4);
        expect(deepest).toBeLessThan(35);
        const shallow = createGrid();
        shallow.shell(2);
        shallow.run(300);
        expect(sum(shallow.grid, (page) => page.water)).toBe(0);
    });

    test('stays brown in a crater as long as the ground around it is soaked, but not in the tracks of vehicles', () => {
        const { grid, run, shell } = createGrid();
        const at = (field: 'stir' | 'water', x: number) => {
            const page = grid.pageAt(x, CENTER)!;
            return page[field][Math.floor(x / CELL) - page.px * PAGE + 1 + (Math.floor(CENTER / CELL) - page.pz * PAGE + 1) * STRIDE];
        };
        grid.climate.mud = 1;
        shell(2);
        grid.spill(Fluid.Water, CENTER, CENTER, 12);
        run(90);
        grid.press(CENTER + 400, CENTER, 0, 1, 60, 30, 1);
        grid.spill(Fluid.Water, CENTER + 400, CENTER, 12);
        run(1);
        expect(at('water', CENTER)).toBeGreaterThan(5);
        expect(at('stir', CENTER)).toBeGreaterThan(0.1);
        expect(at('water', CENTER + 400)).toBeGreaterThan(0.5);
        expect(at('stir', CENTER + 400)).toBe(0);
        grid.climate.mud = 0;
        grid.pages.forEach(({ mire }) => mire.fill(0));
        run(20);
        expect(at('water', CENTER)).toBeGreaterThan(5);
        expect(at('stir', CENTER)).toBe(0);
    });

    test('puts out the splinters sooner when it comes down as rain', () => {
        const glows = (rain: number) => {
            const { grid, run, shell } = createGrid();
            shell(1);
            grid.climate.rain = rain;
            run(4);
            let most = 0;
            forCells(grid, ({ stir, water }, i) => (most = Math.max(most, water[i] > 0.5 ? 0 : stir[i])));
            return most;
        };
        expect(glows(0)).toBeGreaterThan(0.5);
        expect(glows(1)).toBeLessThan(0.25);
    });

    test('is brown after a hit and clear again a minute later, splinters cool faster', () => {
        const { grid, run, shell } = createGrid();
        const stirred = () => {
            let most = 0;
            forCells(grid, ({ stir }, i) => (most = Math.max(most, stir[i])));
            return most;
        };
        shell(3);
        run(12);
        expect(stirred()).toBe(0);
        forCells(grid, ({ relief, water }, i) => (water[i] = Math.max(0, -10 - relief[i])));
        grid.dig(CENTER, CENTER, SHELL, 30);
        run(12);
        expect(stirred()).toBeGreaterThan(0.2);
        run(60);
        expect(stirred()).toBe(0);
    });
});

describe('waves', () => {
    function createPool() {
        const { grid, run, shell } = createGrid();
        shell(10, CENTER, CENTER, 200, 90);
        forCells(grid, ({ relief, water }, i) => (water[i] = Math.max(0, -10 - relief[i])));
        grid.pages.forEach((page) => grid.touch(page));
        const swellAt = (x: number) => {
            const page = grid.pageAt(x, CENTER)!;
            return page.swell[Math.floor(x / CELL) - page.px * PAGE + 1 + (Math.floor(CENTER / CELL) - page.pz * PAGE + 1) * STRIDE];
        };
        return { grid, run, swellAt };
    }

    test('run from the hit to the walls and die away, without water getting lost', () => {
        const { grid, swellAt } = createPool();
        const before = sum(grid, (page) => page.water);
        grid.waves.push(CENTER, CENTER, 60, 8);
        expect(swellAt(CENTER)).toBeLessThan(-6);
        expect(Math.abs(swellAt(CENTER + 170))).toBeLessThan(0.01);
        let reached = 0;
        let highest = 0;
        for (let i = 0; i < 40; i++) {
            grid.waves.update(1 / 30);
            reached = Math.max(reached, Math.abs(swellAt(CENTER + 170)));
            forCells(grid, ({ swell }, i) => (highest = Math.max(highest, Math.abs(swell[i]))));
        }
        expect(reached).toBeGreaterThan(0.3);
        expect(highest).toBeLessThanOrEqual(HIGHEST_WAVE);
        for (let i = 0; i < 900 && grid.waves.count; i++) {
            grid.waves.update(1 / 30);
        }
        expect(grid.waves.count).toBe(0);
        expect(sum(grid, (page) => page.swell)).toBe(0);
        expect(sum(grid, (page) => page.water)).toBe(before);
    });

    test('come to rest in water that is wider than they run', () => {
        const { grid } = createGrid();
        grid.stamp(CENTER, CENTER, 900, (page, i, x, z) => {
            const isWet = Math.abs(z - CENTER) < 160 && Math.abs(x - CENTER) < 800;
            page.relief[i] = page.firm[i] = isWet ? -60 : 0;
            page.water[i] = isWet ? 50 : 0;
        });
        for (let i = 0; i < 40; i++) {
            grid.waves.push(CENTER + Math.sin(i * 1.7) * 650, CENTER + Math.cos(i * 2.3) * 100, 60, 8);
            grid.waves.update(1 / 30);
        }
        expect(grid.waves.count).toBeGreaterThan(0);
        for (let i = 0; i < 400; i++) {
            grid.waves.update(1 / 30);
        }
        expect(grid.waves.count).toBe(0);
        expect(sum(grid, (page) => page.swell)).toBe(0);
    });

    test('run in few pools at the same time and nowhere on dry ground', () => {
        const { grid } = createPool();
        for (let i = 0; i < 20; i++) {
            grid.waves.push(300 + i * 190, 300 + (i % 5) * 700, 60, 8);
        }
        expect(grid.waves.count).toBeLessThanOrEqual(5);
        for (let i = 0; i < 900 && grid.waves.count; i++) {
            grid.waves.update(1 / 30);
        }
        expect(grid.waves.count).toBe(0);
    });
});

describe('a patch of cells', () => {
    test('reaches over the borders of pages and brings everything back to its place', () => {
        const { grid } = createGrid();
        const corner = PAGE_SIZE * 2;
        grid.dig(corner, corner, 200, 60);
        expect(grid.pages.size).toBeGreaterThanOrEqual(4);
        const patch = Patch.around(corner, corner, 160);
        const relief = new Float32Array(patch.size);
        patch.load(grid, (page) => page.relief, relief);
        for (const [dx, dz] of [[-100, -60], [90, -120], [-40, 110], [130, 130], [8, 8], [-8, -8]]) {
            const at = Math.floor((corner + dx) / CELL) - patch.left + (Math.floor((corner + dz) / CELL) - patch.top) * patch.width;
            const middle = (value: number) => (Math.floor(value / CELL) + 0.5) * CELL;
            grid.pages.forEach((page) => grid.pullBorder(page));
            expect(relief[at]).toBeCloseTo(grid.dugAt(middle(corner + dx), middle(corner + dz)), 3);
        }
        const before = [...grid.pages.values()].map((page) => page.relief.slice());
        patch.store(grid, (page) => page.relief, relief);
        [...grid.pages.values()].forEach((page, n) => expect(page.relief).toEqual(before[n]));
    });

    test('has the given value where there is no page', () => {
        const { grid } = createGrid();
        const patch = Patch.around(CENTER, CENTER, 100);
        const beds = new Uint8Array(patch.size);
        patch.load(grid, (page) => page.bed, beds, Bed.Drain);
        expect(beds.every((bed) => bed === Bed.Drain)).toBe(true);
    });
});

describe('what stands in a crater', () => {
    test('is hidden by its near bank only where it is deep', () => {
        const { ground, shell } = createGrid();
        expect(ground.bankY(CENTER, CENTER)).toBeLessThan(-1000);
        shell(16);
        const floor = ground.groundY(CENTER, CENTER);
        // The camera looks towards smaller x and z, the near bank is on the other side.
        const near = ground.bankY(CENTER + 90, CENTER + 90);
        expect(near).toBeGreaterThan(ground.groundY(CENTER + 90, CENTER + 90));
        expect(near).toBeLessThan(0);
        expect(ground.bankY(CENTER - 60, CENTER - 60)).toBeLessThan(floor + 20);
        expect(ground.bankY(CENTER + 500, CENTER)).toBeLessThan(-1000);
    });

    test('stands close to the surface while the picture has no depth', () => {
        const { grid, run, shell } = createGrid();
        shell(16);
        const deep = grid.reliefAt(CENTER, CENTER);
        const rim = Array.from({ length: 30 }, (_, n) => CENTER + 150 + n * 8).find((x) => grid.reliefAt(x, CENTER) > 6)!;
        const height = grid.reliefAt(rim, CENTER);
        forCells(grid, ({ relief, water }, i) => (water[i] = Math.max(0, -40 - relief[i])));
        run(0.2);
        const water = grid.waterAt(CENTER, CENTER);
        expect(water).toBeGreaterThan(60);
        grid.isFlat = true;
        expect(grid.reliefAt(CENTER, CENTER)).toBeGreaterThan(-26);
        expect(grid.reliefAt(CENTER, CENTER)).toBeLessThan(-10);
        expect(grid.reliefAt(rim, CENTER)).toBeCloseTo(height, 0);
        expect(grid.waterAt(CENTER, CENTER)).toBeGreaterThan(2);
        expect(grid.reliefAt(CENTER, CENTER) + grid.waterAt(CENTER, CENTER)).toBeLessThan(0);
        grid.isFlat = false;
        expect(grid.reliefAt(CENTER, CENTER)).toBeCloseTo(deep, 0);
    });
});
