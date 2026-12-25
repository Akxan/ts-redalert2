import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EntityContainer, type EntityGroup } from '../../engine/gfx/EntityContainer';
import { BatchedMesh, BatchMode } from '../../engine/gfx/batch/BatchedMesh';
import { WorldScene } from '../../engine/renderable/WorldScene';
import { countCalls } from '../vfx/countCalls';

const geometry = new THREE.BoxGeometry(), material = new THREE.MeshBasicMaterial();
const still = <T extends THREE.Object3D>(object: T): T => Object.assign(object, { matrixAutoUpdate: false });
const group3D = () => still(new THREE.Object3D());
const batched = () => still(new BatchedMesh(geometry, material, BatchMode.Instancing));
const loose = () => still(new THREE.Mesh(geometry, material));
function place(object: THREE.Object3D, x: number, y = 0, z = 0): void {
    object.position.set(x, y, z);
    object.updateMatrix();
}
/** Hull, turret with a barrel, and a label that no batch draws. */
function createUnit(x: number) {
    const root = group3D(), hull = batched(), turret = group3D(), barrel = batched(), label = loose();
    place(root, x, 1);
    place(turret, 0, 10);
    root.add(hull, turret.add(barrel), label);
    label.visible = false;
    return { root, hull, turret, barrel, label };
}
function startScene() {
    const camera = WorldScene.createCamera({ width: 800, height: 600 });
    camera.updateMatrixWorld();
    const container = new EntityContainer(camera), group = container.get3DObject() as EntityGroup;
    let frames = 0;
    return {
        group,
        add(object: THREE.Object3D) {
            container.add({ create3DObject() { }, get3DObject: () => object, update() { } });
        },
        run(count = 1) {
            for (let i = 0; i < count; i++) {
                container.update(++frames * 16);
                group.updateMatrixWorld();
            }
        },
    };
}

test('walks through units that stand still only until it knows them', () => {
    const { add, group, run } = startScene();
    const units = Array.from({ length: 50 }, (_, i) => createUnit(100 + i));
    units.forEach(({ root }) => add(root));
    run(4);
    assert.equal(countCalls(group, ['updateObject'], () => run(60)), 0);
    assert.equal(group.batchedMeshes.length, 100);
    // One of them drives off, which is no matter for the others.
    const steps = countCalls(group, ['updateObject'], () => {
        for (let i = 0; i < 60; i++) {
            place(units[7].root, 200 + i, 1);
            run();
        }
    });
    assert.equal(steps, 60 * 5);
    assert.equal(units[7].barrel.matrixWorld.elements[12], 259);
});

test('sees in the same frame whatever changes about a unit that stood still', () => {
    const { add, group, run } = startScene();
    const { root, hull, turret, barrel, label } = createUnit(100), other = createUnit(300);
    const placeOf = ({ matrixWorld: { elements } }: THREE.Object3D) => [elements[12], elements[13], elements[14]];
    add(root);
    add(other.root);
    const change = (action: () => void) => {
        run(5);
        action();
        run();
    };
    change(() => place(turret, 5, 10));
    assert.deepEqual(placeOf(barrel), [105, 11, 0]);
    change(() => (turret.visible = false));
    assert.deepEqual(group.batchedMeshes, [hull, other.hull, other.barrel]);
    change(() => {
        place(turret, 7, 10);
        turret.visible = true;
    });
    assert.deepEqual(group.batchedMeshes, [hull, barrel, other.hull, other.barrel]);
    assert.deepEqual(placeOf(barrel), [107, 11, 0]);
    change(() => (label.visible = true));
    assert.deepEqual(group.children, [root]);
    assert.equal(group.hasLooseCasters, false);
    change(() => (label.castShadow = true));
    assert.equal(group.hasLooseCasters, true);
    // The number of parts stays the same.
    const gun = batched();
    change(() => turret.remove(barrel) && turret.add(gun));
    assert.deepEqual(group.batchedMeshes, [hull, gun, other.hull, other.barrel]);
    assert.deepEqual(placeOf(gun), [107, 11, 0]);
    change(() => other.turret.add(gun));
    assert.deepEqual(group.batchedMeshes, [hull, other.hull, other.barrel, gun]);
    assert.deepEqual(placeOf(gun), [300, 11, 0]);
    change(() => (root.visible = false));
    assert.deepEqual(group.children, []);
    assert.deepEqual(group.batchedMeshes, [other.hull, other.barrel, gun]);
});

test('shows the same as a walk in every frame, whatever happens in between', () => {
    const { add, group, run } = startScene();
    const units = Array.from({ length: 12 }, (_, i) => createUnit(100 + 40 * i));
    units.forEach(({ root }) => add(root));
    let seed = 7;
    const next = (count: number) => (seed = (seed * 48271) % 2147483647) % count;
    for (let frame = 0; frame < 3000; frame++) {
        // Often nothing happens for some frames.
        for (let actions = Math.max(0, next(9) - 6); actions > 0; actions--) {
            const { root } = units[next(units.length)], parts: THREE.Object3D[] = [];
            root.traverse((part) => void parts.push(part));
            const part = parts[next(parts.length)];
            switch (next(5)) {
                case 0:
                    place(part, next(50) + 100, next(9), next(9));
                    break;
                case 1:
                    part.visible = !part.visible;
                    break;
                case 2:
                    part.castShadow = !part.castShadow;
                    break;
                case 3:
                    part.add([group3D, batched, loose][next(3)]());
                    break;
                default: {
                    const target = units[next(units.length)].root;
                    if (part !== root && part !== target) {
                        parts.length < 8 ? target.add(part) : part.removeFromParent();
                    }
                }
            }
        }
        run();
        const batches: THREE.Object3D[] = [], children = new Set<THREE.Object3D>();
        let hasLooseCasters = false;
        const walk = (part: THREE.Object3D, parent: THREE.Matrix4, root: THREE.Object3D) => {
            if (!part.visible) {
                return;
            }
            const world = parent.clone().multiply(part.matrix);
            assert.deepEqual(part.matrixWorld.elements, world.elements);
            if (part instanceof BatchedMesh) {
                batches.push(part);
            }
            else if (part instanceof THREE.Mesh) {
                children.add(root);
                hasLooseCasters ||= part.castShadow;
            }
            part.children.forEach((child) => walk(child, world, root));
        };
        units.forEach(({ root }) => walk(root, new THREE.Matrix4(), root));
        assert.deepEqual(group.batchedMeshes, batches);
        assert.deepEqual(new Set(group.children), children);
        assert.equal(group.hasLooseCasters, hasLooseCasters);
    }
});
