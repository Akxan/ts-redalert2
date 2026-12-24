import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { BufferGeometryUtils } from "@/engine/gfx/BufferGeometryUtils";
/** Vertices are the same if all their numbers are, rounded to 4 digits after the point. */
function mergeAsTexts(geometry: THREE.BufferGeometry): { vertices: number[]; indices: number[] } {
    const known = new Map<string, number>(), vertices: number[] = [], indices: number[] = [], { index } = geometry;
    const attributes = Object.values(geometry.attributes) as THREE.BufferAttribute[];
    for (let i = 0; i < (index ?? attributes[0]).count; i++) {
        const vertex = index ? index.getX(i) : i;
        const text = attributes.flatMap(({ array, itemSize }) => Array.from(array.slice(vertex * itemSize, (vertex + 1) * itemSize), (value) => ~~(value * 10000))).join();
        if (!known.has(text)) {
            known.set(text, vertices.length);
            vertices.push(vertex);
        }
        indices.push(known.get(text)!);
    }
    return { vertices, indices };
}
function createGeometry(count: number, seed: number, isIndexed: boolean): THREE.BufferGeometry {
    let state = seed;
    const next = (most: number) => (state = state * 48271 % 2147483647) % most;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, () => next(9) * 1.0371 - 4), 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, () => next(2) / 3 + next(3) * 1e-5), 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(Uint8Array.from({ length: count }, () => next(2)), 1));
    if (isIndexed) {
        geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: count * 2 }, () => next(count)), 1));
    }
    return geometry;
}
describe("Merging the vertices of a geometry", () => {
    test("keeps the first of all that are alike, in the order in which they are used", () => {
        for (const [count, seed] of [[1, 5], [40, 6], [3000, 7], [30000, 8]]) {
            for (const isIndexed of [false, true]) {
                const geometry = createGeometry(count, seed, isIndexed), merged = BufferGeometryUtils.mergeVertices(geometry);
                const { vertices, indices } = mergeAsTexts(geometry);
                expect(Array.from(merged.index!.array)).toEqual(indices);
                expect(merged.index!.array).toBeInstanceOf(Uint32Array);
                for (const [name, { array, itemSize }] of Object.entries(geometry.attributes) as [string, THREE.BufferAttribute][]) {
                    const taken = merged.getAttribute(name);
                    expect(taken.array.constructor).toBe(array.constructor);
                    expect(Array.from(taken.array)).toEqual(vertices.flatMap((vertex) => Array.from(array.slice(vertex * itemSize, (vertex + 1) * itemSize))));
                }
            }
        }
    });
});
