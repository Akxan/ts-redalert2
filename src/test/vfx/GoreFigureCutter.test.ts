import { describe, expect, test } from 'bun:test';
import { IndexedCanvas } from '@/engine/vfx/core/IndexedCanvas';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import {
    behead, countPixels, coverWithSnow, crush, cutAnimal, cutHuman, findOutline, foreshorten, isWide, layDown, Limb, LIMBS,
    SNOW_STAGES, submerge, type Inks,
} from '@/engine/vfx/gore/figureCutter';
import { drawChute, drawStandIn } from '@/engine/vfx/gore/goreSprites';
import { emptyChute } from '@/engine/vfx/gore/parachute';

const INKS: Inks = { blood: [250, 251, 252, 253], snow: [240, 241, 242], foam: 230 };
const isBlood = (color: number) => INKS.blood.includes(color);
const isSnow = (color: number) => INKS.snow.includes(color);
const count = (image: IndexedCanvas, matches: (color: number) => boolean) => image.data.reduce((sum, color) => sum + (matches(color) ? 1 : 0), 0);
const human = drawStandIn(false);
const dog = drawStandIn(true);

describe('cutting a soldier', () => {
    const parts = cutHuman(human, INKS)!;

    test('gives every limb, each smaller than the whole and with a red cut', () => {
        expect(parts).toHaveLength(LIMBS);
        for (const part of parts) {
            expect(countPixels(part)).toBeGreaterThan(3);
            expect(countPixels(part)).toBeLessThan(countPixels(human) * 0.6);
            expect(count(part, isBlood)).toBeGreaterThan(0);
        }
        expect(countPixels(parts[Limb.Torso])).toBeGreaterThan(countPixels(parts[Limb.LeftArm]));
    });

    test('uses only colours of the soldier and of the wound', () => {
        const own = new Set(human.data);
        for (const part of parts) {
            expect([...part.data].every((color) => own.has(color) || isBlood(color))).toBe(true);
        }
    });

    test('loses little of the figure', () => {
        const kept = parts.reduce((sum, part) => sum + count(part, (color) => color !== 0 && !isBlood(color)), 0);
        expect(kept).toBeGreaterThan(countPixels(human) * 0.7);
    });

    test('works for figures with a gun that sticks out, and gives up on what is no figure', () => {
        const armed = new IndexedCanvas(human.width + 8, human.height);
        armed.map((x, y) => human.get(x, y) || (y === 11 && x > 8 && x < 22 ? 9 : 0));
        expect(cutHuman(armed, INKS)).toHaveLength(LIMBS);
        const dot = new IndexedCanvas(12, 12);
        expect(cutHuman(dot, INKS)).toBeUndefined();
        dot.rect(5, 5, 2, 2, 1);
        expect(cutHuman(dot, INKS)).toBeUndefined();
        expect(cutAnimal(dot, INKS)).toBeUndefined();
    });
});

describe('other pictures of the dead', () => {
    test('an animal is recognised by its shape and has parts of its own', () => {
        expect([isWide(human), isWide(dog)]).toEqual([false, true]);
        expect(cutAnimal(dog, INKS)).toHaveLength(LIMBS);
    });

    test('a lying body is wider than tall and has about the size of a standing one', () => {
        for (const angle of [0.42, -0.36]) {
            const { left, right, top, bottom } = findOutline(layDown(human, angle))!;
            expect(right - left).toBeGreaterThan((bottom - top) * 1.2);
        }
        const share = countPixels(layDown(human, 0.42)) / countPixels(human);
        expect(share).toBeGreaterThan(0.5);
        expect(share).toBeLessThan(1);
    });

    test('a headless body ends at a red neck', () => {
        const body = behead(human, INKS);
        const { top } = findOutline(human)!;
        expect(findOutline(body)!.top).toBeGreaterThan(top + 2);
        expect(count(body, isBlood)).toBeGreaterThan(2);
        expect(body.get(Math.floor(human.width / 2), findOutline(human)!.bottom)).toBe(human.get(Math.floor(human.width / 2), findOutline(human)!.bottom));
    });

    test('a crushed body is partly red but still wears its colours', () => {
        const lying = layDown(human, 0.42, 0.5);
        const flat = crush(lying, INKS, new VfxRandom(3));
        const red = count(flat, isBlood) / countPixels(flat);
        expect(red).toBeGreaterThan(0.2);
        expect(red).toBeLessThan(0.8);
    });

    test('snow covers more with every stage', () => {
        const lying = layDown(human, 0.42);
        let before = 0;
        for (let stage = 1; stage <= SNOW_STAGES; stage++) {
            const image = coverWithSnow(lying, stage, INKS, new VfxRandom(3));
            const share = count(image, isSnow) / countPixels(image);
            expect(share).toBeGreaterThan(before);
            before = share;
        }
        expect(before).toBeGreaterThan(0.8);
    });

    test('water hides the lower side of a floating body', () => {
        const lying = layDown(human, 0.42);
        const wet = submerge(lying, INKS);
        expect(countPixels(wet)).toBeLessThan(countPixels(lying));
        expect(findOutline(wet)!.bottom).toBeLessThan(findOutline(lying)!.bottom);
        expect(count(wet, (color) => color === INKS.foam)).toBeGreaterThan(0);
    });

    test('an empty parachute caves in where it is, and lies flat in the end', () => {
        const chute = drawChute();
        const whole = findOutline(chute)!;
        const { flutter, cloth, rise } = emptyChute(chute)!;
        expect(flutter).toHaveLength(4);
        for (const view of flutter) {
            const { top, bottom } = findOutline(view)!;
            const topOfWhole = chute.height / 2 - whole.top;
            expect(Math.abs(rise + view.height / 2 - top - topOfWhole)).toBeLessThanOrEqual(1);
            expect(bottom - top).toBeLessThan((whole.bottom - whole.top) * 0.85);
        }
        const lying = findOutline(cloth)!;
        expect(lying.bottom - lying.top).toBeLessThan(10);
        expect(lying.right - lying.left).toBeGreaterThan(28);
        expect(emptyChute(new IndexedCanvas(20, 20))).toBeUndefined();
    });

    test('empty pictures stay empty', () => {
        const empty = new IndexedCanvas(8, 8);
        for (const image of [layDown(empty, 1), submerge(empty, INKS), foreshorten(empty, 0.5), crush(empty, INKS, new VfxRandom(1))]) {
            expect(countPixels(image)).toBe(0);
        }
    });
});
