import { describe, expect, test } from 'bun:test';
import type { ModelDef, Range } from '@/engine/view3d/model/ModelPack';
import type { PackData } from '@/engine/view3d/model/readPack';
import { isClosed, sortTriangles } from '@/engine/view3d/model/sortTriangles';
type Triangle = readonly [number, number, number];
/** A pack whose corner `i` is `heights[i]` steps high. */
function createPack(heights: readonly number[], triangles: readonly Triangle[], models: Record<string, Partial<ModelDef>>, paint = new Uint8Array(32).fill(1)): PackData {
    const root = { name: 'body', parent: -1, pivot: [0, 0, 0] }, defs = Object.entries(models).map(([name, def]) => [name, { parts: [root], bounds: [0, 0, 0, 1, 1, 1], ...def }]);
    return {
        name: 'TEST', index: { atlas: [4, 4], models: Object.fromEntries(defs) }, picture: { width: 4, height: 4, levels: [paint] },
        indices: new Uint16Array(triangles.flat()), position: new Int16Array(heights.flatMap((height) => [0, height, 0, 0])),
        part: new Uint8Array(heights.length * 4), normal: new Int8Array(heights.length * 4), texel: new Uint16Array(heights.flatMap((_, i) => [i % 4, i >> 2])),
    } as unknown as PackData;
}
const read = ({ indices }: PackData): Triangle[] => Array.from({ length: indices.length / 3 }, (_, i) => [indices[i * 3], indices[i * 3 + 1], indices[i * 3 + 2]]);
const all = (count: number): Range => [0, count * 3];
describe('the order of the triangles of a model', () => {
    test('goes from the top to the foot', () => {
        const pack = createPack([0, 0, 0, 50, 50, 50, 100, 100, 100], [[0, 1, 2], [6, 7, 8], [3, 4, 5]], { A: { range: all(3) } });
        sortTriangles(pack);
        expect(read(pack)).toEqual([[6, 7, 8], [3, 4, 5], [0, 1, 2]]);
    });
    test('counts from the pivot of the part that a triangle belongs to', () => {
        const parts = [{ name: 'body', parent: -1, pivot: [0, 0, 0] }, { name: 'turret', parent: 0, pivot: [0, 90, 0] }] as ModelDef['parts'];
        const pack = createPack([100, 100, 100, 0, 0, 0], [[0, 1, 2], [3, 4, 5]], { A: { range: all(2), parts } });
        pack.part.fill(1, 12);
        sortTriangles(pack);
        expect(read(pack)).toEqual([[3, 4, 5], [0, 1, 2]]);
    });
    test('never parts the two halves of a rectangle, on which the search for doors relies', () => {
        const pack = createPack([0, 0, 90, 90, 100, 100, 100], [[0, 1, 2], [0, 2, 3], [4, 5, 6]], { A: { range: all(3) } });
        sortTriangles(pack);
        expect(read(pack)).toEqual([[4, 5, 6], [0, 1, 2], [0, 2, 3]]);
    });
    test('leaves every level and every state its own triangles', () => {
        const heights = Array.from({ length: 36 }, (_, i) => (i * 7) % 36), triangles = Array.from({ length: 12 }, (_, i): Triangle => [i * 3, i * 3 + 1, i * 3 + 2]);
        const levels = { detail: [0, 18] as Range, fine: [9, 18] as Range, core: [27, 9] as Range };
        const pack = createPack(heights, triangles, { A: { range: [0, 18], levels } }), before = Object.values(levels).map(([first, count]) => new Set(pack.indices.slice(first, first + count)));
        sortTriangles(pack);
        expect(Object.values(levels).map(([first, count]) => new Set(pack.indices.slice(first, first + count)))).toEqual(before);
    });
});
describe('a model whose shadow has no holes', () => {
    const triangles: Triangle[] = [[0, 1, 4], [10, 11, 14]], def = { range: all(2) } as ModelDef;
    test('is known by its picture', () => {
        const pack = createPack(Array(16).fill(0), triangles, { A: def });
        expect(isClosed(def, pack)).toBe(true);
    });
    test('has none if there is a hole in one of its triangles', () => {
        const paint = new Uint8Array(32).fill(1), pack = createPack(Array(16).fill(0), triangles, { A: def }, paint);
        paint[(2 * 4 + 2) * 2] = 0;
        expect(isClosed(def, pack)).toBe(false);
    });
    test('does not care for holes in what throws none', () => {
        const paint = new Uint8Array(32).fill(1), pack = createPack(Array(16).fill(0), triangles, { A: def }, paint);
        paint[(2 * 4 + 2) * 2] = 0;
        expect(isClosed({ ...def, levels: { core: [0, 3], detail: [0, 6] } }, pack)).toBe(true);
    });
});
