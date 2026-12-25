import { afterEach, describe, expect, test } from "bun:test";
import { VfxRandom } from "@/engine/vfx/core/VfxRandom";
import { Drop, Shine } from "@/engine/vfx/core/cloudShader";
import { Surface } from "@/engine/vfx/core/GroundModel";
import { ParticleType, type ParticleOptions } from "@/engine/vfx/core/ParticlePool";
import { SpriteBank } from "@/engine/vfx/core/SpriteBank";
import { SpriteFlag, type CloudLook, type SpriteBatch } from "@/engine/vfx/core/SpriteBatch";
import { VfxPalette } from "@/engine/vfx/core/VfxPalette";
import { viewFrame } from "@/engine/vfx/core/ViewFrame";
import { DUSTS, getAirborne } from "@/engine/vfx/weather/dusts";
import { readFlash } from "@/engine/vfx/weather/Lightning";
import { TornadoSkirt } from "@/engine/vfx/weather/TornadoSkirt";
import { createPools } from "./fixture";

describe("light of a bolt", () => {
    const steps = [1, 0.4, 0.8, 0.2];
    const STEP = findStep(steps);

    test("is dark before the first bolt and long after the last one", () => {
        for (const isSmooth of [false, true]) {
            expect(readFlash(steps, Infinity, isSmooth)).toBe(0);
            expect(readFlash(steps, 60, isSmooth)).toBe(0);
        }
    });
    test("jumps in the classic view", () => {
        expect(readFlash(steps, STEP * 1.05, false)).toBe(0.4);
        expect(readFlash(steps, STEP * 1.95, false)).toBe(0.4);
    });
    test("runs from step to step in the 3D view and ends in the dark", () => {
        expect(readFlash(steps, STEP * 1.5, true)).toBeCloseTo(0.6, 5);
        expect(readFlash(steps, STEP * 3.5, true)).toBeCloseTo(0.1, 5);
        let last = readFlash(steps, 0, true);
        for (let seconds = 0; seconds < STEP * 5; seconds += STEP / 20) {
            const light = readFlash(steps, seconds, true);
            expect(Math.abs(light - last)).toBeLessThan(0.05);
            last = light;
        }
        expect(last).toBeCloseTo(0, 5);
    });
});

describe("dust in the air of the 3D view", () => {
    test("is paler and less coloured than the ground, and never brighter than white", () => {
        for (const tones of Object.values(DUSTS)) {
            for (const tone of tones) {
                const airborne = getAirborne(tone);
                const spread = (color: readonly number[]) => Math.max(...color) - Math.min(...color);
                expect(Math.max(...airborne)).toBeLessThanOrEqual(1);
                expect(spread(airborne)).toBeLessThan(spread(tone) + 0.09);
            }
        }
        const soil = DUSTS[Surface.Soil][0], sand = getAirborne(DUSTS[Surface.Sand][1]);
        expect(getAirborne(soil).every((part, i) => part > soil[i])).toBe(true);
        expect(sand[0]).toBeGreaterThan(sand[2]);
    });
});

describe("clouds around the foot of a tornado", () => {
    test("stand around the place where it is, above the ground, and move with it", () => {
        const skirt = new TornadoSkirt(new VfxRandom(5));
        for (let i = 0; i < 90; i++) {
            skirt.update(1 / 30, 1, 0, 0, 30);
        }
        const here = skirt.list({ x: 0, z: 0 }), there = skirt.list({ x: 5000, z: -300 });
        expect(here.length).toBeGreaterThan(10);
        here.forEach((puff, i) => {
            expect(there[i].x - puff.x).toBeCloseTo(5000, 6);
            expect(there[i].z - puff.z).toBeCloseTo(-300, 6);
            expect(puff.above).toBeGreaterThan(0);
            expect(puff.radius).toBeGreaterThan(0);
            expect(Math.hypot(puff.x, puff.z)).toBeLessThan(256 * 3.5);
        });
    });
    test("swell without a jump", () => {
        const skirt = new TornadoSkirt(new VfxRandom(9));
        const sizes = new Map<number, number>();
        for (let i = 0; i < 200; i++) {
            skirt.update(1 / 60, 0.8, 100, 0, 1);
            for (const { look, radius, age } of skirt.list({ x: 0, z: 0 })) {
                const before = sizes.get(look);
                if (before !== undefined && age > 0.02) {
                    expect(Math.abs(radius - before)).toBeLessThan(2.5);
                }
                sizes.set(look, radius);
            }
            if (!skirt.list({ x: 0, z: 0 }).length) {
                sizes.clear();
            }
        }
    });
});

/** Seconds of one step: the first time the light changes in the classic view. */
function findStep(steps: readonly number[]): number {
    let low = 0, high = 1;
    while (high - low > 1e-7) {
        const middle = (low + high) / 2;
        if (readFlash(steps, middle, false) === steps[0]) {
            low = middle;
        }
        else {
            high = middle;
        }
    }
    return high;
}

describe('A drop in the 3D view', () => {
    const bank = new SpriteBank(), palette = new VfxPalette(), sprite = bank.define('drop-test', { width: 11, height: 11 }, (canvas) => canvas.map(() => 5));
    const heatOf = (options: Partial<ParticleOptions>, row = 'water') => {
        const { particles } = createPools(8), heats: number[] = [];
        const batch = { addSpot: () => 0, paint: (_index: number, _sprite: unknown, look: CloudLook) => heats.push(look.heat) } as unknown as SpriteBatch;
        Object.assign(particles, { colors: palette });
        particles.spawn(new ParticleType({ sprite, palettes: [palette.row(row)], life: [9, 9], shine: Shine.Crown, ...options }), 100, 50, 100, 0, 0, 0);
        particles.draw(batch, batch, batch);
        return heats[0];
    };
    afterEach(() => {
        viewFrame.isSolid = false;
    });

    test('falls while it has weight, bursts where it lands and leaves a ring on the ground', () => {
        viewFrame.isSolid = true;
        expect(heatOf({ gravity: 900 })).toBe(Drop.Falls);
        expect(heatOf({})).toBe(Drop.Bursts);
        expect(heatOf({ flags: SpriteFlag.Ground })).toBe(Drop.Rings);
        // Rings are painted with the colours of the picture in the classic view, which are not a ramp.
        expect(heatOf({ flags: SpriteFlag.Ground }, 'master')).toBe(Drop.Rings);
    });

    test('is a picture in the classic view', () => {
        expect(heatOf({ gravity: 900 })).toBeUndefined();
    });
});
