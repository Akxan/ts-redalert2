import { describe, expect, test } from 'bun:test';
import { DustClouds, Grain } from '@/engine/vfx/air/dust/DustClouds';
import { DustLifter } from '@/engine/vfx/air/dust/DustLifter';
import type { LooseGround } from '@/engine/vfx/air/dust/LooseGround';
import { createAir } from './airFixture';

const MIDDLE = 5000, STEP = 1 / 30;
const EARTH = { holds: 430, amount: 0.8, grain: Grain.Dust }, MEADOW = { holds: 620, amount: 0.16, grain: Grain.Meadow }, WET = { holds: 430, amount: 0, grain: Grain.Dust };

/** Dust above flat ground, with a rotor that hovers there for some seconds or a tank that bursts. */
function createDust(ground: typeof EARTH) {
    let seed = 7;
    const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const random = { next, round: (value: number) => Math.floor(value) + (next() < value % 1 ? 1 : 0) };
    const { air, ctx, wind, ground: land } = createAir(), clouds = new DustClouds(640, { ground: land, air, wind, random, weather: { rain: 0 } });
    const loose = { ...ground, y: 0, color: 0xc0a070, read: () => ground.amount > 0.01, take() { } } as unknown as LooseGround;
    const lifter = new DustLifter({ air, ground: land, view: { contains: () => true }, random }, clouds, loose), rotor = {};
    return {
        air, clouds,
        run(seconds: number, hovers = false): void {
            for (let time = 0; time < seconds - 1e-6; time += STEP) {
                if (hovers) {
                    air.wash(rotor, { x: MIDDLE, y: 220, z: MIDDLE, floor: 0, radius: 158, power: 1 });
                }
                air.update(STEP, ctx);
                lifter.update(STEP);
                clouds.update(STEP);
            }
        },
        /** What it costs to draw them: pixels at zoom 1.5, counted once for each cloud that covers them. */
        get pixels(): number {
            let sum = 0;
            for (let i = 0; i < clouds.count; i++) {
                // Thinner ones are not drawn, see `DustLayer`.
                if (clouds.thicknessOf(i) <= 0.02) {
                    continue;
                }
                const long = clouds.long[i] * Math.SQRT1_2, half = 0.5 * Math.SQRT1_2;
                sum += Math.PI * (clouds.size[i] * 0.2486) ** 2 * Math.hypot(long, Math.SQRT1_2) * Math.hypot(half * clouds.long[i], 0.866 * clouds.tall[i], half);
            }
            return sum;
        },
        seen: () => Array.from({ length: clouds.count }, (_, i) => i).filter((i) => clouds.thicknessOf(i) > 0.08),
    };
}
const mean = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / list.length;

describe('dust below a rotor and around an explosion', () => {
    test('lies flat on the ground and runs outwards in streaks', () => {
        const dust = createDust(EARTH), { clouds } = dust;
        dust.air.blast(MIDDLE, 20, MIDDLE, 90);
        dust.run(0.3);
        const seen = dust.seen();
        expect(seen.length).toBeGreaterThan(40);
        expect(mean(seen.map((i) => clouds.tall[i]))).toBeLessThan(0.3);
        expect(mean(seen.map((i) => clouds.long[i]))).toBeGreaterThan(1.6);
        const outwards = seen.map((i) => (clouds.wayX[i] * (clouds.x[i] - MIDDLE) + clouds.wayZ[i] * (clouds.z[i] - MIDDLE)) / Math.hypot(clouds.x[i] - MIDDLE, clouds.z[i] - MIDDLE));
        expect(mean(outwards)).toBeGreaterThan(0.8);
    });
    test('has no two clouds alike', () => {
        const dust = createDust(EARTH);
        dust.run(3, true);
        const sizes = dust.seen().map((i) => dust.clouds.size[i]).sort((a, b) => a - b);
        expect(sizes[Math.floor(sizes.length * 0.9)] / sizes[Math.floor(sizes.length * 0.1)]).toBeGreaterThan(1.9);
    });
    test('never covers the view more than once', () => {
        const dust = createDust(EARTH);
        dust.run(4, true);
        expect(dust.pixels).toBeLessThan(960 * 600);
        dust.run(3);
        expect(dust.pixels).toBeLessThan(960 * 600);
    });
    test('is soon gone over a meadow, and does not rise from wet ground', () => {
        const meadow = createDust(MEADOW), earth = createDust(EARTH), wet = createDust(WET);
        for (const dust of [meadow, earth, wet]) {
            dust.run(4, true);
        }
        expect(wet.clouds.count).toBe(0);
        expect(meadow.clouds.count).toBeLessThan(earth.clouds.count / 3);
        meadow.run(2.5);
        expect(meadow.seen()).toEqual([]);
        earth.run(2.5);
        expect(earth.seen().length).toBeGreaterThan(0);
    });
    test('comes apart with its age', () => {
        const { clouds } = createDust(EARTH);
        clouds.raise(MIDDLE, 10, MIDDLE, 0, 0, 0, 60, 2, 0xffffff);
        expect(clouds.wornOf(0)).toBe(0);
        clouds.update(0.5);
        const young = clouds.wornOf(0);
        clouds.update(0.5);
        expect(young).toBeGreaterThan(0);
        expect(clouds.wornOf(0)).toBeGreaterThan(young);
        expect(clouds.wornOf(0)).toBeLessThan(1);
    });
});
