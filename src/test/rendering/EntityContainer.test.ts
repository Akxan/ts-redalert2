import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EntityContainer, type EntityGroup } from '../../engine/gfx/EntityContainer';
import { BatchedMesh, BatchMode } from '../../engine/gfx/batch/BatchedMesh';
import { WorldScene } from '../../engine/renderable/WorldScene';

/** World units along the x axis that move something about 1000 pixels sideways on the screen. */
const FAR_AWAY = 40000;
const geometry = new THREE.BoxGeometry(), material = new THREE.MeshBasicMaterial();

function setup() {
    const camera = WorldScene.createCamera({ width: 800, height: 600 });
    camera.updateMatrixWorld();
    const container = new EntityContainer(camera);
    const group = container.get3DObject() as EntityGroup;
    let frames = 0;
    return {
        container, group,
        look(x: number) {
            camera.position.set(x, 0, 0);
            camera.updateMatrixWorld();
        },
        add(object: THREE.Object3D) {
            let updates = 0;
            const entity = { create3DObject() { }, get3DObject: () => object, update: () => void updates++, get updates() { return updates; } };
            container.add(entity);
            return entity;
        },
        frame() {
            container.update(++frames * 16);
            group.updateMatrixWorld();
        },
    };
}
/** An entity as the renderables build them: containers without automatic matrices around a mesh. */
function unit(mesh: THREE.Object3D, x: number): THREE.Object3D {
    const root = new THREE.Object3D(), turret = new THREE.Object3D();
    root.matrixAutoUpdate = turret.matrixAutoUpdate = false;
    root.position.set(x, 1, 0);
    root.updateMatrix();
    turret.position.y = 10;
    turret.updateMatrix();
    root.add(turret.add(mesh));
    return root;
}
const batched = () => new BatchedMesh(geometry, material, BatchMode.Instancing);
const worldPlace = ({ matrixWorld: { elements } }: THREE.Object3D) => [elements[12], elements[13], elements[14]];

test('looks only at entities near the screen, but updates all of them', () => {
    const { add, container, frame, group, look } = setup();
    const here = batched(), there = batched(), somewhere = batched();
    const entities = [unit(here, 500), unit(there, FAR_AWAY), unit(somewhere, 0)].map((object) => ({ object, entity: add(object) }));
    // Nobody knows where the third one is.
    entities[2].object.position.set(0, 0, 0);
    frame();
    assert.deepEqual(group.batchedMeshes, [here, somewhere]);
    assert.deepEqual(container.getPickRoot().children, [entities[0].object, entities[2].object]);
    look(FAR_AWAY);
    frame();
    assert.deepEqual(group.batchedMeshes, [there, somewhere]);
    assert.deepEqual(worldPlace(there), [FAR_AWAY, 11, 0]);
    assert.deepEqual(entities.map(({ entity }) => entity.updates), [2, 2, 2]);
});

test('leaves only what no batch can draw to Three.js', () => {
    const { add, frame, group } = setup();
    const model = unit(batched(), 100), label = unit(new THREE.Mesh(geometry, material), 100);
    add(model);
    add(label);
    frame();
    assert.deepEqual(group.children, [label]);
    assert.equal(group.hasLooseCasters, false);
    const barrel = new THREE.Mesh(geometry, material);
    barrel.castShadow = true;
    model.children[0].add(barrel);
    frame();
    assert.deepEqual(group.children, [model, label]);
    assert.equal(group.hasLooseCasters, true);
    barrel.visible = false;
    frame();
    assert.deepEqual(group.children, [label]);
    assert.equal(group.hasLooseCasters, false);
});

test('notices moved, hidden, new and passed on parts', () => {
    const { add, frame } = setup();
    const mesh = batched(), root = unit(mesh, 100), other = unit(batched(), 300);
    add(root);
    add(other);
    frame();
    assert.deepEqual(worldPlace(mesh), [100, 11, 0]);
    mesh.position.z = 5;
    frame();
    assert.deepEqual(worldPlace(mesh), [100, 11, 5]);
    root.visible = false;
    root.position.x = 200;
    root.updateMatrix();
    frame();
    root.matrixWorldNeedsUpdate = false;
    root.visible = true;
    frame();
    assert.deepEqual(worldPlace(mesh), [200, 11, 5]);
    const added = batched();
    mesh.add(added);
    frame();
    assert.deepEqual(worldPlace(added), [200, 11, 5]);
    other.children[0].add(root.children[0].children[0]);
    frame();
    assert.deepEqual(worldPlace(mesh), [300, 11, 5]);
    assert.deepEqual(worldPlace(added), [300, 11, 5]);
});

test('computes a part that stands still only once', () => {
    const { add, frame } = setup();
    const mesh = batched(), root = unit(mesh, 100);
    mesh.matrixAutoUpdate = false;
    add(root);
    frame();
    mesh.matrixWorld.elements[12] = -1;
    frame();
    assert.equal(mesh.matrixWorld.elements[12], -1);
});

test('forgets a removed entity, also when Three.js does not know it at the moment', () => {
    const { add, container, frame, group } = setup();
    const mesh = batched(), object = unit(mesh, 100), entity = add(object);
    const loose = unit(new THREE.Mesh(geometry, material), 100), looseEntity = add(loose);
    frame();
    container.remove(entity);
    container.remove(looseEntity);
    assert.equal(object.parent, null);
    assert.equal(loose.parent, null);
    assert.deepEqual(group.children, []);
    frame();
    assert.deepEqual(group.batchedMeshes, []);
    assert.deepEqual(container.getPickRoot().children, []);
    add(object);
    frame();
    assert.deepEqual(group.batchedMeshes, [mesh]);
});
