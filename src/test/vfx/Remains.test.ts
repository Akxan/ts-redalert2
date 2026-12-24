import { describe, expect, test } from 'bun:test';
import { BodyType } from '@/engine/vfx/core/BodyPool';
import { Fluid } from '@/engine/vfx/core/Terrain';
import { TerrainGrid } from '@/engine/vfx/terrain/TerrainGrid';
import { createPools } from './fixture';

const STEP = 1 / 60;
const X = 8 * 256;
const Z = 8 * 256;

function createGround() {
    const pools = createPools(16);
    const grid = new TerrainGrid(pools.ground, pools.random, 32);
    pools.ground.relief = (x, z) => grid.reliefAt(x, z);
    pools.ground.pool = (x, z) => grid.waterAt(x, z);
    const run = (seconds: number) => {
        for (let time = 0; time < seconds; time += STEP) {
            grid.update(STEP, 1e6, () => true);
            pools.bodies.update(STEP);
            pools.decals.update(STEP);
        }
    };
    const decal = (index = 0) => (pools.decals as any).decals[index];
    /** Share of its pixels that is drawn. */
    const visible = (index = 0) => (pools.decals as any).batch.tints[index * 4 + 3] / 255;
    return { ...pools, grid, run, decal, visible };
}

describe('remains in a crater', () => {
    test('lie at its bottom and are drawn in front of the flat ground', () => {
        const { grid, bodies, decals, sprite, run, decal } = createGround();
        grid.dig(X, Z, 128, 48);
        bodies.spawn(new BodyType({ sprite, palette: 0, radius: 10 }), X, 200, Z, 0, 0, 0);
        run(5);
        expect(decals.count).toBe(1);
        expect(decal().y).toBeLessThan(-30);
        const towardsViewer = (decals as any).batch.positions[3];
        // The line of sight goes down one unit per two units of length.
        expect(towardsViewer).toBeGreaterThan(-decal().y * 2);
    });

    test('splash into its water once, sink slowly and stay half visible until it dries', () => {
        const { grid, bodies, sprite, run, decal, visible } = createGround();
        grid.dig(X, Z, 128, 48);
        grid.spill(Fluid.Water, X, Z, 30);
        run(8);
        const depth = grid.waterAt(X, Z);
        expect(depth).toBeGreaterThan(15);
        const splashes: number[] = [];
        bodies.onSplash = (_x, y) => splashes.push(y);
        bodies.spawn(new BodyType({ sprite, palette: 0, radius: 10 }), X, 300, Z, 0, 0, 0);
        run(6);
        expect(splashes.length).toBe(1);
        expect(splashes[0]).toBeCloseTo(grid.reliefAt(X, Z) + grid.waterAt(X, Z), 0);
        expect(decal().y).toBeLessThan(-30);
        expect(visible()).toBeLessThan(0.7);
        for (const page of grid.pages.values()) {
            page.water.fill(0);
        }
        run(2);
        expect(visible()).toBe(1);
    });

    test('swim on its water when they are light, rise with it and come down when it dries', () => {
        const { grid, bodies, sprite, run, decal, visible } = createGround();
        grid.dig(X, Z, 128, 48);
        grid.spill(Fluid.Water, X, Z, 20);
        run(8);
        bodies.spawn(new BodyType({ sprite, palette: 0, radius: 10, floats: true }), X, 200, Z, 0, 0, 0);
        run(5);
        const surface = () => grid.reliefAt(X, Z) + grid.waterAt(X, Z);
        expect(Math.abs(decal().y - surface())).toBeLessThan(4);
        expect(visible()).toBe(1);
        const before = decal().y;
        grid.spill(Fluid.Water, X, Z, 20);
        run(8);
        expect(decal().y).toBeGreaterThan(before + 3);
        for (const page of grid.pages.values()) {
            page.water.fill(0);
        }
        run(2);
        expect(decal().y).toBeLessThan(-30);
    });
});

describe('marks on the ground', () => {
    test('are lowered into a crater that is dug later, on a bridge they stay', () => {
        const { grid, decals, sprite, run, decal } = createGround();
        const options = { sprite, image: 0, palette: 0, x: X, z: Z };
        decals.add({ ...options, y: 0 });
        decals.add({ ...options, y: 400 });
        grid.dig(X, Z, 128, 48);
        run(2);
        expect(decal(0).y).toBeLessThan(-40);
        expect(decal(1).y).toBe(400);
    });

    test('disappear below new snow and come back in the thaw', () => {
        const { decals, sprite, run, visible } = createGround();
        const options = { sprite, image: 0, palette: 0, y: 0, z: Z };
        decals.add({ ...options, x: X });
        decals.weather = { snowfall: 1, snow: 1 };
        run(12);
        expect(visible()).toBeGreaterThan(0.4);
        expect(visible()).toBeLessThan(0.75);
        run(70);
        expect(visible()).toBe(0);
        // Something that falls onto the snow is not covered yet.
        decals.add({ ...options, x: X + 100 });
        decals.weather = { snowfall: 0, snow: 0.2 };
        run(2);
        expect(visible(0)).toBeGreaterThan(0.4);
        expect(visible(1)).toBe(1);
        decals.weather = { snowfall: 0, snow: 0 };
        run(2);
        expect(visible(0)).toBe(1);
        // The next winter starts from the beginning.
        decals.weather = { snowfall: 0.1, snow: 1 };
        run(3);
        expect(visible(0)).toBeGreaterThan(0.9);
    });
});
