import { afterEach, describe, expect, test } from 'bun:test';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { FRONT_LIGHTS } from '@/engine/vfx/fire/grass/FrontLights';
import type { QualityTier } from '@/performance/quality/VisualQuality';
import { createFireScene } from './fireFixture';
import { expectNoErrors, restoreQuality, TILE } from './wreckFixture';

afterEach(() => {
    viewFrame.isSolid = false;
    restoreQuality();
    expectNoErrors();
});
const MIDDLE = 20 * TILE, FRAME = 1 / 60;
/** A wide grass fire, and how bright it makes some places of the ground, worked out as the shader of the lamps does it. */
function burn(tier: QualityTier, seconds: number, onFrame: (light: readonly number[], frame: number) => void, isSolid = true) {
    const scene = createFireScene({ size: 40, tier }), { parts } = scene, { grass, stage, grassView } = parts;
    viewFrame.isSolid = isSolid;
    const spots = Array.from({ length: 49 }, (_, i) => [MIDDLE + (i % 7 - 3) * 200, MIDDLE + (Math.floor(i / 7) - 3) * 200]);
    grass.ignite(MIDDLE, MIDDLE, 150, 12);
    grass.fires[0].budget = 220;
    for (let frame = 0; frame < seconds * 60; frame++) {
        if (frame === 600) {
            // Something explodes beside it: more flames of the same fire.
            grass.ignite(grass.fires[0].x + 300, grass.fires[0].z, 120, 12);
        }
        parts.advance(FRAME);
        stage.begin();
        grassView.draw(FRAME, frame * FRAME, 0);
        stage.end();
        const lamps: number[][] = [];
        stage.lights.light({ add: (...lamp: number[]) => lamps.push(lamp) });
        onFrame(spots.map(([x, z]) => lamps.reduce((sum, [lampX, height, lampZ, reach, , strength]) => {
            const way = Math.hypot(lampX - x, height, lampZ - z), far = way / reach;
            return far >= 1 ? sum : sum + (1 - far) ** 2 * strength * Math.min(1, height / way * 1.1 + 0.3);
        }, 0)), frame);
    }
    return { grass, stage, lights: grassView.lights, draw: (dt: number, time: number) => grassView.draw(dt, time, 0) };
}

describe('the light of a grass fire', () => {
    test('never jumps on the burnt ground, however many flames come and go', () => {
        let before: readonly number[] = [], worst = 0, brightest = 0;
        burn(5, 24, (light) => {
            light.forEach((now, i) => {
                const was = before[i] ?? 0;
                if (now + was > 0.1) {
                    worst = Math.max(worst, Math.abs(now - was) / ((now + was) / 2));
                }
                brightest = Math.max(brightest, now);
            });
            before = light;
        });
        // One lamp in the middle of all flames jumped by 0.72.
        expect(worst).toBeLessThan(0.06);
        expect(brightest).toBeGreaterThan(0.1);
    });
    test('stands where the flames are, not in the middle of what has burnt', () => {
        const { lights, grass: { cells } } = burn(5, 20, () => { });
        const shining = lights.lights.filter(({ square, light }: any) => square >= 0 && light > 0.2);
        expect(shining.length).toBeGreaterThan(1);
        for (const { x, z } of shining) {
            const near = Math.min(...Array.from({ length: cells.count }, (_, i) => Math.hypot(cells.x[i] - x, cells.z[i] - z)));
            expect(near).toBeLessThan(300);
        }
    });
    test('keeps to the limits, stays while the match is paused and goes out softly', () => {
        for (const tier of [1, 2, 3, 4, 5] as QualityTier[]) {
            const { stage, lights, grass, draw } = burn(tier, 6, () => { });
            expect(stage.lights.count).toBeLessThanOrEqual(FRONT_LIGHTS[tier]);
            const lit = () => lights.lights.reduce((sum: number, { square, light }: any) => sum + (square >= 0 ? light : 0), 0), before = lit();
            draw(0, 6);
            expect(lit()).toBe(before);
            expect(before > 0).toBe(FRONT_LIGHTS[tier] > 0);
            grass.clear();
            draw(FRAME, 6);
            expect(lit()).toBeGreaterThanOrEqual(before * 0.95);
            for (let i = 0; i < 300; i++) {
                draw(FRAME, 6);
            }
            expect(lit()).toBe(0);
        }
    });
});
