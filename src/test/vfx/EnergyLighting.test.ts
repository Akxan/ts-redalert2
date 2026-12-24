import { describe, expect, test } from 'bun:test';
import { MapLighting } from '@/data/map/MapLighting';
import type { LightingFx } from '@/engine/gfx/lighting/LightingFx';
import { LightningStormFx } from '@/engine/gfx/lighting/LightningStormFx';
import { NukeLightingFx } from '@/engine/gfx/lighting/NukeLightingFx';

const DAY = Object.assign(new MapLighting(), { ambient: 0.8, red: 1, green: 1, blue: 1 });
const ION = Object.assign(new MapLighting(), { ambient: 0.4, red: 0.5, green: 0.6, blue: 1.2 });

/** Does what the lighting director of a match does. */
function play(fx: LightingFx, getSpeed: (seconds: number) => number = () => 1, seconds = 30) {
    fx.mapLighting.copy(DAY);
    fx.startTime = 5000;
    const ambients: number[] = [];
    for (let frame = 0; frame <= seconds * 60; frame++) {
        const { done, updated } = fx.update(5000 + (frame * 1000) / 60, getSpeed(frame / 60));
        if (updated) {
            ambients.push(fx.mapLighting.ambient);
        }
        if (done) {
            return { ambients, seconds: frame / 60 };
        }
    }
    return { ambients, seconds: Infinity };
}

describe('light of a weather storm', () => {
    test('gets dark in steps, rolls and clears up again', () => {
        const fx = new LightningStormFx(12, ION);
        const { ambients, seconds } = play(fx);
        expect(seconds).toBeGreaterThan(12);
        expect(seconds).toBeLessThan(14);
        // Every change lights the whole map anew.
        expect(ambients.length).toBeLessThan(20);
        expect(ambients.slice(0, 4)).toEqual([0.7, 0.6, 0.5, 0.4].map((value) => expect.closeTo(value, 5)));
        expect(ambients[ambients.length - 1]).toBeCloseTo(0.7, 5);
        expect(Math.min(...ambients)).toBeGreaterThan(0.3);
    });

    test('waits for the last cloud', () => {
        const fx = new LightningStormFx(1, ION);
        let questions = 0;
        fx.waitForCloudAnim({ isAnimFinished: () => ++questions > 240 });
        expect(play(fx).seconds).toBeCloseTo(1 + 4 + 1.2, 1);
    });
});

describe('glare of a nuclear explosion', () => {
    test('comes and goes in a few steps', () => {
        const { ambients, seconds } = play(new NukeLightingFx());
        expect(seconds).toBeCloseTo(3.8, 1);
        expect(ambients.length).toBeLessThanOrEqual(11);
        expect(Math.max(...ambients)).toBeCloseTo(2.3, 5);
        expect(ambients[ambients.length - 1]).toBeCloseTo(0.8, 5);
    });
});

test('light effects stand still while the match is paused', () => {
    const isPaused = (seconds: number) => seconds > 2 && seconds < 9;
    for (const create of [() => new LightningStormFx(4, ION), () => new NukeLightingFx()]) {
        const usual = play(create());
        const paused = play(create(), (seconds) => isPaused(seconds) ? Number.EPSILON : 1);
        expect(paused.ambients).toEqual(usual.ambients);
        expect(paused.seconds).toBeCloseTo(usual.seconds + 7, 1);
    }
});
