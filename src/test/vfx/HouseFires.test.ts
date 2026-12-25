import { afterEach, describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import type { VfxFrame, VfxModule } from '@/engine/vfx/core/VfxContext';
import { Condition } from '@/engine/vfx/hits/HitState';
import type { HitTools } from '@/engine/vfx/hits/HitTools';
import { HouseFires } from '@/engine/vfx/hits/wall/HouseFires';
import { createHitScene, createHouse } from './hitFixture';
import { brightnessAt, judgeLight } from './lampFixture';
import { restoreQuality, TILE } from './wreckFixture';

const MIDDLE = 12 * TILE;
afterEach(restoreQuality);
/** A house with a model that has places for its fires, and how bright they make the ground in front of it in every frame of a screen with 60 pictures per second. */
function createBurningHouse() {
    const scene = createHitScene([]), { ctx, run, system } = scene, house = createHouse(), state = { condition: Condition.Dying, marks: [] as unknown[] };
    const clock = { now: 0 }, fires = new HouseFires({ ctx, hits: clock, surfaces: { show: () => undefined } } as unknown as HitTools);
    const figure = { count: () => 3, locate: (_name: string, place: THREE.Vector3, i: number) => place.set(MIDDLE + i * 110, 60, MIDDLE) };
    system.add({ name: 'house', init: () => { }, update: ({ dt }: VfxFrame) => { clock.now += dt; fires.update(house, figure as any, state as any, dt); } } as VfxModule);
    const watch = (seconds: number) => Array.from({ length: seconds * 60 }, () => {
        run(1 / 60);
        return brightnessAt(ctx.lamps, MIDDLE + 60, 0, MIDDLE + 20);
    });
    return { ...scene, state, watch };
}

describe('the light of a burning house', () => {
    test('wavers softly, or the ground beside the house flickers', () => {
        const { watch } = createBurningHouse();
        const kindled = watch(5), burning = watch(20);
        expect(judgeLight(burning).mean).toBeGreaterThan(1.06);
        for (const seen of [kindled, burning]) {
            // It jumped by up to 12 %, eight times per second.
            expect(judgeLight(seen).worst).toBeLessThan(0.02);
        }
    });
    test('goes out softly when the house is repaired', () => {
        const { watch, state } = createBurningHouse();
        watch(6);
        state.condition = Condition.Healthy;
        const seen = watch(12);
        expect(judgeLight(seen).worst).toBeLessThan(0.02);
        expect(seen.at(-1)).toBe(1);
    });
});
