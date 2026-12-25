import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EntityContainer, type EntityGroup } from '../../engine/gfx/EntityContainer';
import { RenderableContainer, Rhythm } from '../../engine/gfx/RenderableContainer';
import { WorldScene } from '../../engine/renderable/WorldScene';

/** World units along the x axis that move something about 1000 pixels sideways on the screen. */
const FAR_AWAY = 40000;

/** Something on the map that counts how often it is updated and how often somebody asks where it is. */
function createThing(rhythm?: Rhythm, x = 100) {
    const object = new THREE.Object3D();
    object.matrixAutoUpdate = false;
    object.position.y = 1;
    const thing = { rhythm, updates: 0, looks: 0, create3DObject() { }, get3DObject: () => object, update: () => void thing.updates++, moveTo: (to: number) => void (x = to) };
    Object.defineProperty(object.position, 'x', {
        get: () => {
            thing.looks++;
            return x;
        },
        set: (value: number) => void (x = value),
    });
    return thing;
}
const create = (count: number, rhythm?: Rhythm, x?: number) => Array.from({ length: count }, () => createThing(rhythm, x));
function startScene() {
    const camera = WorldScene.createCamera({ width: 800, height: 600 });
    camera.updateMatrixWorld();
    const container = new EntityContainer(camera), group = container.get3DObject() as EntityGroup;
    let frames = 0;
    return {
        container,
        look(x: number) {
            camera.position.set(x, 0, 0);
            camera.updateMatrixWorld();
        },
        run(count: number) {
            for (let i = 0; i < count; i++) {
                container.update(++frames * 16);
                group.updateMatrixWorld();
            }
        },
    };
}

test('updates a map full of things that rest a few at a time', () => {
    const container = new RenderableContainer(new THREE.Object3D());
    const trees = create(500, Rhythm.Never), bridges = create(100, Rhythm.InTurns), units = create(3);
    container.add(...trees, ...bridges, ...units);
    container.update(0);
    // What is new looks right in its first picture.
    assert.ok(bridges.every(({ updates }) => updates > 0));
    const sum = (things: { updates: number }[]) => things.reduce((total, { updates }) => total + updates, 0);
    const before = sum(bridges);
    container.update(16);
    assert.equal(sum(bridges) - before, 25);
    for (let i = 0; i < 38; i++) {
        container.update(32 + i * 16);
    }
    assert.equal(sum(trees), 0);
    assert.deepEqual(units.map(({ updates }) => updates), [40, 40, 40]);
    // Nobody is forgotten.
    assert.ok(bridges.every(({ updates }) => updates >= 10 && updates <= 12));
});

test('goes on in turns when some of them leave', () => {
    const container = new RenderableContainer(new THREE.Object3D());
    const things = create(9, Rhythm.InTurns);
    container.add(...things);
    container.update(0);
    container.remove(...things.slice(0, 5));
    const counts = things.map(({ updates }) => updates);
    for (let i = 1; i < 5; i++) {
        container.update(i * 16);
    }
    assert.deepEqual(things.slice(0, 5).map(({ updates }) => updates), counts.slice(0, 5));
    assert.deepEqual(things.slice(5).map(({ updates }, i) => updates - counts[i + 5]), [1, 1, 1, 1]);
    container.remove(...things.slice(5));
    assert.doesNotThrow(() => container.update(100));
});

test('updates a unit in every frame only while it is near the screen', () => {
    const { container, look, run } = startScene();
    const [here, there] = [100, FAR_AWAY].map((x) => createThing(Rhythm.InSight, x));
    container.add(here, there);
    run(1);
    here.updates = there.updates = 0;
    run(40);
    assert.equal(here.updates, 40);
    assert.equal(there.updates, 10);
    look(FAR_AWAY);
    run(1);
    here.updates = there.updates = 0;
    run(8);
    assert.equal(there.updates, 8);
    assert.equal(here.updates, 2);
});

test('does not look for things that cannot move while the view stands still', () => {
    const { container, look, run } = startScene();
    const trees = create(300, Rhythm.Never), tank = createThing(Rhythm.InSight);
    container.add(...trees, tank);
    run(1);
    const looks = () => trees.reduce((total, tree) => total + tree.looks, 0);
    const before = looks();
    run(60);
    assert.equal(looks(), before);
    assert.ok(tank.looks >= 60);
    // Somebody who drives into the picture is found.
    tank.moveTo(FAR_AWAY);
    run(1);
    assert.equal(container.getPickRoot().children.includes(tank.get3DObject()), false);
    tank.moveTo(100);
    run(1);
    assert.equal(container.getPickRoot().children.includes(tank.get3DObject()), true);
    assert.equal(looks(), before);
    look(FAR_AWAY);
    run(1);
    assert.deepEqual(container.getPickRoot().children, []);
    look(0);
    run(1);
    assert.equal(container.getPickRoot().children.length, 301);
});

test('nor while it only shakes and flashes come and go', () => {
    const { container, look, run } = startScene();
    const trees = create(300, Rhythm.Never);
    container.add(...trees);
    run(1);
    const looks = () => trees.reduce((total, tree) => total + tree.looks, 0);
    const before = looks();
    for (let i = 0; i < 60; i++) {
        const flash = createThing();
        container.add(flash);
        look(i % 2 ? 60 : -60);
        run(1);
        container.remove(flash);
    }
    assert.equal(looks(), before);
    assert.equal(container.getPickRoot().children.length, 300);
});

test('finds things that cannot move no later than others while the view scrolls', () => {
    const { container, look, run } = startScene();
    const places = Array.from({ length: 60 }, (_, i) => 2000 + i * 700);
    const trees = places.map((x) => createThing(Rhythm.Never, x)), units = places.map((x) => createThing(Rhythm.InSight, x));
    container.add(...trees, ...units);
    let seen = 0;
    for (let x = 0; x < 40000; x += 130) {
        look(x);
        run(1);
        const near = new Set(container.getPickRoot().children);
        units.forEach((unit, i) => {
            if (near.has(unit.get3DObject())) {
                seen++;
                assert.ok(near.has(trees[i].get3DObject()), `the tree at ${places[i]} is missing at ${x}`);
            }
        });
        assert.ok(near.size < 100);
    }
    assert.ok(seen > 1000);
});
