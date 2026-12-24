import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BatchedMesh, BatchMode } from '../../engine/gfx/batch/BatchedMesh';
import { MeshBatchManager } from '../../engine/gfx/batch/MeshBatchManager';
import { MeshMergingBatch } from '../../engine/gfx/batch/MeshMergingBatch';
import { SlotUploads } from '../../engine/gfx/batch/SlotUploads';
import { compareOpaqueItems, renewDrawOrder, type OrderedMaterial } from '../../engine/gfx/drawOrder';
import { RenderableContainer } from '../../engine/gfx/RenderableContainer';

const box = new THREE.BoxGeometry();
/** What Three.js does with a buffer when it draws. */
function upload(buffer: THREE.BufferAttribute | THREE.InterleavedBuffer): number[][] {
    const ranges = buffer.updateRanges.map(({ start, count }) => [start, count]);
    buffer.clearUpdateRanges();
    buffer.onUploadCallback();
    return ranges;
}
const drawnMeshes = (manager: MeshBatchManager) => {
    const meshes: THREE.Mesh[] = [];
    manager.get3DObject()!.traverseVisible((object) => {
        if ((object as THREE.Mesh).isMesh) meshes.push(object as THREE.Mesh);
    });
    return meshes;
};
function setup() {
    const root = new THREE.Group(), manager = new MeshBatchManager(new RenderableContainer(root), new THREE.Vector3(1000, 1000, 1000));
    manager.create3DObject();
    return {
        root, manager,
        add(material: THREE.Material, mode = BatchMode.Merging) {
            const mesh = new BatchedMesh(box, material, mode);
            root.add(mesh);
            return mesh;
        },
        /** Returns whether shadows have to be drawn again. */
        frame() {
            root.updateMatrixWorld();
            manager.updateMeshes();
            for (const { geometry } of drawnMeshes(manager)) {
                for (const attribute of Object.values(geometry.attributes)) {
                    upload((attribute as THREE.InterleavedBufferAttribute).data ?? attribute as THREE.BufferAttribute);
                }
            }
            return manager.haveCastersChanged;
        },
    };
}

test('sends one range from the first to the last changed slot', () => {
    const attribute = new THREE.BufferAttribute(new Float32Array(100), 1), uploads = new SlotUploads(attribute, 10);
    assert.equal(uploads.flush(), false);
    uploads.touch(6);
    uploads.touch(4);
    assert.equal(uploads.flush(), true);
    assert.deepEqual(attribute.updateRanges, [{ start: 40, count: 30 }]);
    // A frame that is not drawn uploads nothing, so its changes have to come with the next one.
    uploads.touch(1);
    uploads.flush();
    assert.deepEqual(upload(attribute), [[10, 60]]);
    assert.equal(uploads.flush(), false);
});

test('tells exactly when shadows change', () => {
    const { add, frame } = setup();
    const material = new THREE.MeshPhongMaterial();
    const tank = add(material, BatchMode.Instancing), rock = add(material, BatchMode.Instancing), tree = add(new THREE.MeshBasicMaterial());
    tank.castShadow = rock.castShadow = true;
    assert.equal(frame(), true);
    assert.equal(frame(), false);
    tree.position.x = 3;
    assert.equal(frame(), false);
    tank.position.x = 1;
    assert.equal(frame(), true);
    assert.equal(frame(), false);
    tank.visible = false;
    assert.equal(frame(), true);
    rock.visible = false;
    assert.equal(frame(), true);
    assert.equal(frame(), false);
});

test('keeps an unused batch for the next explosion, but not for ever', () => {
    const { add, frame, manager } = setup();
    const fire = add(new THREE.MeshBasicMaterial());
    frame();
    const [first] = drawnMeshes(manager);
    let disposed = 0;
    first.geometry.addEventListener('dispose', () => disposed++);
    fire.visible = false;
    frame();
    assert.deepEqual(drawnMeshes(manager), []);
    fire.visible = true;
    frame();
    assert.equal(drawnMeshes(manager)[0], first);
    fire.visible = false;
    for (let i = 0; i < 10000; i++) frame();
    assert.equal(disposed, 1);
    fire.visible = true;
    frame();
    assert.equal(drawnMeshes(manager).length, 1);
});

test('splits a crowd into several batches and follows a change of material', () => {
    const { add, frame, manager } = setup();
    const uniform = new THREE.MeshBasicMaterial(), camouflage = new THREE.MeshBasicMaterial();
    const soldiers = Array.from({ length: 130 }, () => add(uniform));
    frame();
    const triangles = () => drawnMeshes(manager).map(({ geometry }) => geometry.drawRange.count / 36);
    assert.deepEqual(triangles(), [128, 2]);
    soldiers[0].material = camouflage;
    frame();
    assert.deepEqual(triangles().sort((a, b) => b - a), [128, 1, 1]);
    assert.deepEqual(drawnMeshes(manager).filter(({ material }) => (material as OrderedMaterial).copyOf === camouflage).length, 1);
});

test('uploads the vertices of moved sprites only', () => {
    const material = new THREE.MeshBasicMaterial();
    const sprites = Array.from({ length: 6 }, (_, i) => {
        const sprite = new BatchedMesh(box, material, BatchMode.Merging);
        sprite.position.x = i;
        sprite.updateMatrixWorld();
        return sprite;
    });
    const batch = new MeshMergingBatch(16);
    batch.create3DObject();
    assert.equal(batch.setMeshes(sprites), true);
    const { position, uv } = (batch.get3DObject()!.children[0] as THREE.Mesh).geometry.attributes as Record<string, THREE.BufferAttribute>;
    const size = box.attributes.position.count * 3;
    assert.deepEqual([upload(position), upload(uv)], [[[0, 6 * size]], [[0, 4 * size]]]);
    assert.equal(batch.setMeshes(sprites), false);
    sprites[2].position.x = 20;
    sprites[2].updateMatrixWorld();
    assert.equal(batch.setMeshes(sprites), true);
    assert.deepEqual([upload(position), upload(uv)], [[[2 * size, size]], []]);
    assert.equal(position.getX(2 * size / 3), box.attributes.position.getX(0) + 20);
    // One sprite less is no upload at all.
    assert.equal(batch.setMeshes(sprites, 0, 5), true);
    assert.deepEqual([upload(position), upload(uv)], [[], []]);
});

test('draws the kind of sprite on top that appeared last, whenever its batch was made', () => {
    const grass = new THREE.MeshBasicMaterial() as OrderedMaterial, soldier = new THREE.MeshBasicMaterial() as OrderedMaterial;
    const copy = (source: OrderedMaterial) => Object.assign(source.clone(), { copyOf: source }) as OrderedMaterial;
    const soldierBatch = copy(soldier), grassBatch = copy(grass);
    const item = (material: OrderedMaterial, renderOrder = 0, z = 0) => ({ id: 1, material, materialVariant: 0, groupOrder: 0, renderOrder, z });
    const order = (...items: ReturnType<typeof item>[]) => items.sort(compareOpaqueItems).map(({ material }) => material);
    assert.deepEqual(order(item(soldierBatch), item(grassBatch)), [grassBatch, soldierBatch]);
    assert.deepEqual(order(item(soldierBatch), item(grassBatch, 1)), [soldierBatch, grassBatch]);
    renewDrawOrder(grass);
    assert.deepEqual(order(item(soldierBatch), item(grassBatch)), [soldierBatch, grassBatch]);
    assert.deepEqual([item(grass, 0, 5), item(grass, 0, 2)].sort(compareOpaqueItems).map(({ z }) => z), [2, 5]);
});
