import { describe, expect, test } from 'bun:test';
import { MASTER_COLORS } from '@/engine/view3d/model/MasterPalette';
import type { LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import { takeOffHelmet } from '@/engine/vfx/hits/people/bareHead';
import { findCloth, readPicture, SKIN } from '@/engine/vfx/hits/people/modelColors';
import { createMachine } from './pieceFixture';

const BOX = 36;
/** Somebody with a jacket, a head and a hat on it. Every box has a corner of the picture for itself, which lies on the graphics card alone. */
function createSoldier(jacket: number, hat = 90): LoadedModel {
    const model = createMachine('GUY', [
        ['chest', undefined, [0, 40, 0], { half: [12, 20, 20] }], ['head', 'chest', [0, 60, 0], { half: [20, 20, 20], at: [0, 22, 0] }, { half: [26, 5, 26], at: [0, 46, 0] }],
    ]);
    const { source, source: { attributes: { aTexel }, index } } = model, colors = [jacket, SKIN[0] + 4, hat];
    index.array.forEach((vertex, i) => aTexel.setXY(vertex, 2 + 8 * Math.floor(i / BOX), 2));
    source.pack.index.atlas = [24, 8];
    source.findColor = (x) => colors[Math.floor(x / 8)];
    return model;
}
const isDark = (color: number) => [16, 8, 0].every((shift) => ((color >> shift) & 255) < 40), isBright = (color: number) => [16, 8, 0].every((shift) => ((color >> shift) & 255) > 180);

describe('the colours of a model whose picture is on the graphics card', () => {
    test('tell what is a head and what is worn on it', () => {
        const soldier = createSoldier(60), bared = takeOffHelmet(soldier)!;
        expect(bared.helmet.source.index.count).toBe(BOX);
        expect(bared.bare.range('', 'detail')[1]).toBe(BOX * 2);
        // The one without his hat still knows them.
        const { source } = bared.bare;
        expect([2, 10, 18].map((x) => readPicture({ ...source, findColor: undefined }).at(x, 2))).toEqual([60, SKIN[0] + 4, 90]);
    });

    test('tell what somebody wears', () => {
        const [dark, bright] = [isDark, isBright].map((fits) => MASTER_COLORS.findIndex((color, i) => i > 32 && i < SKIN[0] && fits(color)));
        expect(findCloth(createSoldier(dark))).toBe(0x211f1d);
        expect(findCloth(createSoldier(bright))).toBe(0xc9ccc6);
    });

    test('are found in the middle of a spot that is large enough', () => {
        const { source } = createSoldier(60);
        expect(readPicture(source).find([60])).toBeUndefined();
        source.findColor = (x) => (x < 16 ? 60 : 0);
        source.pack.index.atlas = [24, 16];
        expect(readPicture(source).find([60])).toEqual([6, 6]);
    });
});
