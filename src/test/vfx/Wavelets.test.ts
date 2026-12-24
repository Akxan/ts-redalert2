import { describe, expect, test } from 'bun:test';
import { createWave, TRAINS, WAVELETS } from '@/engine/vfx/terrain/paint/wavelets';

describe('Small waves', () => {
    test('go on without a jump when the way of the sea or the clock starts again', () => {
        for (const train of TRAINS) {
            const { turns, speed } = createWave(train);
            turns.forEach((turn) => expect(Number.isInteger(turn)).toBe(true));
            expect(Number.isInteger(speed * 2048)).toBe(true);
        }
    });
    test('are as long as they say', () => {
        for (const train of TRAINS) {
            const { turns: [x, z] } = createWave(train);
            expect(65536 / Math.hypot(x, z)).toBeCloseTo(train.length, 0);
        }
    });
    test('run faster the longer they are', () => {
        const paces = TRAINS.map((train) => createWave(train).speed * train.length);
        paces.slice(1).forEach((pace, i) => expect(pace).toBeLessThan(paces[i]));
    });
    test('come from many sides, so that their light never lies in parallel lines', () => {
        const turns = TRAINS.map(({ turn }) => turn);
        expect(Math.max(...turns) - Math.min(...turns)).toBeGreaterThan(110);
        const lengths = TRAINS.map(({ length }) => length);
        // No train is a multiple of another one.
        lengths.forEach((a, i) => lengths.slice(i + 1).forEach((b) => expect(Math.abs(a / b - Math.round(a / b))).toBeGreaterThan(0.02)));
    });
    test('reach the light with a spread of about 1', () => {
        const parts = [...WAVELETS.matchAll(/slope \+= vec2\((-?[\d.]+), (-?[\d.]+)\)/g)].map(([, x, z]) => Number(x) * -0.4068 + Number(z) * 0.9135);
        expect(parts.length).toBe(TRAINS.length);
        expect(Math.sqrt(parts.reduce((sum, part) => sum + part * part / 2, 0))).toBeCloseTo(1, 2);
    });
});
