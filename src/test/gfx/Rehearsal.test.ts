import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Renderer } from '../../engine/gfx/Renderer';
import { GraphicsHealth } from '../../engine/gfx/recovery/GraphicsHealth';
import { setCue, setPreparation, setSpare } from '../../engine/gfx/rehearsal/cues';
import { Rehearsal } from '../../engine/gfx/rehearsal/Rehearsal';
import { castStandIns, drawWith } from '../../engine/gfx/rehearsal/standIns';

function createMesh(material: THREE.Material, more: Record<string, number> = {}): THREE.Mesh<THREE.InstancedBufferGeometry> {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3));
    Object.entries(more).forEach(([name, size]) => geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Uint8Array(size * 4), size, true)));
    geometry.instanceCount = 0;
    return new THREE.Mesh(geometry, material);
}

const shaderOf = (material: THREE.Material) => material.name;
const material = (name: string, values: THREE.MaterialParameters = {}) => new THREE.MeshBasicMaterial({ name, ...values });

test('one thing of each kind stands in for all others of it, hidden or not', () => {
    const scene = new THREE.Scene(), camera = new THREE.Camera(), hidden = new THREE.Group();
    const a = createMesh(material('a')), sameShader = createMesh(material('a')), glowing = createMesh(material('a', { blending: THREE.AdditiveBlending }));
    const marked = createMesh(material('a'), { aMark: 4 }), cut = createMesh(material('a', { clippingPlanes: [new THREE.Plane()] })), other = createMesh(material('b'));
    hidden.visible = false;
    hidden.add(other);
    scene.add(a, sameShader, glowing, marked, cut, hidden);
    const cast = castStandIns([scene], camera, shaderOf).map(({ object }) => Object.getPrototypeOf(object));
    assert.deepEqual(cast, [a, glowing, marked, cut, other]);
});

test('a shadow has a shader of its own', () => {
    const scene = new THREE.Scene(), [one, two, three] = [0, 0, 0].map(() => createMesh(material('a')));
    one.castShadow = two.castShadow = true;
    one.userData.solid = { shadow: material('thin') };
    two.userData.solid = three.userData.solid = { shadow: material('thick') };
    scene.add(one, two, three);
    assert.deepEqual(castStandIns([scene], new THREE.Camera(), shaderOf).map(({ object }) => Object.getPrototypeOf(object)), [one, two, three]);
});

test('nobody stands in for what is not drawn with this camera', () => {
    const scene = new THREE.Scene(), spare = new THREE.Group(), empty = new THREE.Mesh(new THREE.BufferGeometry(), material('a')), elsewhere = createMesh(material('b'));
    elsewhere.layers.set(1);
    spare.add(createMesh(material('c')));
    setSpare(spare, true);
    scene.add(spare, empty, elsewhere, new THREE.Group());
    assert.deepEqual(castStandIns([scene], new THREE.Camera(), shaderOf), []);
    setSpare(spare, false);
    assert.equal(castStandIns([scene], new THREE.Camera(), shaderOf).length, 1);
});

test('stand-ins are small and seen while something is drawn, and leave no trace', () => {
    const scene = new THREE.Scene(), geometry = createMesh(material('a')).geometry;
    const [one, two] = [material('a'), material('b')].map((look) => new THREE.Mesh(geometry, look)), child = new THREE.Object3D();
    one.visible = two.visible = false;
    one.add(child);
    geometry.setDrawRange(3, 9);
    scene.add(one, two);
    const range = geometry.drawRange, standIns = castStandIns([scene], new THREE.Camera(), shaderOf);
    let drawn = 0;
    const draw = () => {
        const now = scene.children.slice(2) as THREE.Mesh<THREE.InstancedBufferGeometry>[];
        assert.deepEqual(now.map(({ visible, frustumCulled, children }) => [visible, frustumCulled, children.length]), [[true, false, 0], [true, false, 0]]);
        assert.deepEqual(now.map(({ geometry: { drawRange: { start, count }, instanceCount } }) => [start, count, instanceCount]), [[0, 6, 1], [0, 6, 1]]);
        drawn++;
    };
    drawWith(standIns, draw);
    assert.throws(() => drawWith(standIns, () => {
        draw();
        throw new Error('no memory');
    }), /no memory/);
    assert.equal(drawn, 2);
    assert.deepEqual(scene.children, [one, two]);
    assert.equal(geometry.drawRange, range);
    assert.equal(geometry.instanceCount, 0);
    assert.deepEqual([one.visible, two.visible, one.children.length], [false, false, 1]);
});

function createCard() {
    const fences: { isDone: boolean }[] = [], programs: { isReady(): boolean }[] = [], compiled: number[] = [];
    const gl = {
        SIGNALED: 1, SYNC_STATUS: 2, SYNC_GPU_COMMANDS_COMPLETE: 3,
        fenceSync: () => {
            fences.push({ isDone: true });
            return fences.at(-1);
        },
        getSyncParameter: (fence: { isDone: boolean }) => Number(fence.isDone),
        deleteSync: () => { }, flush: () => { }, isContextLost: () => false,
    };
    const calls: string[] = [];
    const renderer = {
        info: { programs, render: { frame: 0 }, reset() { } }, properties: { get: () => ({}) }, getContext: () => gl,
        compile: (group: THREE.Object3D) => compiled.push(group.children.length),
        clear: () => calls.push('clear'), clearDepth() { }, setViewport() { }, resetState: () => calls.push('reset'), setRenderTarget() { },
        render: (scene: THREE.Object3D) => calls.push(`draw ${scene.children.length}`),
    };
    return { fences, programs, compiled, calls, renderer: renderer as unknown as THREE.WebGLRenderer };
}

test('asks for all shaders, waits for them and for the card, then draws everything once', () => {
    const { fences, programs, compiled, renderer } = createCard(), calls: string[] = [];
    const scene = new THREE.Scene(), things = Array.from({ length: 6 }, (_, i) => createMesh(material(`${i}`)));
    const slow = { isReady: () => false };
    things.forEach((thing) => (thing.visible = false));
    setCue(things[0], () => calls.push('cue'));
    setPreparation(things[1], () => calls.push('prepare'));
    scene.add(...things);
    const rehearsal = new Rehearsal(renderer, {
        scenes: [scene], camera: new THREE.Camera(), update: () => calls.push('update'),
        requestShaders: () => {
            calls.push('request');
            programs.push(slow, { isReady: () => true });
        },
        draw: () => calls.push(`draw ${scene.children.length}`),
    });
    assert.equal(rehearsal.advance(), 0.25);
    assert.equal(rehearsal.advance(), 0.25);
    assert.deepEqual(calls, ['update', 'prepare', 'update', 'request']);
    assert.deepEqual(compiled, [6]);
    slow.isReady = () => true;
    rehearsal.advance();
    rehearsal.advance();
    assert.deepEqual(calls.splice(0), ['update', 'prepare', 'update', 'request', 'update', 'cue']);
    fences.at(-1)!.isDone = false;
    rehearsal.advance();
    assert.deepEqual(calls, []);
    fences.at(-1)!.isDone = true;
    const shares = Array.from({ length: 5 }, () => rehearsal.advance());
    // The whole picture, then with four and with the last two of them.
    assert.deepEqual(calls, ['draw 6', 'draw 10', 'draw 8']);
    assert.deepEqual(shares.slice(-2), [1, 1]);
    assert.ok(shares.every((share, i) => !i || share >= shares[i - 1]));
    assert.deepEqual(scene.children, things);
});

let hidden = false;
const page = globalThis as { document?: unknown }, { document } = page;
beforeEach(() => {
    hidden = false;
    page.document = { get hidden() { return hidden; } };
});
afterEach(() => (page.document = document));

function setup() {
    const card = createCard(), renderer = new Renderer(1000, 700, 1, new GraphicsHealth()), scene = new THREE.Scene();
    (renderer as any).renderer = card.renderer;
    scene.add(createMesh(material('a')));
    const world = { scene, camera: new THREE.Camera(), viewport: { x: 0, y: 0, width: 1000, height: 700 }, update() { }, create3DObject() { } };
    return { ...card, card: card.renderer, renderer, world };
}

test('a scene is rehearsed behind what is on the canvas', async () => {
    const { calls, renderer, world } = setup(), shares: number[] = [];
    const done = renderer.rehearse(world, (share) => shares.push(share));
    for (let i = 0; renderer.isRehearsing; i++) {
        assert.ok(i < 20);
        renderer.render();
        assert.equal(calls.at(-1), 'clear');
    }
    await done;
    assert.deepEqual(calls.filter((call) => call !== 'clear'), ['draw 1', 'draw 2']);
    assert.equal(shares.at(-1), 1);
    renderer.render();
    assert.equal(calls.at(-1), 'clear');
});

test('nobody waits for a rehearsal that fails, that is stopped or that nobody could see', async () => {
    const { calls, card, renderer, world } = setup(), told: unknown[][] = [], original = console.warn;
    card.compile = () => {
        throw new Error('no memory');
    };
    console.warn = (...args) => told.push(args);
    try {
        const failing = renderer.rehearse(world);
        renderer.render();
        await failing;
    }
    finally {
        console.warn = original;
    }
    assert.equal(told.length, 1);
    assert.ok(calls.includes('reset'));
    const stopped = renderer.rehearse(world);
    renderer.stopRehearsal();
    await stopped;
    const unseen = renderer.rehearse(world);
    hidden = true;
    await unseen;
    assert.equal(renderer.isRehearsing, false);
    (renderer as any).isContextLost = true;
    await renderer.rehearse(world);
});
