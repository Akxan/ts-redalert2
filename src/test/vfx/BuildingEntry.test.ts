import { describe, expect, test } from 'bun:test';
import { BuildingEntry } from '@/engine/vfx/combat/BuildingEntry';
import type { MatchObject } from '@/engine/vfx/combat/matchTypes';
import type { Point } from '@/engine/vfx/combat/Shot';
import type { PictureSource } from '@/engine/vfx/life/Pictures';
import { createPictureFile, createTower, TOWER, toScreen } from './towerFixture';

const entry = new BuildingEntry({ imageFinder: { tryFind: (name: string) => (name === 'TOWER' ? createPictureFile() : undefined) } } as PictureSource);
const MIDDLE = TOWER.position;
/** Places on a straight line, the last one half a step before the end. */
function fly(from: Point, to: Point, steps = 30): Point[] {
    return Array.from({ length: steps }, (_, i) => {
        const share = i / steps;
        return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, z: from.z + (to.z - from.z) * share };
    });
}

describe('where a shot goes into the picture of a building', () => {
    test('level shots hit the slim tower and not the edge of its foundation', () => {
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, -0.7], [-0.7, 0.7]]) {
            const end = { ...MIDDLE, y: 500 };
            const start = { x: end.x + dx * 1500, y: 500, z: end.z + dz * 1500 };
            const hit = entry.find(createTower(), fly(start, end), end)!;
            const at = toScreen(hit);
            expect(Math.abs(at.x)).toBeLessThanOrEqual(TOWER.halfWidth);
            // On the side where it came from, and at the height where it was seen to fly.
            expect(Math.sign(at.x)).toBe(Math.sign(toScreen({ x: start.x, y: 0, z: start.z }).x));
            expect(Math.abs(at.x)).toBeGreaterThanOrEqual(TOWER.halfWidth - 4);
            const seen = toScreen({ x: end.x, y: 500, z: end.z }).y + at.x * ((dx + dz) / (dx - dz)) / 2;
            expect(Math.abs(at.y - seen)).toBeLessThan(2);
        }
    });

    test('a shot from the front hits the front, one from behind shows where it crosses the back wall', () => {
        const end = { ...MIDDLE, y: 60 };
        const front = entry.find(createTower(), fly({ x: end.x + 1000, y: 300, z: end.z + 1000 }, end), end)!;
        const behind = entry.find(createTower(), fly({ x: end.x - 1000, y: 900, z: end.z - 1000 }, end), end)!;
        expect(front.x + front.z).toBeGreaterThan(MIDDLE.x + MIDDLE.z);
        expect(toScreen(behind).y).toBeLessThan(toScreen(front).y);
        const share = 256 / 1000;
        const wall = toScreen({ x: end.x - 256, y: 60 + 840 * share, z: end.z - 256 });
        expect(Math.abs(toScreen(behind).x)).toBeLessThan(2);
        expect(Math.abs(toScreen(behind).y - wall.y)).toBeLessThan(5);
    });

    test('a bomb hits the picture above the place where the match lets it end', () => {
        const hit = entry.find(createTower(), [{ ...MIDDLE, y: 1100 }], MIDDLE)!;
        expect(Math.abs(toScreen(hit).x)).toBeLessThan(2);
        expect(Math.abs(toScreen(hit).y - TOWER.top)).toBeLessThan(4);
    });

    test('small gaps like windows do not let a shot through', () => {
        const end = { ...MIDDLE, y: 500 };
        const way = fly({ x: end.x + 1500, y: 500, z: end.z }, end);
        const whole = entry.find(createTower(), way, end)!;
        const windows = new BuildingEntry({ imageFinder: { tryFind: () => createPictureFile((x) => Math.abs(x) !== 5) } } as unknown as PictureSource);
        expect(windows.find(createTower(), way, end)).toEqual(whole);
    });

    test('is undefined where nothing of the building is drawn or its picture is missing', () => {
        const beside = { x: MIDDLE.x + 200, y: 0, z: MIDDLE.z - 200 };
        expect(entry.find(createTower(), [{ ...beside, y: 300 }], beside)).toBeUndefined();
        expect(entry.find(createTower({ imageName: 'UNKNOWN' }), [{ ...MIDDLE, y: 900 }], MIDDLE)).toBeUndefined();
        expect(entry.find({ position: { worldPosition: MIDDLE } } as MatchObject, [{ ...MIDDLE, y: 900 }], MIDDLE)).toBeUndefined();
    });
});
