import { describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { TheaterType } from '@/engine/TheaterType';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { Fluid } from '@/engine/vfx/core/Terrain';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { TerrainGrid } from '@/engine/vfx/terrain/TerrainGrid';
import { CELL, STRIDE, type TerrainPage } from '@/engine/vfx/terrain/TerrainPage';
import { createMap, type TileSpec } from './fixture';

const TILE = 256;
const CENTER = 6.5 * TILE;
const FORD = 2.5 * TILE;
const DEEPEST_RUT = -24;
const HIGHEST_LIP = 7;

/** @param hasTurf All grass is torn out otherwise: its living roots would hold the earth */
function createGround(spec?: (rx: number, ry: number) => TileSpec, theater = TheaterType.Temperate, hasTurf = false) {
    const ground = new GroundModel(createMap(12, spec).map, theater);
    const grid = new TerrainGrid(ground, new VfxRandom(7), 32);
    const { climate } = grid;
    if (!hasTurf) {
        grid.killTurf(6 * TILE, 6 * TILE, 12 * TILE, 1);
    }
    /** @param isSeen Pages off the screen take longer steps */
    const run = (seconds: number, step = 0.16, isSeen = true) => {
        grid.wake();
        for (let i = 0; i < Math.round(seconds / step); i++) {
            grid.update(step, 1e6, () => isSeen);
        }
    };
    /** Lets heavy vehicles drive along x over the same place. */
    const drive = (passes: number, x = CENTER, z = CENTER) => {
        for (let i = 0; i < passes; i++) {
            for (let dx = -72; dx <= 72; dx += 24) {
                grid.press(x + dx, z, 1, 0, 25, 14, 1);
            }
        }
    };
    /** Values of a field across the track. */
    const across = (read: (x: number, z: number) => number, x = CENTER, z = CENTER) =>
        Array.from({ length: 17 }, (_, i) => read(x, z + (i - 8) * CELL));
    const relief = (x = CENTER, z = CENTER) => across((px, pz) => grid.reliefAt(px, pz), x, z);
    /** Field of the page at a place. */
    const read = (pick: (page: TerrainPage) => Float32Array, x = CENTER, z = CENTER) => {
        const page = grid.pageAt(x, z)!;
        return pick(page)[Math.floor(x / CELL) - page.px * 64 + 1 + (Math.floor(z / CELL) - page.pz * 64 + 1) * STRIDE];
    };
    return { grid, climate, run, drive, relief, across, read };
}
/** Largest difference between neighbours. */
function getSteepest(profile: number[]): number {
    return Math.max(...profile.slice(1).map((value, i) => Math.abs(value - profile[i])));
}

describe('where the ground gets soft', () => {
    test('hollows first, then everything where no roots hold it, but never roads, rock, sand and water', () => {
        const kinds = [TerrainType.Clear, TerrainType.Pavement, TerrainType.Cliff, TerrainType.Shore, TerrainType.Water];
        const spec = (rx: number) => ({ terrainType: kinds[Math.min(4, rx >> 1)] });
        const { grid, climate } = createGround(spec);
        const share = (first: number) => {
            let soft = 0;
            for (let z = 8; z < 3000; z += 24) {
                for (let x = first * 512 + 8; x < (first + 1) * 512; x += 24) {
                    soft += grid.mudAt(x, z) > 0.25 ? 1 : 0;
                }
            }
            return soft / (125 * 21);
        };
        const shares = [0, 0.25, 0.5, 1].map((mud) => {
            climate.mud = mud;
            return [0, 1, 2, 3, 4].map(share);
        });
        const meadow = shares.map(([open]) => open);
        expect(meadow[0]).toBe(0);
        expect(meadow[1]).toBeGreaterThan(0);
        expect(meadow[2]).toBeGreaterThan(meadow[1] * 1.5);
        expect(meadow[3]).toBeGreaterThan(0.95);
        expect(shares.every((row) => row.slice(1).every((soft) => soft === 0))).toBe(true);
    });

    test('a meadow much less than the bare earth in it, and its ruts are not as deep', () => {
        const [meadow, bare] = [true, false].map((hasTurf) => {
            const { grid, climate, drive } = createGround(undefined, TheaterType.Temperate, hasTurf);
            climate.mud = 1;
            const soft = grid.mudAt(CENTER, CENTER);
            drive(2);
            return { soft, rut: -grid.reliefAt(CENTER, CENTER) };
        });
        expect(bare.soft).toBeGreaterThan(0.6);
        expect(meadow.soft).toBeLessThan(bare.soft / 2);
        expect(meadow.rut).toBeLessThan(bare.rut * 0.8);
    });

    test('slopes later than flat ground', () => {
        const { grid, climate } = createGround((rx) => (rx === 5 ? { rampType: 1 } : rx > 5 ? { z: 1 } : {}));
        climate.mud = 0.6;
        const mean = (rx: number) => {
            let sum = 0;
            for (let z = 100; z < 2900; z += 40) {
                for (let along = 0.05; along < 1; along += 0.1) {
                    sum += grid.mudAt((rx + along) * TILE, z);
                }
            }
            return sum;
        };
        expect(mean(5)).toBeLessThan(mean(3) * 0.6);
        expect(mean(5)).toBeGreaterThan(0);
    });

    test('nowhere while it is frozen', () => {
        const { grid, climate, drive } = createGround();
        Object.assign(climate, { mud: 1, frozen: true });
        drive(20);
        expect(grid.mudAt(CENTER, CENTER)).toBe(0);
        expect(grid.reliefAt(CENTER, CENTER)).toBeGreaterThan(-2);
    });

    test('churned earth long before the grass around it, and it dries later', () => {
        const { grid, climate, run } = createGround();
        grid.dig(CENTER, CENTER, 100, 30);
        Object.assign(climate, { rain: 0.8, wetness: 1 });
        run(60);
        expect(grid.mudAt(CENTER, CENTER)).toBeGreaterThan(0.4);
        expect(grid.mudAt(CENTER, CENTER + 400)).toBe(0);
        Object.assign(climate, { rain: 0, wetness: 0 });
        run(60);
        expect(grid.mudAt(CENTER, CENTER)).toBeGreaterThan(0.25);
        run(400);
        expect(grid.mudAt(CENTER, CENTER)).toBe(0);
    });
});

describe('ruts', () => {
    test('get deeper with every vehicle up to a limit, and push up an edge on both sides', () => {
        const { grid, climate, drive, relief } = createGround();
        climate.mud = 1;
        const depths = Array.from({ length: 40 }, () => {
            drive(1);
            return grid.reliefAt(CENTER, CENTER);
        });
        depths.slice(1).forEach((depth, i) => expect(depth).toBeLessThanOrEqual(depths[i]));
        expect(depths[1]).toBeLessThan(depths[0] - 1);
        expect(depths[39]).toBeLessThan(-15);
        expect(depths[39]).toBeCloseTo(depths[30], 2);
        const profile = relief();
        for (const side of [profile.slice(0, 8), profile.slice(9)]) {
            expect(Math.max(...side)).toBeGreaterThan(1.5);
        }
        for (const page of grid.pages.values()) {
            expect(Math.min(...page.relief)).toBeGreaterThanOrEqual(DEEPEST_RUT);
            expect(Math.max(...page.relief)).toBeLessThanOrEqual(HIGHEST_LIP);
        }
    });

    test('stay shallow on firm ground, and there are none on a road', () => {
        const { grid, climate, drive, relief } = createGround((rx) => (rx < 5 ? { terrainType: TerrainType.Pavement } : {}));
        climate.wetness = 1;
        drive(40);
        expect(Math.min(...relief())).toBeGreaterThan(-5);
        expect(Math.max(...relief())).toBe(0);
        climate.mud = 1;
        drive(40, FORD);
        expect(relief(FORD).every((height) => height === 0)).toBe(true);
        expect(grid.mudAt(FORD, CENTER)).toBe(0);
    });

    test('make a mire: the place is soft while the ground next to it is still firm', () => {
        const { grid, climate, drive } = createGround();
        climate.mud = 0.45;
        const before = grid.mudAt(CENTER, CENTER);
        drive(12);
        expect(grid.mudAt(CENTER, CENTER)).toBeGreaterThan(before + 0.4);
        // Neighbouring tracks merge: the ground between them is churned as well.
        const between = grid.mudAt(CENTER, CENTER + 48);
        drive(12, CENTER, CENTER + 96);
        expect(grid.mudAt(CENTER, CENTER + 48)).toBeGreaterThanOrEqual(between);
    });

    test('fill with water that stays when the puddles on firm ground are gone', () => {
        const wet = createGround();
        const firm = createGround();
        wet.climate.mud = 1;
        for (const { climate, drive, run, grid } of [wet, firm]) {
            Object.assign(climate, { rain: 0.6, wetness: 1 });
            drive(12);
            run(60);
            Object.assign(climate, { rain: 0, wetness: 0.3 });
            run(20);
            expect(grid.reliefAt(CENTER, CENTER)).toBeLessThan(0);
        }
        expect(wet.grid.waterAt(CENTER, CENTER)).toBeGreaterThan(3);
        expect(firm.grid.waterAt(CENTER, CENTER)).toBeLessThan(1);
    });

    test('flow together in liquid mud, slowly', () => {
        const { climate, drive, relief, run } = createGround();
        climate.mud = 1;
        drive(15);
        const fresh = getSteepest(relief());
        run(20);
        expect(getSteepest(relief())).toBeGreaterThan(fresh * 0.6);
        run(400);
        expect(getSteepest(relief())).toBeLessThan(fresh * 0.6);
        expect(Math.min(...relief())).toBeLessThan(-3);
    });

    test('become hard below a crust when they dry, and the next rain makes them soft again', () => {
        const wet = createGround();
        const next = createGround();
        const dry = createGround(undefined, TheaterType.Temperate, true);
        wet.climate.mud = next.climate.mud = 1;
        dry.climate.wetness = 1;
        for (const { drive, run } of [wet, next, dry]) {
            drive(12);
            run(5);
        }
        // Dries within some minutes, as the climate does it.
        for (let mud = 0.95; mud >= 0; mud -= 0.05) {
            for (const { climate, run } of [wet, next]) {
                climate.mud = mud;
                run(15);
            }
        }
        wet.climate.mud = dry.climate.wetness = 0;
        const hard = wet.grid.reliefAt(CENTER, CENTER);
        expect(hard).toBeLessThan(-6);
        for (const { run } of [wet, dry]) {
            run(600);
        }
        expect(wet.read((page) => page.crust)).toBeGreaterThan(0.3);
        // The meadow takes back these too, but they are there long after those of dry ground.
        expect(wet.grid.reliefAt(CENTER, CENTER)).toBeLessThan(hard * 0.4);
        expect(dry.grid.reliefAt(CENTER, CENTER)).toBeGreaterThan(-1);
        // It rains again before the grass has closed over them.
        expect(next.read((page) => page.crust)).toBeGreaterThan(0.3);
        Object.assign(next.climate, { rain: 0.8, wetness: 1, mud: 0.25 });
        next.run(60);
        expect(next.read((page) => page.crust)).toBeLessThan(0.05);
        expect(next.grid.mudAt(CENTER, CENTER)).toBeGreaterThan(0.3);
        expect(next.grid.mudAt(CENTER, CENTER + 300)).toBeLessThan(0.1);
    });

    test('are gone some day, and their page with them', () => {
        const { grid, climate, drive, run } = createGround();
        climate.mud = 0.8;
        drive(10);
        run(10);
        climate.mud = 0;
        run(3 * 3600, 1.4);
        expect(grid.pages.size).toBe(0);
    });
});

describe('puddles', () => {
    test('are larger on soaked ground and outlast the rain', () => {
        const { grid, climate } = createGround();
        const cover = () => {
            let wet = 0;
            for (let z = 8; z < 3000; z += 24) {
                for (let x = 8; x < 3000; x += 24) {
                    wet += grid.waterAt(x, z) > 0 ? 1 : 0;
                }
            }
            return wet;
        };
        climate.wetness = 1;
        const firm = cover();
        climate.mud = 1;
        expect(cover()).toBeGreaterThan(firm * 1.15);
        climate.wetness = 0;
        const later = cover();
        expect(later).toBeGreaterThan(0);
        climate.mud = 0.35;
        expect(cover()).toBe(0);
    });
});

describe('craters in mud', () => {
    test('have low, soft walls that slump and muddy water at the bottom', () => {
        const [wet, dry] = [1, 0].map((mud) => {
            const ground = createGround();
            ground.climate.mud = mud;
            ground.grid.dig(CENTER, CENTER, 110, 40);
            return ground;
        });
        const rim = ({ relief }: typeof wet) => Math.max(...relief());
        expect(rim(wet)).toBeLessThan(rim(dry) * 0.75);
        expect(getSteepest(wet.relief())).toBeLessThan(getSteepest(dry.relief()));
        for (const { run } of [wet, dry]) {
            run(150);
        }
        expect(getSteepest(wet.relief())).toBeLessThan(getSteepest(dry.relief()) * 0.75);
        // Without any rain: it comes out of the soaked ground.
        expect(wet.grid.waterAt(CENTER, CENTER)).toBeGreaterThan(5);
        expect(dry.grid.waterAt(CENTER, CENTER)).toBe(0);
        expect(wet.grid.reliefAt(CENTER, CENTER) + wet.grid.waterAt(CENTER, CENTER)).toBeLessThan(0);
    });

    test('are told from ruts, so that a shell makes a hole in a track as well', () => {
        const { grid, climate, drive } = createGround();
        climate.mud = 1;
        drive(40);
        expect(grid.isDug(CENTER, CENTER)).toBe(false);
        grid.dig(CENTER, CENTER, 100);
        expect(grid.isDug(CENTER, CENTER)).toBe(true);
        expect(grid.isDug(CENTER, CENTER + 900)).toBe(false);
    });
});

describe('thaw', () => {
    test('turns the tracks to brown slush while the snow next to them is still white', () => {
        const { grid, climate, drive, run, read } = createGround(undefined, TheaterType.Snow);
        climate.frozen = true;
        drive(4);
        run(60);
        expect(read((page) => page.soil)).toBeLessThan(0.05);
        expect(grid.mudAt(CENTER, CENTER)).toBe(0);
        climate.frozen = false;
        run(60);
        expect(read((page) => page.soil)).toBeGreaterThan(0.3);
        expect(grid.mudAt(CENTER, CENTER)).toBeGreaterThan(0.25);
        expect(grid.mudAt(CENTER, CENTER + 300)).toBe(0);
        expect(grid.snowAt(CENTER, CENTER + 300)).toBe(1);
    });
});

describe('blood and oil in mud', () => {
    test('dry and disappear as they do elsewhere', () => {
        const [wet, dry] = [0.8, 0].map((mud) => {
            const ground = createGround();
            ground.climate.mud = mud;
            ground.grid.spill(Fluid.Blood, CENTER, CENTER, 1);
            ground.grid.spill(Fluid.Oil, CENTER + 300, CENTER, 1);
            ground.run(20);
            return ground;
        });
        expect(wet.grid.bloodAt(CENTER, CENTER)).toBeCloseTo(dry.grid.bloodAt(CENTER, CENTER), 1);
        expect(wet.read((page) => page.oil, CENTER + 300)).toBeCloseTo(dry.read((page) => page.oil, CENTER + 300), 1);
        wet.run(120);
        expect(wet.grid.bloodAt(CENTER, CENTER)).toBeLessThan(0.02);
        expect(wet.read((page) => page.stain)).toBeGreaterThan(0.05);
    });
});

describe('time', () => {
    test('that stands still changes nothing', () => {
        const { grid, climate, drive, relief, read } = createGround();
        Object.assign(climate, { mud: 1, rain: 1, wetness: 1 });
        drive(5);
        const before = [...relief(), read((page) => page.mire), read((page) => page.crust), grid.waterAt(CENTER, CENTER)];
        for (let i = 0; i < 100; i++) {
            grid.wake();
            grid.update(0, 1e6, () => true);
        }
        expect([...relief(), read((page) => page.mire), read((page) => page.crust), grid.waterAt(CENTER, CENTER)]).toEqual(before);
    });

    test('gives nearly the same ground at every frame rate', () => {
        const live = (fps: number) => {
            const { climate, drive, relief, run, read } = createGround();
            Object.assign(climate, { mud: 0.8, rain: 0.7, wetness: 1 });
            drive(10);
            run(60, 1 / fps);
            Object.assign(climate, { mud: 0.1, rain: 0, wetness: 0.2 });
            run(60, 1 / fps);
            return [Math.min(...relief()), Math.max(...relief()), read((page) => page.mire), read((page) => page.crust)];
        };
        const exact = live(60);
        for (const fps of [10, 25, 144]) {
            const [deepest, highest, mire, crust] = live(fps);
            expect(Math.abs(deepest - exact[0])).toBeLessThan(1);
            expect(Math.abs(highest - exact[1])).toBeLessThan(1);
            expect(Math.abs(mire - exact[2])).toBeLessThan(0.05);
            expect(Math.abs(crust - exact[3])).toBeLessThan(0.08);
        }
    });

    test('gives the same mud whether somebody looks or not', () => {
        const soak = (isSeen: boolean) => {
            const rainy = createGround();
            rainy.grid.dig(CENTER, CENTER, 100, 30);
            Object.assign(rainy.climate, { rain: 0.5, wetness: 1, mud: 0.1 });
            rainy.run(45, 0.05, isSeen);
            const snowy = createGround(undefined, TheaterType.Snow);
            snowy.drive(1);
            snowy.run(30, 0.05, isSeen);
            return [rainy.read((page) => page.mire), snowy.read((page) => page.mire), snowy.read((page) => page.soil)];
        };
        const seen = soak(true);
        seen.forEach((value) => expect(value).toBeGreaterThan(0.25));
        soak(false).forEach((value, i) => expect(Math.abs(value - seen[i])).toBeLessThan(0.12));
    });
});
