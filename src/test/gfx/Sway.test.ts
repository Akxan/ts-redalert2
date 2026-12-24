import { afterEach, describe, expect, test } from 'bun:test';
import { getPace } from '@/engine/gfx/sway/flagPace';
import { calmSway, sway } from '@/engine/gfx/sway/sway';
import { swayOf } from '@/engine/gfx/sway/swayOf';
import { toSwayPlace } from '@/engine/gfx/sway/swayShader';

afterEach(() => calmSway());

const thing = (name: string) => swayOf({ rules: { name }, tile: { rx: 2, ry: 3 } });

describe('What gives way to the wind', () => {
    test('trees bend, stiff things shake and walls stand firm', () => {
        expect(thing('TREE05')).toEqual({ x: 640, z: 896, give: expect.any(Number) });
        expect(thing('TREE05')!.give).toBeGreaterThan(0);
        for (const name of ['TRFF02', 'CAFNCW', 'FENCE03', 'CRATE', 'BOXES02', 'SIGN01']) {
            expect(thing(name)!.give).toBeLessThan(0);
        }
        for (const name of ['ROCK01', 'GAWALL', 'LUNRK1']) {
            expect(thing(name)).toBeUndefined();
        }
    });
    test('the shader gets the foot of a thing, and for a shadow the height of what throws it', () => {
        const tree = { x: 640, z: 896, give: 0.25 };
        expect(toSwayPlace(tree, 31, 60)).toEqual([640, 896, 0.25, 31 + 60 / 1024]);
        expect(toSwayPlace({ ...tree, height: 58 }, 4.4, -3)).toEqual([640, 896, 58.25, 4]);
    });
});

describe('Pace of flags', () => {
    test('they wave as the wind blows, other buildings follow the match', () => {
        const speed = { value: 2 }, flag = getPace('CAUSFGL', speed);
        expect(getPace('GAPOWR', speed)).toBe(speed);
        expect(flag.value).toBe(2);
        sway.breeze = 2.5;
        expect(flag.value).toBe(5);
        speed.value = 0;
        expect(flag.value).toBe(0);
    });
});
