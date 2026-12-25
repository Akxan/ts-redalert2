import { afterEach, describe, expect, test } from 'bun:test';
import { HitSource } from '@/engine/vfx/hits/HitSource';
import { createHitScene, createTank } from './hitFixture';
import { brightnessAt, judgeLight } from './lampFixture';
import { restoreQuality, TILE } from './wreckFixture';

const MIDDLE = 12 * TILE;
afterEach(restoreQuality);

describe('the light of a burning hull', () => {
    test('follows its flames softly and goes out softly, or the ground beside it flickers', () => {
        const tank = createTank(), { ctx, run, strike, hits, getMarks } = createHitScene([tank]);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            strike(tank, HitSource.Flame, 0.9, { dx, dz });
            run(0.2);
        }
        expect(getMarks(tank).length).toBeGreaterThan(1);
        const watch = (seconds: number, each?: () => void) => Array.from({ length: Math.round(seconds * 60) }, () => {
            each?.();
            run(1 / 60);
            return brightnessAt(ctx.lamps, MIDDLE + 60, 0, MIDDLE + 40);
        });
        // A flame thrower keeps it burning.
        const burning = watch(8, () => (hits.state.find(tank)!.burning = 3));
        const after = watch(8);
        expect(judgeLight(burning).mean).toBeGreaterThan(1.05);
        // It jumped by up to 13 %, at random moments.
        expect(judgeLight(burning).worst).toBeLessThan(0.02);
        expect(judgeLight(after).worst).toBeLessThan(0.02);
        expect(after.at(-1)).toBe(1);
    });
});
