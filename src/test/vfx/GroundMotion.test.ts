import { describe, expect, test } from 'bun:test';
import { Coords } from '@/game/Coords';
import { BreachCause } from '@/game/breach/groundTypes';
import { TheaterType } from '@/engine/TheaterType';
import { getBreachSeconds, getMovedShare, LOOSENING_SECONDS } from '@/engine/vfx/breach/breachTiming';
import { GroundModel } from '@/engine/vfx/core/GroundModel';
import { createMap } from './fixture';

const LEVEL = Coords.tileHeightToWorld(1), FRAME = 1 / 60, SIZE = 12;
/** High ground from column 6 on, four levels above the rest. */
function createCliff() {
    const world = createMap(SIZE, (rx) => ({ z: rx >= 6 ? 4 : 0 }));
    const ground = new GroundModel(world.map, TheaterType.Temperate);
    const change = (rx: number, ry: number, z: number, rampType = 0, cause?: BreachCause) => {
        const tile = world.getTile(rx, ry)!;
        Object.assign(tile, { z, rampType });
        ground.reshape([tile], cause);
    };
    const wait = (seconds: number) => {
        for (let i = 0; i < Math.round(seconds / FRAME); i++) {
            ground.motion.advance(FRAME);
        }
    };
    return { ...world, ground, change, wait };
}
const middle = (cell: number) => (cell + 0.5) * 256;

describe('GroundMotion', () => {
    test('shows the ground on its way by the curve of all other things of a collapse', () => {
        const { ground, change, wait } = createCliff();
        change(6, 5, 0, 0, BreachCause.Collapse);
        const at = () => ground.mapY(middle(6), middle(5)) / LEVEL;
        expect(ground.levelY(middle(6), middle(5))).toBe(0);
        expect(at()).toBeCloseTo(4, 3);
        wait(LOOSENING_SECONDS - 0.02);
        expect(at()).toBeCloseTo(4, 3);
        for (let age = LOOSENING_SECONDS - 0.02; age < getBreachSeconds(BreachCause.Collapse); age += FRAME) {
            expect(at()).toBeCloseTo(4 * (1 - getMovedShare(BreachCause.Collapse, age)), 0);
            ground.motion.advance(FRAME);
        }
        wait(0.1);
        expect(ground.motion.isMoving).toBe(false);
        expect(at()).toBe(0);
        // Its neighbour has never moved.
        expect(ground.mapY(middle(7), middle(5)) / LEVEL).toBeCloseTo(4, 3);
    });
    test('without a cause it is there at once', () => {
        const { ground, change } = createCliff();
        change(6, 5, 1);
        expect(ground.motion.isMoving).toBe(false);
        expect(ground.mapY(middle(6), middle(5)) / LEVEL).toBeCloseTo(1, 3);
    });
    test('goes on from where it is shown when it breaks once more, without a jump', () => {
        const { ground, change, wait } = createCliff();
        change(6, 5, 2, 0, BreachCause.Collapse);
        wait(0.8);
        const before = ground.mapY(middle(6), middle(5));
        expect(before / LEVEL).toBeGreaterThan(2);
        expect(before / LEVEL).toBeLessThan(4);
        change(6, 5, 0, 0, BreachCause.Advance);
        expect(ground.mapY(middle(6), middle(5))).toBeCloseTo(before, 2);
        wait(2);
        expect(ground.mapY(middle(6), middle(5))).toBe(0);
    });
    test('two changes in one tick are one way', () => {
        const { ground, change } = createCliff();
        change(6, 5, 2, 0, BreachCause.Collapse);
        change(6, 5, 1, 0, BreachCause.Breakthrough);
        expect(ground.mapY(middle(6), middle(5)) / LEVEL).toBeCloseTo(4, 3);
        expect(ground.levelY(middle(6), middle(5)) / LEVEL).toBeCloseTo(1, 3);
    });
    test('a cell that only gets another surface does not stand still on its way', () => {
        const { ground, change, wait } = createCliff();
        change(6, 5, 0, 0, BreachCause.Collapse);
        wait(1);
        change(6, 5, 0, 0, BreachCause.Crush);
        wait(getBreachSeconds(BreachCause.Collapse) - 1 + 0.05);
        expect(ground.motion.isMoving).toBe(false);
    });
    test('corners, slope and height agree while it moves', () => {
        const { ground, change, wait } = createCliff();
        change(6, 5, 1, 1, BreachCause.Collapse);
        wait(0.7);
        const corners = [0, 0, 0, 0], slope = { x: 0, y: 0 };
        ground.shownCorners(6 + 5 * SIZE, corners);
        const inset = 0.001, at = (fx: number, fz: number) => ground.mapY((6 + fx) * 256, (5 + fz) * 256);
        expect(at(inset, 1 - inset)).toBeCloseTo(corners[0], 0);
        expect(at(inset, inset)).toBeCloseTo(corners[1], 0);
        expect(at(1 - inset, inset)).toBeCloseTo(corners[2], 0);
        expect(at(1 - inset, 1 - inset)).toBeCloseTo(corners[3], 0);
        for (const [fx, fz] of [[0.2, 0.7], [0.7, 0.2]]) {
            ground.slope((6 + fx) * 256, (5 + fz) * 256, slope);
            expect(at(fx + 1 / 64, fz) - at(fx, fz)).toBeCloseTo(slope.x * 4, 2);
            expect(at(fx, fz + 1 / 64) - at(fx, fz)).toBeCloseTo(slope.y * 4, 2);
        }
    });
    test('what stands on it is shown on it, what flies stays where it is', () => {
        const { ground, change, wait } = createCliff();
        change(6, 5, 0, 0, BreachCause.Collapse);
        wait(0.6);
        const x = middle(6), z = middle(5);
        // The match has a unit on the new ground at once.
        expect(ground.shownY(x, z, 0)).toBeCloseTo(ground.mapY(x, z), 3);
        expect(ground.shownY(x, z, 600)).toBe(600);
    });
    test('hands only the rows that move to the graphics card, and nothing when all is still', () => {
        const { ground, change, wait } = createCliff();
        change(6, 5, 0, 0, BreachCause.Collapse);
        change(7, 5, 0, 0, BreachCause.Collapse);
        change(3, 8, 1, 0, BreachCause.Collapse);
        const { uLag, uLagging } = ground.motion.uniforms, texture = uLag.value!;
        expect(uLagging.value).toBe(1);
        // The first time it needs everything.
        expect(texture.updateRanges).toHaveLength(0);
        texture.onUpdate!(texture);
        ground.motion.advance(FRAME);
        expect(texture.updateRanges).toEqual([{ start: 4 * (6 + 5 * SIZE), count: 8 }, { start: 4 * (3 + 8 * SIZE), count: 4 }]);
        // One picture was left out: nothing of it may be lost.
        ground.motion.advance(FRAME);
        expect(texture.updateRanges).toHaveLength(4);
        const data = texture.image.data as Float32Array;
        expect(data[4 * (6 + 5 * SIZE)]).toBeCloseTo(4 * LEVEL, 0);
        expect(data[4 * (3 + 8 * SIZE)]).toBeCloseTo(-LEVEL, 0);
        wait(2);
        expect(uLagging.value).toBe(0);
        expect(data.every((value) => value === 0)).toBe(true);
        const { version } = texture;
        wait(1);
        expect(texture.version).toBe(version);
    });
    test('does not gather ranges for ever when nobody draws with it', () => {
        const { ground, change, wait } = createCliff();
        change(6, 5, 0, 0, BreachCause.Collapse);
        const texture = ground.motion.uniforms.uLag.value!;
        texture.onUpdate!(texture);
        for (let i = 0; i < 20; i++) {
            change(6, 5, i % 2 ? 0 : 4, 0, BreachCause.Collapse);
            wait(2);
        }
        expect(texture.updateRanges.length).toBeLessThanOrEqual(1024);
    });
    test('stands still while the match is paused', () => {
        const { ground, change, wait } = createCliff();
        change(6, 5, 0, 0, BreachCause.Collapse);
        wait(0.6);
        const before = ground.mapY(middle(6), middle(5));
        ground.motion.advance(0);
        expect(ground.mapY(middle(6), middle(5))).toBe(before);
        expect(ground.motion.touched).toHaveLength(0);
    });
    test('what lies on it goes down by the same steps', () => {
        const { ground, change } = createCliff();
        change(6, 5, 1, 1, BreachCause.Collapse);
        change(3, 5, 1, 0, BreachCause.Collapse);
        const places = [[6.2, 5.7], [6.9, 5.1], [3.5, 5.5], [7.5, 5.5]].map(([x, z]) => ({ x: x * 256, z: z * 256, y: ground.mapY(x * 256, z * 256) }));
        for (let i = 0; i < 100; i++) {
            ground.motion.advance(FRAME);
            for (const place of places) {
                place.y += ground.motion.stepAt(place.x, place.z);
                expect(place.y).toBeCloseTo(ground.mapY(place.x, place.z), 1);
            }
        }
        expect(ground.motion.isMoving).toBe(false);
        expect(ground.motion.stepAt(places[0].x, places[0].z)).toBe(0);
        expect(places[0].y).toBeCloseTo(ground.levelY(places[0].x, places[0].z), 1);
    });
    test('the old surface goes halfway, once for every blow', () => {
        const { ground, change } = createCliff(), { motion } = ground, turned: [number, number][] = [];
        const wait = (seconds: number) => {
            for (let i = 0; i < Math.round(seconds / FRAME); i++) {
                motion.advance(FRAME);
                motion.turned.forEach((index) => turned.push([index, ground.mapY(middle(index % SIZE), middle(Math.floor(index / SIZE))) / LEVEL]));
            }
        };
        change(6, 5, 0, 0, BreachCause.Collapse);
        wait(2);
        expect(turned.map(([index]) => index)).toEqual([6 + 5 * SIZE]);
        expect(turned[0][1]).toBeGreaterThan(1.7);
        expect(turned[0][1]).toBeLessThan(2.3);
        // It does not have to move for that.
        turned.length = 0;
        change(6, 5, 0, 0, BreachCause.Crush);
        wait(2);
        expect(turned).toHaveLength(1);
        // Blows that follow each other quickly do not put it off.
        turned.length = 0;
        for (let i = 0; i < 6; i++) {
            change(7, 5, i % 2, 0, BreachCause.Collapse);
            wait(0.2);
        }
        expect(turned.length).toBeGreaterThan(0);
    });
    test('without a cause the new surface is there in the next frame, also in a pause', () => {
        const { ground, change } = createCliff();
        change(6, 5, 1);
        ground.motion.advance(0);
        expect(ground.motion.turned).toEqual([6 + 5 * SIZE]);
        ground.motion.advance(0);
        expect(ground.motion.turned).toEqual([]);
    });
});
