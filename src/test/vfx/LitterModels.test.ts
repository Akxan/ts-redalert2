import { describe, expect, test } from 'bun:test';
import { getSunk, getTumble } from '@/engine/vfx/weather/LitterModels';

describe('Litter of the 3D view', () => {
    test('what rolls over the ground turns as far as it has come', () => {
        // A bush of 20 units at 200 units per second: one turn takes as long as the way around it.
        expect(getTumble(200, 20, 8, true, 0.1)).toBeCloseTo(1, 6);
        expect(getTumble(0, 20, 8, true, 0.1)).toBe(0);
    });
    test('small things do not flicker, however fast they are', () => {
        expect(getTumble(2000, 5, 8, true, 0.1)).toBeLessThanOrEqual(1.3 + 1e-9);
    });
    test('in the air it turns faster with the wind, up to what suits it', () => {
        const slow = getTumble(100, 5, 8, false, 0.1), fast = getTumble(600, 5, 8, false, 0.1);
        expect(slow).toBeLessThan(fast);
        expect(getTumble(9000, 5, 8, false, 0.1)).toBeCloseTo(0.8, 6);
    });
    test('it comes out of the grass and sinks into it again', () => {
        expect(getSunk(0, 20)).toBe(1);
        expect(getSunk(5, 20)).toBe(0);
        expect(getSunk(5, 0.25)).toBeCloseTo(0.75, 6);
        expect(getSunk(5, -1)).toBe(1);
    });
});
