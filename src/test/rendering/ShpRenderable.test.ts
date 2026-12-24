import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { BatchedMesh } from '../../engine/gfx/batch/BatchedMesh';
import { ShpRenderable } from '../../engine/renderable/ShpRenderable';
import { WorldScene } from '../../engine/renderable/WorldScene';
import { Palette } from '../../data/Palette';

const camera = WorldScene.createCamera({ width: 800, height: 600 });
camera.updateMatrixWorld();
const palette = new Palette(Array.from({ length: 768 }, (_, i) => i % 64));
/** One picture and its shadow. */
const sprite = {
    width: 20, height: 10, numImages: 2,
    getImage: () => ({ x: 0, y: 0, width: 20, height: 10, imageData: new Uint8Array(200).fill(1) }),
};

test('the shadow of somebody who wades lies on the water, and comes back to exactly where it was', () => {
    const renderable = ShpRenderable.factory(sprite, palette, camera, { x: 0, y: 0 }, true);
    renderable.setBatched(true);
    renderable.setBatchPalettes([palette]);
    renderable.create3DObject();
    const shape = renderable.getShapeMesh() as BatchedMesh, { matrix } = renderable.getShadowMesh()!, rest = matrix.clone();
    renderable.setWaterline(50);
    assert.equal(shape.hiddenHeight, 50);
    const rise = new THREE.Vector3().setFromMatrixPosition(matrix).sub(new THREE.Vector3().setFromMatrixPosition(rest));
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    assert.ok(Math.abs(rise.dot(up) - 50) < 1e-9);
    renderable.setWaterline(0);
    assert.equal(shape.hiddenHeight, 0);
    assert.deepEqual(matrix, rest);
    renderable.dispose();
});
