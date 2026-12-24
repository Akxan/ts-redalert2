import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import type { Doll } from '@/engine/vfx/gore/doll/Doll';
import type { Dolls } from '@/engine/vfx/gore/doll/Dolls';
import { measureWay, PIECE } from '@/engine/vfx/gore/doll/pieces';
import { FakeView, hasPeople } from './dollFixture';
import { createGore, createLook } from './goreFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    expect(errors.mock.calls).toEqual([]);
    errors.mockClear();
});
const MIDDLE = 1152;
const out = new Float64Array(3);
/** World units between the two pieces of two bodies that are closest to each other. */
const measure = (one: Doll, other: Doll) => {
    let least = Infinity;
    for (let i = 0; i < one.pieces.length; i += PIECE) {
        for (let n = 0; n < other.pieces.length; n += PIECE) {
            if (one.pieces[i + 6] && other.pieces[n + 6]) {
                least = Math.min(least, measureWay(one.pieces, i, other.pieces, n, out));
            }
        }
    }
    return least;
};
/** World units from the ground to the lowest piece of a body. */
const measureHeight = ({ pieces }: Doll, floorY: (x: number, z: number) => number) => {
    let least = Infinity;
    for (let i = 0; i < pieces.length; i += PIECE) {
        for (const at of pieces[i + 6] ? [i, i + 3] : []) {
            least = Math.min(least, pieces[at + 1] - pieces[i + 6] - floorY(pieces[at], pieces[at + 2]));
        }
    }
    return least;
};
/** Several people fall from almost the same place. */
function createHeap(seed: number, count: number, isCrater = false) {
    const scene = createGore(16), { ground } = scene.ctx, random = new VfxRandom(seed), dolls: Dolls = (scene.module as any).corpses.dolls;
    new FakeView(scene.ctx);
    if (isCrater) {
        ground.relief = (x, z) => -50 * Math.max(0, 1 - ((x - MIDDLE) ** 2 + (z - MIDDLE) ** 2) / 120 ** 2);
    }
    const bodies: Doll[] = [];
    const update = () => {
        bodies.forEach((doll) => doll.hold());
        dolls.update(1 / 60);
    };
    const add = (x: number, z: number, lift: number, turn = random.spread(2)) => {
        const doll = dolls.make(createLook(bodies.length % 3 ? 'GI' : 'CONS'), { x, y: ground.floorY(x, z, 0) + lift, z }, random.int(0, 7))!;
        doll.stand(doll, doll.facing, 'Ready');
        bodies.push(doll);
        update();
        const limp = doll.letGo()!;
        limp.twirl(turn, 0, turn ? random.spread(2) : 0, limp.middle);
        return doll;
    };
    for (let i = 0; i < count; i++) {
        add(MIDDLE + random.spread(35), MIDDLE + random.spread(35), i * 30);
    }
    return {
        bodies, dolls, add, floorY: (x: number, z: number) => ground.floorY(x, z, 0),
        /** @returns Seconds until everybody lies still */
        rest(most = 20): number {
            let seconds = 0;
            do {
                update();
                seconds += 1 / 60;
            } while (seconds < most && bodies.some((doll) => doll.limp || doll.isUnsupported));
            return seconds;
        },
    };
}

describe.skipIf(!hasPeople)('bodies that fall onto each other', () => {
    test('the way between two pieces', () => {
        const piece = (...numbers: number[]) => Float64Array.from(numbers);
        const flat = piece(-10, 0, 0, 10, 0, 0, 3);
        // Above it and across, beside its end, along it, and right in it.
        expect(measureWay(piece(2, 9, -10, 2, 9, 10, 2), 0, flat, 0, out)).toBeCloseTo(4);
        expect([...out]).toEqual([0, 1, 0]);
        expect(measureWay(piece(20, 0, 0, 30, 0, 0, 2), 0, flat, 0, out)).toBeCloseTo(5);
        expect([...out]).toEqual([1, 0, 0]);
        expect(measureWay(piece(-10, 0, -6, 10, 0, -6, 1), 0, flat, 0, out)).toBeCloseTo(2);
        expect([...out]).toEqual([0, 0, -1]);
        expect(measureWay(flat, 0, flat, 0, out)).toBeCloseTo(-6);
        expect([...out]).toEqual([0, 1, 0]);
        // Without any length.
        expect(measureWay(piece(0, 8, 0, 0, 8, 0, 1), 0, piece(0, 0, 0, 0, 0, 0, 1), 0, out)).toBeCloseTo(6);
    });
    test('nobody lies in somebody else, on flat ground and in a crater', () => {
        for (const isCrater of [false, true]) {
            for (let seed = 1; seed <= 6; seed++) {
                const heap = createHeap(seed, 5, isCrater), seconds = heap.rest(), what = `${isCrater} ${seed}`;
                expect([what, seconds < 15]).toEqual([what, true]);
                heap.bodies.forEach((one, i) => heap.bodies.slice(i + 1).forEach((other) => expect([what, measure(one, other) > -3]).toEqual([what, true])));
            }
        }
    });
    test('whoever lay on somebody comes down when the ground takes that one in', () => {
        let wereOnHim = 0;
        const findMiddle = ({ pieces }: Doll) => pieces.reduce((sum, y, i) => i % PIECE === 1 || i % PIECE === 4 ? sum + y : sum, 0) / pieces.length * PIECE / 2;
        for (let seed = 1; seed <= 12; seed++) {
            const heap = createHeap(seed, 1), [lower] = heap.bodies;
            heap.rest();
            const upper = heap.add(lower.x, lower.z, 40);
            heap.rest();
            if (upper.isUnsupported) {
                throw new Error('he moves although nothing has happened');
            }
            const before = findMiddle(upper);
            lower.sink(0.01);
            if (upper.isUnsupported) {
                wereOnHim++;
                heap.rest();
                expect(findMiddle(upper)).toBeLessThan(before + 0.5);
            }
            expect(measureHeight(upper, heap.floorY)).toBeLessThan(1);
        }
        expect(wereOnHim).toBeGreaterThan(5);
    });
    test('the ground takes in all of somebody who lies on a heap, and not only the depth of one body', () => {
        for (let seed = 1; seed <= 6; seed++) {
            const heap = createHeap(seed, 5);
            heap.rest();
            const { bodies: [upper] } = { bodies: [...heap.bodies].sort((a, b) => measureHeight(b, heap.floorY) - measureHeight(a, heap.floorY)) };
            for (let share = 0; share <= 1; share += 0.05) {
                upper.sink(share);
                heap.rest(0.01);
            }
            upper.sink(1);
            heap.rest(0.01);
            for (let i = 0; i < upper.pieces.length; i += PIECE) {
                for (const at of upper.pieces[i + 6] ? [i, i + 3] : []) {
                    expect(upper.pieces[at + 1] + upper.pieces[i + 6]).toBeLessThan(0.5);
                }
            }
        }
    });
    test('nobody lies on somebody who is flat, sinks or stands', () => {
        const heap = createHeap(1, 4);
        heap.rest();
        const [flat, sinking, standing, whole] = heap.bodies;
        flat.flatten();
        sinking.sink(0.2);
        standing.isDown = false;
        expect([flat, sinking, standing, whole].map(({ isSolid }) => isSolid)).toEqual([false, false, false, true]);
    });
});
