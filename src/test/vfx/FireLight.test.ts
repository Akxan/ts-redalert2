import { describe, expect, test } from 'bun:test';
import { approachLight, FIRE_SHINE, waver } from '@/engine/vfx/core/fireLight';
const FRAME = 1 / 60;
describe('the light of fires', () => {
    test('wavers, but never jumps from one picture to the next', () => {
        for (const seed of [0, 1.3, 4.7, 8.9]) {
            let least = 9, most = 0, jump = 0, sum = 0;
            for (let i = 0; i < 3600; i++) {
                const now = waver(i * FRAME, seed);
                jump = Math.max(jump, Math.abs(now - waver((i - 1) * FRAME, seed)));
                least = Math.min(least, now);
                most = Math.max(most, now);
                sum += now;
            }
            expect(jump).toBeLessThan(0.016);
            expect(most - least).toBeGreaterThan(0.12);
            expect(most).toBeLessThan(1.13);
            expect(sum / 3600).toBeCloseTo(1, 1);
        }
    });
    test('does not waver alike in all fires', () => {
        expect(Math.abs(waver(2, 0.4) - waver(2, 1.7))).toBeGreaterThan(0.01);
    });
    test('goes on and off little by little', () => {
        let light = 0, frames = 0;
        while (light < FIRE_SHINE && frames < 600) {
            const next = approachLight(light, FIRE_SHINE, FRAME);
            expect(next - light).toBeLessThan(0.05);
            light = next;
            frames++;
        }
        expect(light).toBe(FIRE_SHINE);
        expect(frames).toBeLessThan(30);
        for (frames = 0; light > 0 && frames < 600; frames++) {
            const next = approachLight(light, 0, FRAME);
            expect(light - next).toBeLessThan(0.02);
            light = next;
        }
        expect(light).toBe(0);
        expect(frames).toBeGreaterThan(20);
    });
    test('stays as it is while the match is paused', () => {
        expect(approachLight(0.2, 0.4, 0)).toBe(0.2);
        expect(approachLight(0.2, 0, 0)).toBe(0.2);
    });
});
