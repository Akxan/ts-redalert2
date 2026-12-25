import { describe, expect, test } from 'bun:test';
import { getTileBit, getTileBits, getTileLines, getTilesBeside, PAGE, SIDES, STRIDE } from '@/engine/vfx/terrain/TerrainPage';

describe('tiles of a page in which a changed cell is seen', () => {
    test('are those of all cells around it, and nothing outside of the page', () => {
        for (const reach of [1, 2, 7, 10]) {
            for (let row = 0; row < STRIDE; row += 1) {
                for (let column = 0; column < STRIDE; column += 3) {
                    let bits = 0;
                    for (let z = row - reach; z <= row + reach; z++) {
                        for (let x = column - reach; x <= column + reach; x++) {
                            bits |= getTileBit(x, z);
                        }
                    }
                    expect([column, row, reach, getTileBits(column, row, reach)]).toEqual([column, row, reach, bits]);
                }
            }
        }
    });

    test('are found again by their columns and rows', () => {
        for (let bits = 0; bits < 65536; bits += 7) {
            const lines = getTileLines(bits), isIn = (tx: number, ty: number) => (lines >> tx & lines >> (4 + ty) & 1) === 1;
            const all = Array.from({ length: 16 }, (_, i) => ({ isSet: (bits >> i & 1) === 1, isFound: isIn(i % 4, i >> 2) }));
            expect(all.every(({ isSet, isFound }) => !isSet || isFound)).toBe(true);
            expect(lines === 0).toBe(bits === 0);
        }
        expect(getTileLines(1 << 6)).toBe(4 | 2 << 4);
    });

    test('go on in the page beside it', () => {
        for (const side of SIDES) {
            for (const [column, row] of [[2, 30], [62, 3], [20, 63], [3, 3], [40, 5], [60, 60]]) {
                // The same cell, counted from the page that has the other one on this side.
                const beside = getTilesBeside(getTileBits(column, row, 9), side);
                const exact = (column + side.dx * PAGE > -9 && column + side.dx * PAGE < PAGE + 10) && (row + side.dz * PAGE > -9 && row + side.dz * PAGE < PAGE + 10)
                    ? getTileBits(column + side.dx * PAGE, row + side.dz * PAGE, 9) : 0;
                expect(beside & exact).toBe(exact);
            }
        }
        expect(getTilesBeside(1 | 1 << 13, { dx: 1, dz: 0 })).toBe(1 << 3);
        expect(getTilesBeside(1 | 1 << 13, { dx: 0, dz: -1 })).toBe(1 << 1);
        expect(getTilesBeside(1 | 1 << 13, { dx: 1, dz: 1 })).toBe(1 << 15);
    });
});
