import { describe, expect, test } from 'bun:test';
import { clearance, placeBehind } from '@/tools/models/placeBehind';

const MIDDLE = { x: 40, z: -25 }, REACH = 20, SHOULDERS = 16;
/** Where somebody at a place stands for the viewer: how far to the side, and how far in front of the middle. */
function see({ x, z }: { x: number; z: number }, yaw: number) {
    const turn = Math.PI / 4 + yaw, dx = x - MIDDLE.x, dz = z - MIDDLE.z;
    return { aside: Math.abs(dx * Math.cos(turn) - dz * Math.sin(turn)), inFront: dx * Math.sin(turn) + dz * Math.cos(turn) };
}

describe('the place of the person beside a low exhibit', () => {
    const views = Array.from({ length: 24 }, (_, i) => i * Math.PI / 12 - Math.PI);

    test('nobody comes between it and the viewer while the view swings by a radian', () => {
        for (const yaw of views) {
            const spot = placeBehind(MIDDLE, REACH, yaw);
            for (let swing = -1; swing <= 1; swing += 0.1) {
                const { aside, inFront } = see(spot, yaw + swing);
                expect(inFront < 0 || aside > REACH + SHOULDERS).toBe(true);
            }
        }
    });

    test('the shadow falls beside it', () => {
        for (const yaw of views) {
            expect(clearance(placeBehind(MIDDLE, REACH, yaw), MIDDLE)).toBeGreaterThan(REACH + SHOULDERS / 2);
        }
    });
});
