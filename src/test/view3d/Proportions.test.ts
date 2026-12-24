import { describe, expect, test } from 'bun:test';
import { fallSeconds, findAircraftScale, findPersonScale, findTreeScale, findVehicleScale, METER } from '@/engine/view3d/things/proportions';

const drawn = (name: string) => ({ name, def: {} }), real = (name: string) => ({ name, def: { real: true } });

describe('sizes of the models', () => {
    test('older models are corrected to the size of life', () => {
        expect(findPersonScale(drawn('GI')) * 114).toBeCloseTo(1.88 * METER);
        expect(findPersonScale(drawn('DOG'))).toBeLessThan(findPersonScale(drawn('GI')));
        expect(findVehicleScale(drawn('V3'))).toBeGreaterThan(1);
        expect(findTreeScale(drawn('TREE01'))).toBeGreaterThan(1);
    });

    test('models built to the scale of life keep their size', () => {
        expect([findPersonScale(real('GI')), findPersonScale(real('DOG')), findVehicleScale(real('V3')), findVehicleScale(real('SOMETHING')), findTreeScale(real('TREE01'))]).toEqual([1, 1, 1, 1, 1]);
    });

    test('aircraft have their full size in the air and fit on their pads on the ground', () => {
        for (const find of [drawn, real]) {
            const plane = find('FALC'), scales = [0, 200, 500, 700, 3000].map((height) => findAircraftScale(plane, height));
            expect(scales).toEqual([...scales].sort((a, b) => a - b));
            expect(scales[0] / scales[4]).toBeCloseTo(0.7);
        }
        expect(findAircraftScale(real('FALC'), 2000)).toBe(1);
    });

    test('things fall as fast as in life, and slower where something still holds them', () => {
        expect(fallSeconds(4.905 * METER)).toBeCloseTo(1);
        expect(fallSeconds(4.905 * METER, 0.75)).toBeCloseTo(2);
    });
});
