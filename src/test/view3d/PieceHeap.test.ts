import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { SolidMaterial } from '@/engine/view3d/material/SolidMaterial';
import { Figure } from '@/engine/view3d/model/Figure';
import type { LoadedModel, LoadedPack } from '@/engine/view3d/model/ModelLibrary';
import { PieceHeap } from '@/engine/view3d/model/PieceHeap';
import { PoseTexture } from '@/engine/view3d/model/PoseTexture';

/** Corners in one draw call. */
const ROOM = 32768;

/** A pack with one piece of so many corners. Every number in it tells where it comes from. */
function cut(count: number, mark: number): LoadedModel {
    const corners = count + 5, position = new Int16Array(corners * 4), part = new Uint8Array(corners * 4), normal = new Int8Array(corners * 4), texel = new Float32Array(corners * 2);
    for (let i = 0; i < corners; i++) {
        position.set([mark, i, -i, 0], i * 4);
        part.set([0, mark & 127, 128 + (i & 31), 7], i * 4);
        normal.set([i & 63, mark & 63, -5, 0], i * 4);
        texel.set([mark, i], i * 2);
    }
    const index = new Uint16Array(corners);
    // Backwards, so that the order of the corners is told by the index alone.
    index.forEach((_, i) => (index[i] = corners - 1 - i));
    const source = {
        pack: { name: 'cut', index: { models: {} } },
        picture: new THREE.DataTexture(new Uint8Array(4), 1, 1),
        attributes: {
            position: new THREE.BufferAttribute(position, 4), aPart: new THREE.BufferAttribute(part, 4),
            aNormal: new THREE.BufferAttribute(normal, 4, true), aTexel: new THREE.BufferAttribute(texel, 2),
        },
        index: new THREE.BufferAttribute(index, 1),
    } as unknown as LoadedPack;
    return { name: `piece ${mark}`, def: { parts: [{}], bounds: [0, 0, 0, 1, 1, 1] }, source, clip: () => undefined, range: () => [2, count], tops: new Float32Array(1), isUnique: true } as unknown as LoadedModel;
}
function createHeap() {
    const group = new THREE.Group(), rows = new PoseTexture();
    const heap = new PieceHeap(new SolidMaterial({ vertex: 'void main() {}', fragment: 'void main() {}', uniforms: {} }), group, rows);
    const add = (count: number, mark: number) => {
        const model = cut(count, mark), figure = new Figure(model, 1 + (mark % 255), mark % 8);
        figure.place.set(mark, 2 * mark, 3 * mark);
        figure.scale = 1 + mark / 10;
        heap.add(figure, model.source, model.range('', 'detail'));
        return figure;
    };
    const meshes = () => group.children as THREE.Mesh[];
    /** Where the corners with this mark lie, and what they point to. */
    const find = (mark: number) => {
        for (const { geometry } of meshes()) {
            const texel = geometry.getAttribute('aTexel').array, end = geometry.drawRange.count, found: number[] = [];
            for (let i = 0; i < end; i++) {
                if (texel[i * 2] === mark && geometry.getAttribute('position').array[i * 4] === mark) {
                    found.push(i);
                }
            }
            if (found.length) {
                return { geometry, corners: found, row: geometry.getAttribute('position').array[found[0] * 4 + 3] };
            }
        }
        return undefined;
    };
    const numbers = (row: number) => [...(rows.uniform.value.image.data as Float32Array).slice(row * 12, row * 12 + 20)];
    return { heap, group, rows, add, meshes, find, numbers };
}

describe('PieceHeap', () => {
    test('a hundred different pieces are one draw call', () => {
        const { heap, add, meshes } = createHeap();
        for (let i = 1; i <= 100; i++) {
            add(120, i);
        }
        expect(meshes().length).toBe(1);
        expect(heap.calls).toBe(1);
        expect(meshes()[0].geometry.drawRange.count).toBe(12000);
    });
    test('the corners of a piece arrive in the order of its index, with the row of its numbers', () => {
        const { add, find } = createHeap();
        add(30, 1);
        add(60, 2);
        const { geometry, corners, row } = find(2)!, position = geometry.getAttribute('position').array, normal = geometry.getAttribute('aNormal').array, part = geometry.getAttribute('aPart').array, texel = geometry.getAttribute('aTexel').array;
        expect(corners.length).toBe(60);
        expect(corners[59] - corners[0]).toBe(59);
        corners.forEach((at, i) => {
            const old = 60 + 5 - 1 - (2 + i);
            expect([...position.slice(at * 4, at * 4 + 4)]).toEqual([2, old, -old, row]);
            expect([...normal.slice(at * 4, at * 4 + 3)]).toEqual([old & 63, 2, -5]);
            expect([...part.slice(at * 4, at * 4 + 4)]).toEqual([0, 2, 128 + (old & 31), 7]);
            expect([...texel.slice(at * 2, at * 2 + 2)]).toEqual([2, old]);
        });
        expect(row).not.toBe(find(1)!.row);
    });
    test('the numbers lie in the texture as the shader reads them', () => {
        const { heap, add, find, numbers } = createHeap(), figure = add(30, 3);
        Object.assign(figure, { rust: 0.5, soot: 0.25, mud: 0.125, flash: 1, heat: 0.5, eaten: 0, snow: 0, wet: 0 });
        heap.update(figure, true, true);
        const values = numbers(find(3)!.row);
        expect(values.slice(0, 3)).toEqual([3, 6, 9]);
        expect(values[3]).toBeCloseTo(1.3, 5);
        expect(values.slice(4, 8)).toEqual([0, 0, 0, 1]);
        expect(values.slice(8, 12)).toEqual([0.5, 0.25, 0.125, 0]);
        expect(values.slice(12, 16)).toEqual([3, figure.id, 1, 64]);
        expect(values.slice(16, 20)).toEqual([1, 1, 0, 0]);
        heap.update(figure, true, false);
        expect(numbers(find(3)!.row)[13]).toBe(0);
    });
    test('a piece out of sight has no size, and comes back as it was', () => {
        const { heap, add, find, numbers } = createHeap(), figure = add(30, 4), size = Math.fround(1.4);
        heap.update(figure, true, false);
        expect(numbers(find(4)!.row)[3]).toBe(size);
        heap.update(figure, false, false);
        expect(numbers(find(4)!.row)[3]).toBe(0);
        heap.update(figure, true, false);
        expect(numbers(find(4)!.row)[3]).toBe(size);
        // It moved while nobody saw it.
        heap.update(figure, false, false);
        figure.place.x = 77;
        heap.update(figure, false, false);
        heap.update(figure, true, false);
        expect(numbers(find(4)!.row).slice(0, 4)).toEqual([77, 8, 12, size]);
    });
    test('pieces at rest are no work for the graphics card', () => {
        const { heap, rows, add } = createHeap(), figure = add(30, 5);
        heap.update(figure, true, true);
        rows.flush();
        const { value: texture } = rows.uniform, { version } = texture;
        // It has been drawn, so the graphics card has it all.
        texture.onUpdate!(texture);
        heap.update(figure, true, true);
        rows.flush();
        expect(rows.uniform.value.version).toBe(version);
        figure.place.y += 1;
        heap.update(figure, true, true);
        rows.flush();
        expect(rows.uniform.value.version).toBe(version + 1);
    });
    test('the room of what is gone is used again, and nothing of it can be seen', () => {
        const { heap, add, find, meshes } = createHeap(), old = [1, 2, 3, 4].map((mark) => add(90, mark));
        const place = find(2)!.corners[0];
        heap.remove(old[1]);
        expect(find(2)).toBeUndefined();
        expect(heap.has(old[1])).toBe(false);
        const { array } = meshes()[0].geometry.getAttribute('position');
        expect(array.slice(place * 4, (place + 90) * 4).some((value) => value !== 0)).toBe(false);
        add(60, 9);
        expect(find(9)!.corners[0]).toBe(place);
        // Two holes side by side are one.
        heap.remove(old[2]);
        add(120, 10);
        expect(find(10)!.corners[0]).toBe(place + 60);
        expect(meshes().length).toBe(1);
    });
    test('what lies behind the last piece is not drawn, and an empty heap has no meshes', () => {
        const { heap, add, meshes } = createHeap(), first = add(90, 1), second = add(90, 2);
        heap.remove(second);
        expect(meshes()[0].geometry.drawRange.count).toBe(90);
        heap.remove(first);
        expect(heap.isEmpty).toBe(true);
        expect(meshes().length).toBe(0);
        expect(heap.calls).toBe(0);
    });
    test('a full block gets a second one, a piece greater than a block one of its own', () => {
        const { heap, add, meshes, find } = createHeap();
        add(ROOM - 100, 1);
        add(300, 2);
        expect(meshes().length).toBe(2);
        add(100, 3);
        expect(meshes().length).toBe(2);
        expect(find(3)!.geometry).toBe(find(1)!.geometry);
        const giant = add(ROOM + 50, 4);
        expect(meshes().length).toBe(3);
        expect(find(4)!.corners.length).toBe(ROOM + 50);
        heap.remove(giant);
        expect(meshes().length).toBe(2);
    });
    test('hundreds that come and go leave no holes behind', () => {
        const { heap, add, meshes, find } = createHeap(), alive = new Map<number, Figure>();
        let seed = 7;
        const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let i = 1; i <= 1500; i++) {
            const mark = 1 + (i % 30000);
            alive.set(mark, add(3 * (10 + Math.floor(random() * 90)), mark));
            if (alive.size > 80) {
                const [gone] = [...alive.keys()].slice(Math.floor(random() * alive.size));
                heap.remove(alive.get(gone)!);
                alive.delete(gone);
            }
        }
        expect(meshes().length).toBe(1);
        const rows = new Set<number>();
        for (const [mark, figure] of alive) {
            const { corners, row } = find(mark)!, [, count] = figure.model.range('', 'detail');
            expect(corners.length).toBe(count);
            rows.add(row);
        }
        expect(rows.size).toBe(alive.size);
        alive.forEach((figure) => heap.remove(figure));
        expect(meshes().length).toBe(0);
    });
});
