import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BatchedMesh } from '../../engine/gfx/batch/BatchedMesh';
import { InstancedMesh } from '../../engine/gfx/batch/InstancedMesh';
import { VxlBatchedBuilder } from '../../engine/renderable/builder/VxlBatchedBuilder';

const material = new THREE.MeshPhongMaterial();
/** A model of boxes, 20 units high each. The matrices put them into the space of the model, where z points up. */
class BoxBuilder extends VxlBatchedBuilder {
    constructor(private matrices: Record<string, THREE.Matrix4>) {
        super(undefined as any, undefined, [], undefined as any, undefined, { rotation: { y: 0 } });
    }
    createVxlMeshes(): Map<string, BatchedMesh> {
        return new Map(Object.entries(this.matrices).map(([name, matrix]) => {
            const mesh = new BatchedMesh(new THREE.BoxGeometry(30, 50, 20), material);
            mesh.applyMatrix4(matrix);
            return [name, mesh];
        }));
    }
    dirtOf(name: string): THREE.Vector2 {
        return (this.getSection(name) as BatchedMesh).dirt;
    }
}
const at = (z: number, scale = 1) => new THREE.Matrix4().makeScale(scale, scale, scale).setPosition(0, 0, z);

test('mud reaches the same height on all parts of a model, and never its top', () => {
    // From -10 to 10, and a smaller one on top of it from 8 to 18.
    const builder = new BoxBuilder({ body: at(0), deck: at(13, 0.5) });
    builder.setDirt(1, 1);
    builder.build();
    assert.equal(builder.dirtOf('body').x, -Infinity);
    for (const amount of [0.25, 1]) {
        builder.setDirt(amount, 0.5);
        const edge = -10 + 28 * 0.8 * amount;
        assert.ok(edge < 18);
        assert.ok(Math.abs(builder.dirtOf('body').x - edge) < 1e-6);
        assert.ok(Math.abs(builder.dirtOf('deck').x * 0.5 + 13 - edge) < 1e-6);
        assert.equal(builder.dirtOf('deck').y, 0.5);
    }
    builder.setDirt(0, 0);
    assert.deepEqual(['body', 'deck'].map((name) => builder.dirtOf(name).x), [-Infinity, -Infinity]);
});

test('a part that lies on its side or has no height stays clean', () => {
    const builder = new BoxBuilder({ body: at(0), flap: new THREE.Matrix4().makeRotationX(Math.PI / 2), hidden: at(5, 0) });
    builder.build();
    builder.setDirt(1, 1);
    assert.ok(builder.dirtOf('body').x > 0);
    assert.deepEqual(['flap', 'hidden'].map((name) => builder.dirtOf(name).x), [-Infinity, -Infinity]);
});

test('an instance is sent again when its dirt changes, and only then', () => {
    const geometry = new THREE.BoxGeometry();
    const [clean, dirty] = [0, 1].map(() => new BatchedMesh(geometry, material));
    const batch = new InstancedMesh(geometry, material, 2);
    const instanceDirt = batch.geometry.attributes.instanceDirt as THREE.InterleavedBufferAttribute;
    const update = () => {
        const isChanged = batch.updateFromMeshes([clean, dirty], 0, 2);
        instanceDirt.data.onUploadCallback();
        return isChanged;
    };
    dirty.dirt.set(4, 0.75);
    assert.equal(update(), true);
    assert.deepEqual([1, 0].map((slot) => [instanceDirt.getX(slot), instanceDirt.getY(slot)]), [[4, 0.75], [-1e6, 0]]);
    assert.equal(update(), false);
    dirty.dirt.y = 0.25;
    assert.equal(update(), true);
    assert.equal(instanceDirt.getY(1), 0.25);
    batch.dispose();
    geometry.dispose();
});
