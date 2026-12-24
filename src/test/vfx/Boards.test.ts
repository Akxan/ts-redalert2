import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import type { LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import { MaterialKind, POSITION_STEP } from '@/engine/view3d/model/ModelPack';
import { takeApart } from '@/engine/vfx/wreck/skin/takeApart';
type Box = readonly [x: number, y: number, z: number, wide: number, high: number, deep: number];
const FACES = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
/** A model of boxes that only touch each other. */
function createModel(boxes: readonly Box[]): LoadedModel {
    const places: number[] = [], indices: number[] = [];
    for (const [x, y, z, wide, high, deep] of boxes) {
        for (const face of FACES) {
            const first = places.length / 4;
            face.forEach((corner) => places.push(...[x + (corner & 1) * wide, y + (corner >> 1 & 1) * high, z + (corner >> 2) * deep].map((units) => Math.round(units / POSITION_STEP)), 0));
            indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
    }
    const count = places.length / 4, bytes = new Uint8Array(count * 4), whole = [0, indices.length] as [number, number];
    for (let i = 0; i < count; i++) bytes[i * 4 + 1] = MaterialKind.Masonry;
    return {
        name: 'FENCE', tops: Float32Array.of(80), clip: () => undefined, range: () => whole,
        def: { kind: 'prop', range: whole, bounds: [-100, 0, -6, 100, 80, 6], parts: [{ name: 'body', parent: -1, pivot: [0, 0, 0] }] },
        source: {
            pack: 'props', picture: {}, index: new THREE.BufferAttribute(new Uint32Array(indices), 1),
            attributes: {
                position: new THREE.BufferAttribute(new Int16Array(places), 4), aPart: new THREE.BufferAttribute(bytes, 4),
                aNormal: new THREE.BufferAttribute(new Int8Array(count * 4), 4, true), aTexel: new THREE.BufferAttribute(new Float32Array(count * 2), 2),
            },
        },
    } as unknown as LoadedModel;
}
describe('a fence that is taken apart', () => {
    const posts: Box[] = [-90, -45, 0, 45].map((x) => [x, 0, -4, 8, 80, 3]);
    const { model, parts } = takeApart(createModel([...posts, [-100, 40, 0, 200, 8, 4]]));
    test('gives every board for itself, where it was', () => {
        const upright = parts.filter(({ reach }) => Math.abs(reach - Math.hypot(8, 80, 3) / 2) < 1);
        expect(upright.map(({ x }) => Math.round(x)).sort((a, b) => a - b)).toEqual([-86, -41, 4, 49]);
        expect(upright.every(({ y }) => Math.abs(y - 40) < 1)).toBe(true);
    });
    test('breaks a rail in two that is longer than a man', () => {
        const rails = parts.filter(({ y }) => Math.abs(y - 44) < 1.5);
        expect(rails).toHaveLength(2);
        expect(Math.min(...rails.map(({ x }) => x))).toBeLessThan(-20);
        expect(Math.max(...rails.map(({ x }) => x))).toBeGreaterThan(20);
    });
    test('has a state for each of them, one after the other and with all of its triangles', () => {
        let end = 0;
        for (const { state } of parts) {
            const [first, count] = model.range(state, 'detail');
            expect(first).toBe(end);
            expect(count).toBeGreaterThanOrEqual(24);
            end = first + count;
        }
        expect(model.range('', 'detail')).toEqual([0, end]);
    });
});
