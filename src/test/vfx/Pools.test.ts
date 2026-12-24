import { describe, expect, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { BodyType, type BodyImpact } from '@/engine/vfx/core/BodyPool';
import { GroundRule, ParticleType, sampleKeys } from '@/engine/vfx/core/ParticlePool';
import { createBuilding, createPools } from './fixture';

const STEP = 1 / 60;

function read(pool: any, index = 0) {
    return { x: pool.x[index], y: pool.y[index], z: pool.z[index], vx: pool.vx[index], vz: pool.vz[index], state: pool.state[index] };
}

describe('BodyPool', () => {
    test('a dropped piece bounces lower each time, comes to rest and becomes a mark on the ground', () => {
        const { bodies, decals, sprite } = createPools(4);
        const speeds: number[] = [];
        const type = new BodyType({ sprite, palette: 0, radius: 10, bounce: 0.6, onImpact: (hit: BodyImpact) => speeds.push(hit.speed) });
        bodies.spawn(type, 500, 400, 500, 0, 0, 0);
        let lowest = Infinity;
        for (let i = 0; i < 600 && bodies.count; i++) {
            bodies.update(STEP);
            lowest = Math.min(lowest, read(bodies).y);
        }
        expect(speeds.length).toBeGreaterThan(1);
        expect(speeds.every((speed, i) => !i || speed < speeds[i - 1])).toBe(true);
        expect(lowest).toBeGreaterThanOrEqual(0);
        expect(bodies.count).toBe(0);
        expect(decals.count).toBe(1);
    });

    test('pieces never end up inside a building they hit from outside', () => {
        const pools = createPools(8);
        pools.place(createBuilding(4), [[3, 3], [4, 3], [3, 4], [4, 4]], true);
        const type = new BodyType({ sprite: pools.sprite, palette: 0, radius: 8 });
        for (let shot = 0; shot < 200; shot++) {
            const angle = (shot / 200) * Math.PI * 2;
            pools.bodies.clear();
            pools.bodies.spawn(type, 1024 + Math.cos(angle) * 700, 60, 1024 + Math.sin(angle) * 700, -Math.cos(angle) * 900, 300, -Math.sin(angle) * 900);
            for (let i = 0; i < 90 && pools.bodies.count; i++) {
                pools.bodies.update(STEP);
                const { x, y, z } = read(pools.bodies);
                const roof = pools.ground.roofY(x, z);
                expect(y >= roof - 1).toBe(true);
            }
        }
    });

    test('pieces thrown out of a building are not stopped by its own walls', () => {
        const pools = createPools(8);
        pools.place(createBuilding(4), [[3, 3], [4, 3], [3, 4], [4, 4]], true);
        const type = new BodyType({ sprite: pools.sprite, palette: 0, radius: 8 });
        pools.bodies.spawn(type, 1024, 100, 1024, 900, 500, 0);
        for (let i = 0; i < 60; i++) {
            pools.bodies.update(STEP);
        }
        expect(read(pools.bodies).x).toBeGreaterThan(1280);
    });

    test('rolls down a slope', () => {
        // Back and right corners are up: the ground falls towards larger z.
        const pools = createPools(6, (_rx, ry) => (ry === 2 ? { rampType: 4 } : ry < 2 ? { z: 1 } : {}));
        const type = new BodyType({ sprite: pools.sprite, palette: 0, radius: 10, friction: 0.05 });
        pools.bodies.spawn(type, 700, 200, 2.3 * 256, 0, 0, 0);
        for (let i = 0; i < 90; i++) {
            pools.bodies.update(STEP);
        }
        expect(read(pools.bodies).z).toBeGreaterThan(2.45 * 256);
    });

    test('splashes into water and disappears without leaving a mark', () => {
        const pools = createPools(4, () => ({ terrainType: TerrainType.Water }));
        let splashes = 0;
        pools.bodies.onSplash = () => splashes++;
        pools.bodies.spawn(new BodyType({ sprite: pools.sprite, palette: 0, radius: 10 }), 500, 300, 500, 0, 0, 0);
        for (let i = 0; i < 180; i++) {
            pools.bodies.update(STEP);
        }
        expect(splashes).toBe(1);
        expect(pools.bodies.count).toBe(0);
        expect(pools.decals.count).toBe(0);
    });

    test('a moving piece pushes a resting one away', () => {
        const pools = createPools(8);
        const type = new BodyType({ sprite: pools.sprite, palette: 0, radius: 30, rest: 100, friction: 0 });
        pools.bodies.spawn(type, 1000, 5, 1000, 0, 0, 0);
        for (let i = 0; i < 120; i++) {
            pools.bodies.update(STEP);
        }
        const before = read(pools.bodies).x;
        pools.bodies.spawn(type, 800, 12, 1000, 900, 0, 0);
        for (let i = 0; i < 60; i++) {
            pools.bodies.update(STEP);
        }
        expect(read(pools.bodies).x).toBeGreaterThan(before + 20);
    });

    test('an explosion throws resting pieces and loose marks up again', () => {
        const pools = createPools(8);
        const type = new BodyType({ sprite: pools.sprite, palette: 0, radius: 10 });
        pools.bodies.spawn(type, 1000, 20, 1000, 0, 0, 0);
        for (let i = 0; i < 240; i++) {
            pools.bodies.update(STEP);
        }
        expect([pools.bodies.count, pools.decals.count]).toEqual([0, 1]);
        pools.bodies.blast(960, 0, 1000, 400, 900);
        expect([pools.bodies.count, pools.decals.count]).toEqual([1, 0]);
        pools.bodies.update(STEP);
        expect(read(pools.bodies).vx).toBeGreaterThan(0);
    });

    test('stays within its limit and makes room by settling old pieces', () => {
        const pools = createPools(8, undefined, 32);
        const type = new BodyType({ sprite: pools.sprite, palette: 0, radius: 10, rest: 60 });
        pools.bodies.setLimit(10);
        for (let n = 0; n < 40; n++) {
            pools.bodies.spawn(type, 200 + n * 40, 10, 1000, 0, 0, 0);
            for (let i = 0; i < 60; i++) {
                pools.bodies.update(STEP);
            }
            expect(pools.bodies.count).toBeLessThanOrEqual(10);
        }
        expect(pools.decals.count).toBeGreaterThan(20);
    });
});

describe('ParticlePool', () => {
    test('drops decoration first and always finds room for important particles', () => {
        const { particles, sprite } = createPools(4, undefined, 50);
        const base = { sprite, palettes: [0], life: [5, 5] as const };
        const decoration = new ParticleType({ ...base, priority: 0 });
        const normal = new ParticleType({ ...base, priority: 1 });
        const important = new ParticleType({ ...base, priority: 2 });
        for (let i = 0; i < 100; i++) {
            particles.spawn(decoration, 0, 0, 0);
        }
        expect(particles.count).toBe(40);
        for (let i = 0; i < 100; i++) {
            particles.spawn(normal, 0, 0, 0);
        }
        expect(particles.count).toBe(50);
        expect(particles.spawn(normal, 0, 0, 0)).toBe(false);
        expect(particles.spawn(important, 0, 0, 0)).toBe(true);
        expect(particles.count).toBe(50);
    });

    test('ends particles after their lifetime and on the ground', () => {
        const { particles, sprite } = createPools(4);
        particles.spawn(new ParticleType({ sprite, palettes: [0], life: [0.5, 0.5] }), 100, 50, 100);
        particles.spawn(new ParticleType({ sprite, palettes: [0], life: [9, 9], gravity: 900, ground: GroundRule.Die }), 100, 50, 100);
        for (let i = 0; i < 20; i++) {
            particles.update(0.02);
        }
        expect(particles.count).toBe(1);
        for (let i = 0; i < 10; i++) {
            particles.update(0.02);
        }
        expect(particles.count).toBe(0);
    });

    test('interpolates keys', () => {
        expect(sampleKeys([1], 0.7)).toBe(1);
        expect(sampleKeys([0, 1], 0.25)).toBe(0.25);
        expect(sampleKeys([0, 1, 0], 0.5)).toBe(1);
        expect(sampleKeys([0, 1, 4], 1)).toBe(4);
        expect(sampleKeys([0, 1, 4], 2)).toBe(4);
    });
});

describe('DecalPool', () => {
    test('reuses the oldest slot when it is full', () => {
        const { decals, sprite } = createPools(4, undefined, 16);
        const slots = Array.from({ length: 20 }, (_, i) => decals.add({ sprite, image: 0, palette: 0, x: i, y: 0, z: 0 }));
        expect(slots.slice(16)).toEqual([0, 1, 2, 3]);
        expect(decals.count).toBe(16);
        decals.setLimit(5);
        expect(decals.count).toBe(5);
        decals.setLimit(0);
        expect(decals.add({ sprite, image: 0, palette: 0, x: 0, y: 0, z: 0 })).toBe(-1);
    });

    test('removes timed marks', () => {
        const { decals, sprite } = createPools(4);
        decals.add({ sprite, image: 0, palette: 0, x: 0, y: 0, z: 0, seconds: 3 });
        decals.add({ sprite, image: 0, palette: 0, x: 0, y: 0, z: 0 });
        for (let i = 0; i < 40; i++) {
            decals.update(0.1);
        }
        expect(decals.count).toBe(1);
    });
});
