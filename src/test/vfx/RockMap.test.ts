import { afterEach, describe, expect, test } from 'bun:test';
import { BreachCause } from '@/game/breach/groundTypes';
import { Loose } from '@/game/breach/GroundPlan';
import { getBreachSeconds, getMovedShare, LOOSENING_SECONDS } from '@/engine/vfx/breach/breachTiming';
import { RockMap } from '@/engine/vfx/breach/RockMap';

const WIDTH = 20, FRAME = 1 / 60;
describe('RockMap', () => {
    const map = new RockMap();
    const wait = (seconds: number) => {
        for (let i = 0; i < Math.round(seconds / FRAME); i++) {
            map.update(FRAME);
        }
    };
    /** Red, green and blue of a cell, 0..1. */
    const read = (rx: number, ry: number) => [0, 1, 2].map((channel) => (map.uniforms.uRock.value!.image.data as Uint8Array)[4 * (rx + ry * WIDTH) + channel] / 255);
    afterEach(() => map.close());
    test('cracks grow slowly to their stage and stay there', () => {
        map.open(WIDTH, 10);
        map.crack(3, 4, 0.5);
        wait(0.1);
        const [early] = read(3, 4);
        expect(early).toBeGreaterThan(0.05);
        expect(early).toBeLessThan(0.45);
        wait(3);
        expect(read(3, 4)[0]).toBeCloseTo(0.5, 1);
        expect(read(4, 4)).toEqual([0, 0, 0]);
        map.crack(3, 4, 0.75);
        wait(3);
        expect(read(3, 4)[0]).toBeCloseTo(0.75, 1);
    });
    test('a break is fresh at once, shows no cracks any more and weathers in some minutes', () => {
        map.open(WIDTH, 10);
        map.crack(3, 4, 0.75);
        wait(3);
        map.breakOpen(3, 4, Loose.Rubble);
        wait(1);
        const [crack, fresh, loose] = read(3, 4);
        expect(crack).toBe(0);
        expect(fresh).toBeGreaterThan(0.98);
        expect(loose).toBeGreaterThan(0.9);
        wait(120);
        expect(read(3, 4)[1]).toBeCloseTo(0.5, 1);
        wait(125);
        expect(read(3, 4)[1]).toBe(0);
        expect(read(3, 4)[2]).toBe(1);
    });
    test('does not send the texture again and again while breaks only weather, and never when nothing changes', () => {
        map.open(WIDTH, 10);
        for (let x = 0; x < WIDTH; x++) {
            map.breakOpen(x, 5, Loose.Gravel);
            wait(0.3);
        }
        wait(5);
        const texture = map.uniforms.uRock.value!, before = texture.version;
        wait(10);
        expect(texture.version - before).toBeLessThanOrEqual(11 * WIDTH);
        const frames = new Set<number>();
        for (let i = 0; i < 600; i++) {
            const { version } = texture;
            map.update(FRAME);
            if (texture.version !== version) {
                frames.add(i);
            }
        }
        expect(frames.size).toBeLessThanOrEqual(11);
        wait(260);
        const { version } = texture;
        wait(5);
        expect(texture.version).toBe(version);
    });
    test('is quiet when it is closed or the match stands still', () => {
        map.update(FRAME);
        map.open(WIDTH, 10);
        const { version } = map.uniforms.uRock.value!;
        map.breakOpen(1, 1, Loose.Rubble);
        map.update(0);
        expect(map.uniforms.uRock.value!.version).toBe(version);
    });
});
test('the ground begins to move after a moment and lies still in the end', () => {
    for (const cause of [BreachCause.Collapse, BreachCause.Crush, BreachCause.Advance, BreachCause.Breakthrough, BreachCause.Rock]) {
        expect(getMovedShare(cause, LOOSENING_SECONDS)).toBe(0);
        expect(getMovedShare(cause, getBreachSeconds(cause))).toBeCloseTo(1, 5);
        let last = 0;
        for (let seconds = 0; seconds < 2; seconds += 0.01) {
            const share = getMovedShare(cause, seconds);
            expect(share).toBeGreaterThanOrEqual(last);
            expect(share - last).toBeLessThan(0.06);
            last = share;
        }
    }
});
