import { describe, expect, test } from 'bun:test';
import { LightState } from '@/engine/view3d/light/LightState';
import { FLAT, PRESS_SIZE, PressMap } from '@/tools/models/PressMap';
import { setLight } from '@/tools/models/stageLight';

/** Share 0..1 at a place of the world. */
function read(map: PressMap, x: number, z: number): number {
    const { area } = map, column = Math.floor((x - area.x) / area.z * PRESS_SIZE), row = Math.floor((z - area.y) / area.w * PRESS_SIZE);
    return (map.texture.image.data as Uint8Array)[row * PRESS_SIZE + column] / 255;
}
function square(map: PressMap, half: number): void {
    map.cover(-half, -half, half, -half, half, half);
    // The other way round: triangles of a model turn both ways.
    map.cover(-half, -half, -half, half, half, half);
}

describe('PressMap', () => {
    test('nothing grows where something stands, and the grass around it lies flat', () => {
        const map = new PressMap();
        map.clear(0, 0, 4000);
        square(map, 200);
        map.settle(40, 80);
        expect(read(map, 0, 0)).toBe(1);
        expect(read(map, 160, -160)).toBe(1);
        expect(read(map, 225, 0)).toBeCloseTo(FLAT, 1);
        const rising = read(map, 280, 0);
        expect(rising).toBeGreaterThan(0);
        expect(rising).toBeLessThan(FLAT * 0.8);
        expect(read(map, 400, 0)).toBe(0);
    });

    test('covers both halves of a square without a gap', () => {
        const map = new PressMap();
        map.clear(0, 0, 4000);
        square(map, 100);
        map.settle(8, 8);
        for (let at = -95; at < 96; at += 5) {
            expect(read(map, at, at)).toBeGreaterThan(Math.abs(at) > 65 ? FLAT * 1.5 : 0.99);
        }
    });

    test('the bare ground below a thing has a ragged edge', () => {
        const map = new PressMap();
        map.clear(0, 0, 4000);
        square(map, 200);
        map.settle(40, 80);
        // How far the ground is bare in every row, seen from the middle.
        const ends = Array.from({ length: 40 }, (_, i) => {
            let x = 0;
            while (read(map, x, i * 8 - 160) === 1) {
                x += 4;
            }
            return x;
        });
        expect(Math.min(...ends)).toBeGreaterThan(160);
        expect(Math.max(...ends)).toBeLessThanOrEqual(204);
        expect(new Set(ends).size).toBeGreaterThan(3);
    });

    test('a thin thing leaves a trace as well', () => {
        const map = new PressMap();
        map.clear(0, 0, 4000);
        map.cover(-60, 0, 60, 0, 60, 1);
        map.settle(8, 8);
        for (let x = -55; x < 56; x += 10) {
            expect(Math.max(read(map, x, -3), read(map, x, 1), read(map, x, 5))).toBeGreaterThan(FLAT * 1.5);
        }
    });

    test('people only press the grass down', () => {
        const map = new PressMap();
        map.clear(0, 0, 4000);
        map.settle(8, 8);
        map.tread(300, 100, 80);
        expect(read(map, 300, 100)).toBeCloseTo(FLAT, 1);
        expect(read(map, 400, 100)).toBe(0);
    });

    test('ruts follow the way of the vehicle and grow over, footprints of what stands stay', () => {
        const map = new PressMap();
        map.clear(0, 0, 4000);
        square(map, 100);
        map.settle(8, 8);
        map.drive(800, 0, Math.PI / 4, 200, 30, 0.6);
        // An angle of 45 degrees leads along +x and -z.
        expect(read(map, 900, -100)).toBeCloseTo(0.6, 1);
        expect(read(map, 900, 100)).toBe(0);
        map.step(-800, 0, 30, 0.2);
        expect(read(map, -800, 0)).toBeCloseTo(0.2, 1);
        for (let i = 0; i < 200; i++) {
            map.update(0.31);
        }
        expect(read(map, 900, -100)).toBe(0);
        expect(read(map, -800, 0)).toBe(0);
        expect(read(map, 0, 0)).toBe(1);
    });

    test('ignores what lies outside of its area', () => {
        const map = new PressMap();
        map.clear(0, 0, 4000);
        map.drive(90000, 0, 0, 200, 30, 0.6);
        map.step(-90000, 0, 30, 0.6);
        map.cover(90000, 0, 91000, 0, 91000, 500);
        expect((map.texture.image.data as Uint8Array).some((value) => value > 0)).toBe(false);
    });
});

describe('light of the stage', () => {
    const light = new LightState();
    const brightness = (hour: number) => {
        setLight(light, hour);
        return light.sun.x + light.sun.y + light.sun.z;
    };

    test('gets darker towards the night, lamps go on', () => {
        expect(brightness(0)).toBeGreaterThan(brightness(0.5));
        expect(brightness(0.5)).toBeGreaterThan(brightness(1));
        expect(setLight(light, 0)).toBe(0);
        expect(setLight(light, 1)).toBe(1);
        expect(setLight(light, 0.25)).toBeGreaterThan(0);
    });

    test('stays within its limits', () => {
        expect(brightness(-3)).toBe(brightness(0));
        expect(brightness(7)).toBe(brightness(1));
    });
});
