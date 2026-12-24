import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BatchShpBuilder } from '../../engine/renderable/builder/BatchShpBuilder';
import { ShpBuilder } from '../../engine/renderable/builder/ShpBuilder';
import { WorldScene } from '../../engine/renderable/WorldScene';
import { Palette } from '../../data/Palette';

const camera = WorldScene.createCamera({ width: 800, height: 600 });
const palette = new Palette(Array.from({ length: 768 }, (_, i) => i % 64));
const sprites = {
    width: 60, height: 30, numImages: 2,
    getImage: (frame: number) => ({ x: 0, y: 0, width: 20 + frame * 10, height: 10, imageData: new Uint8Array((20 + frame * 10) * 10).fill(1) }),
} as any;
const sprite = (x: number, lightMult?: THREE.Vector3) => ({
    position: new THREE.Vector3(x, 0, 0), shpFile: sprites, depth: false, flat: false, frameNo: 0, offset: { x: 0, y: 0 }, lightMult,
});
function setup(items: ReturnType<typeof sprite>[], batchSize?: number) {
    const builder = new BatchShpBuilder(sprites, palette, camera, new Map(), 1, false, batchSize);
    items.forEach((item) => builder.add(item));
    const mesh = builder.build() as THREE.Mesh;
    const attribute = (name: string) => mesh.geometry.getAttribute(name) as THREE.BufferAttribute;
    return {
        builder, mesh, attribute,
        /** Places of the sprites in drawing order, null for a slot without a picture. */
        drawn() {
            const positions = attribute('position'), places: (number | null)[] = [];
            for (let slot = 0; slot < mesh.geometry.drawRange.count / 12; slot++) {
                const xs = Array.from({ length: 8 }, (_, i) => positions.getX(slot * 8 + i));
                places.push(new Set(xs).size > 1 ? Math.round((Math.min(...xs) + Math.max(...xs)) / 200) * 100 : null);
            }
            return places;
        },
        /** Numbers of the slots that the next frame sends to the graphics card. */
        upload(name: string) {
            const part = attribute(name), size = part.itemSize * 8;
            const slots = part.updateRanges.map(({ start, count }) => [start / size, count / size]);
            part.clearUpdateRanges();
            part.onUploadCallback();
            return slots;
        },
    };
}

test('draws sprites in the order in which they were added and reuses free places', () => {
    const items = [100, 200, 300].map((x) => sprite(x)), { builder, drawn, mesh } = setup(items);
    assert.deepEqual(drawn(), [100, 200, 300]);
    builder.remove(items[0]);
    builder.remove(items[1]);
    assert.deepEqual(drawn(), [null, null, 300]);
    builder.add(sprite(400));
    builder.add(sprite(500));
    builder.add(sprite(600));
    assert.deepEqual(drawn(), [500, 400, 300, 600]);
    assert.equal(mesh.visible, true);
});

test('is not drawn while it is empty', () => {
    const { builder, drawn, mesh } = setup([]), item = sprite(100);
    assert.equal(mesh.visible, false);
    builder.add(item);
    assert.equal(mesh.visible, true);
    builder.remove(item);
    assert.equal(mesh.visible, false);
    assert.equal(builder.isEmpty(), true);
    builder.add(sprite(200));
    assert.deepEqual([mesh.visible, drawn()], [true, [200]]);
});

test('takes more memory only when it is needed, up to the limit', () => {
    const { attribute, builder, drawn, mesh } = setup([], 600);
    assert.equal(attribute('position').count, 256 * 8);
    mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(1, 2, 3), 4);
    const { boundingSphere } = mesh.geometry;
    let disposed = 0;
    mesh.geometry.addEventListener('dispose', () => disposed++);
    const places = Array.from({ length: 600 }, (_, i) => (i + 1) * 100);
    places.forEach((x) => builder.add(sprite(x)));
    assert.equal(attribute('position').count, 600 * 8);
    assert.equal(disposed, 1);
    assert.equal(mesh.geometry.boundingSphere, boundingSphere);
    assert.deepEqual(drawn(), places);
    assert.equal(builder.isFull(), true);
    assert.throws(() => builder.add(sprite(1)), /full/);
    const { array } = mesh.geometry.getIndex()!;
    assert.deepEqual([...array.slice(-12)], [0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5].map((vertex) => 599 * 8 + vertex));
});

test('sends only changed sprites and lights to the graphics card', () => {
    const items = Array.from({ length: 10 }, (_, i) => sprite(i * 100, new THREE.Vector3(1, 1, 1)));
    const { attribute, builder, upload } = setup(items);
    ['position', 'uv', 'vertexColorMult'].forEach(upload);
    items[4].frameNo = 1;
    builder.update(items[4]);
    assert.deepEqual(['position', 'uv', 'vertexColorMult'].map(upload), [[[4, 1]], [[4, 1]], []]);
    builder.updateLighting();
    assert.deepEqual(upload('vertexColorMult'), []);
    items[6].lightMult!.set(0.5, 0.25, 2);
    items[7].lightMult!.set(3, 3, 3);
    builder.updateLighting();
    assert.deepEqual(upload('vertexColorMult'), [[6, 2]]);
    assert.deepEqual([...attribute('vertexColorMult').array.slice(6 * 24 + 21, 7 * 24)], [0.5, 0.25, 2]);
    builder.remove(items[9]);
    assert.deepEqual(['position', 'uv'].map(upload), [[[9, 1]], []]);
});

test('keeps the material of an effect that comes back', () => {
    const build = () => {
        const builder = new ShpBuilder(sprites, palette, camera);
        builder.setBatched(true);
        builder.setBatchPalettes([palette]);
        return { builder, material: builder.build().material };
    };
    const first = build(), second = build();
    assert.equal(second.material, first.material);
    let disposed = 0;
    first.material.addEventListener('dispose', () => disposed++);
    first.builder.dispose();
    ShpBuilder.clearCaches();
    assert.equal(disposed, 0);
    second.builder.dispose();
    assert.equal(disposed, 0);
    ShpBuilder.clearCaches();
    assert.equal(disposed, 1);
    assert.equal(ShpBuilder.materialCache.size, 0);
});
