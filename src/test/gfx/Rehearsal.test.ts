import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Renderer } from '../../engine/gfx/Renderer';
import { GraphicsHealth } from '../../engine/gfx/recovery/GraphicsHealth';
import { setCue, setHelper, setLate, setPreparation, setSpare } from '../../engine/gfx/rehearsal/cues';
import { LateRehearsal, withoutLate } from '../../engine/gfx/rehearsal/LateRehearsal';
import { isBroken, type Program } from '../../engine/gfx/rehearsal/programOf';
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
    const fences: { isDone: boolean }[] = [], programs: { isReady(): boolean; program?: string }[] = [], compiled: number[] = [], waited: string[] = [], extensions = { has: () => true };
    const gl = {
        SIGNALED: 1, SYNC_STATUS: 2, SYNC_GPU_COMMANDS_COMPLETE: 3, LINK_STATUS: 4,
        getProgramParameter: (program: string) => waited.push(program),
        fenceSync: () => {
            fences.push({ isDone: true });
            return fences.at(-1);
        },
        getSyncParameter: (fence: { isDone: boolean }) => Number(fence.isDone),
        deleteSync: () => { }, flush: () => { }, isContextLost: () => false,
    };
    const calls: string[] = [], known = new Map<THREE.Material, object>();
    const renderer = {
        info: { programs, render: { frame: 0 }, reset() { } }, properties: { get: (material: THREE.Material) => ({ currentProgram: known.get(material) }) }, getContext: () => gl, extensions,
        compile: (group: THREE.Object3D) => compiled.push(group.children.length),
        clear: () => calls.push('clear'), clearDepth() { }, setViewport() { }, resetState: () => calls.push('reset'), setRenderTarget() { }, getRenderTarget: () => null,
        render: (scene: THREE.Object3D) => calls.push(`draw ${scene.children.length}`),
    };
    return { fences, programs, compiled, waited, extensions, calls, known, renderer: renderer as unknown as THREE.WebGLRenderer };
}

test('asks for all shaders and draws with each of them as soon as it is there', () => {
    const { fences, programs, compiled, known, renderer } = createCard(), calls: string[] = [];
    const scene = new THREE.Scene(), things = Array.from({ length: 6 }, (_, i) => createMesh(material(`${i}`)));
    const slow = { isReady: () => false }, own = { isReady: () => false };
    things.forEach((thing) => (thing.visible = false));
    setCue(things[0], () => calls.push('cue'));
    setPreparation(things[1], () => calls.push('prepare'));
    scene.add(...things);
    things.slice(1).forEach((thing) => known.set(thing.material as THREE.Material, { isReady: () => true }));
    known.set(things[0].material as THREE.Material, own);
    const rehearsal = new Rehearsal(renderer, {
        scenes: [scene], camera: new THREE.Camera(), update: () => calls.push('update'),
        listPasses: () => [() => {
            calls.push('pass');
            programs.push(slow, { isReady: () => true });
        }],
        listShaders: () => [() => {
            calls.push('shadow');
            programs.push(own);
        }],
        draw: () => calls.push(`draw ${scene.children.length}`),
        drawAll: () => calls.push(`draw all ${scene.children.length}`),
    });
    // Nothing can be drawn without the passes, so nothing else is asked for.
    const shares = [rehearsal.advance(), rehearsal.advance()];
    assert.deepEqual(calls.splice(0), ['update', 'prepare', 'update', 'pass']);
    assert.deepEqual(compiled, []);
    slow.isReady = () => true;
    shares.push(...Array.from({ length: 8 }, () => rehearsal.advance()));
    // Then the passes alone and five of the things, a few more each time, while the first one is still being built.
    assert.deepEqual(calls.splice(0), ['shadow', 'draw 0', 'draw 1', 'draw 2', 'draw 2']);
    assert.deepEqual(compiled, [1, 1, 1, 1, 1, 1, 6]);
    assert.ok(rehearsal.isBuilding);
    own.isReady = () => true;
    shares.push(rehearsal.advance());
    assert.deepEqual(calls.splice(0), ['update', 'draw 1', 'cue']);
    fences.at(-1)!.isDone = false;
    shares.push(rehearsal.advance());
    assert.deepEqual(calls, []);
    fences.at(-1)!.isDone = true;
    shares.push(...Array.from({ length: 3 }, () => rehearsal.advance()));
    assert.deepEqual(calls, ['draw all 6']);
    assert.equal(shares.at(-1), 1);
    assert.ok(shares.every((share, i) => !i || share >= shares[i - 1]));
    assert.deepEqual(scene.children, things);
});

test('the loading screen does not wait for what comes late, unless the driver cannot be asked', () => {
    for (const canAsk of [true, false]) {
        const { compiled, extensions, renderer } = createCard(), scene = new THREE.Scene(), drawn: number[] = [];
        const [usual, late, idle, shown] = [0, 0, 0, 0].map((_, i) => createMesh(material(`${i}`)));
        extensions.has = () => canAsk;
        late.visible = false;
        shown.geometry.instanceCount = 3;
        scene.add(usual, late, idle, shown);
        [late, idle, shown].forEach((thing) => setLate(thing, true));
        const rehearsal = new Rehearsal(renderer, { scenes: [scene], camera: new THREE.Camera(), update() { }, listPasses: () => [], listShaders: () => [], draw() { }, drawAll: () => drawn.push(scene.children.length) });
        for (let i = 0; rehearsal.advance() < 1; i++) {
            assert.ok(i < 20);
        }
        assert.deepEqual(compiled, canAsk ? [1, 1, 2] : [1, 1, 1, 1, 4]);
        assert.equal(drawn.at(-1), canAsk ? 2 : 4);
        assert.deepEqual(scene.children, [usual, late, idle, shown]);
    }
});

test('what comes late is hidden until its shader is there, one after the other and the wanted ones first', () => {
    const { calls, known, programs, renderer } = createCard(), scene = new THREE.Scene(), raw = (name: string) => new THREE.RawShaderMaterial({ name });
    const [a, b, c, twin] = ['a', 'b', 'c', 'c'].map((name) => createMesh(raw(name))), usual = createMesh(material('usual')), asked: string[] = [];
    const states = new Map([a, b, c, twin].map(({ material }) => [(material as THREE.Material).name, { isReady: (): boolean => false }]));
    [a, b, c, twin].forEach((thing) => {
        thing.visible = false;
        setLate(thing, true);
    });
    setHelper(b, () => asked.push('helper'));
    scene.add(usual, a, b, c, twin);
    renderer.compile = ((stage: THREE.Object3D) => {
        const own = (stage.children[0] as THREE.Mesh).material as THREE.Material, state = states.get(own.name)!;
        asked.push(own.name);
        known.set(own, state);
        programs.includes(state) || programs.push(state);
    }) as never;
    const late = new LateRehearsal(renderer, [scene], new THREE.Camera()), masks = () => [usual, a, b, c, twin].map(({ layers }) => layers.mask);
    assert.deepEqual(masks(), [1, 0, 0, 0, 0]);
    let now = 0;
    const pass = (frames: number) => {
        for (let i = 0; i < frames; i++) {
            late.advance(now += 16);
        }
    };
    // Somebody shows the second one already. The first is only there until it has been drawn once, there is nothing in it.
    a.visible = b.visible = true;
    b.geometry.instanceCount = 1;
    pass(40);
    assert.deepEqual(asked, ['b', 'helper']);
    states.get('b')!.isReady = () => true;
    pass(4);
    assert.deepEqual(masks(), [1, 0, 1, 0, 0]);
    assert.equal(calls.filter((call) => call.startsWith('draw')).length, 1);
    pass(40);
    states.get('a')!.isReady = states.get('c')!.isReady = () => true;
    pass(60);
    // The last one has the shader of another one, so nobody has to wait for it.
    assert.deepEqual([asked, late.rest, masks()], [['b', 'helper', 'a', 'c', 'c'], 0, [1, 1, 1, 1, 1]]);
});

test('whoever ends the late rehearsal gets everything back', () => {
    const { renderer } = createCard(), scene = new THREE.Scene(), group = new THREE.Group(), inside = createMesh(material('a')), spare = createMesh(material('b'));
    group.visible = false;
    group.add(inside);
    scene.add(group, spare);
    inside.layers.set(3);
    setLate(group, true);
    setSpare(spare, true);
    const camera = new THREE.Camera();
    camera.layers.enableAll();
    const late = new LateRehearsal(renderer, [scene], camera);
    // The mouse still has to find what something else shows.
    assert.deepEqual([inside.layers.mask, spare.layers.mask, late.rest], [0, 1, 2]);
    late.dispose();
    assert.deepEqual([inside.layers.mask, late.rest], [8, 0]);
    withoutLate([scene], () => assert.deepEqual(scene.children, []));
    assert.deepEqual(scene.children, [group, spare]);
});

test('only some shaders are built at the same time, and a frame passes in between', () => {
    const { programs, renderer } = createCard(), built = Array.from({ length: 40 }, () => ({ isDone: false }));
    const stage = { scenes: [], camera: new THREE.Camera(), update() { }, draw() { }, drawAll() { }, listPasses: () => [], listShaders: () => built.map((shader) => () => void programs.push({ isReady: () => shader.isDone })) };
    const rehearsal = new Rehearsal(renderer, stage);
    let last = rehearsal.advance(), most = programs.length;
    assert.ok(most >= 2 && most <= 8);
    for (let i = 0; rehearsal.isBuilding; i++) {
        assert.ok(i < 60);
        const next = built.find(({ isDone }) => !isDone);
        next && (next.isDone = true);
        const share = rehearsal.advance();
        assert.ok(share >= last && built.slice(0, programs.length).filter(({ isDone }) => !isDone).length <= most);
        last = share;
    }
    assert.equal(programs.length, 40);
    assert.ok(built.every(({ isDone }) => isDone));
});

test('a driver that cannot be asked is waited for, one shader after the other, and a frame passes after each slow one', () => {
    const { programs, waited, extensions, renderer } = createCard(), { now } = performance;
    let time = 0;
    extensions.has = () => false;
    performance.now = () => time;
    try {
        const gl = renderer.getContext(), wait = gl.getProgramParameter, millis: Record<string, number> = { a: 5, b: 100, c: 200 };
        gl.getProgramParameter = ((program: string, name: number) => {
            time += millis[program];
            return wait(program as never, name);
        }) as never;
        const listShaders = () => ['a', 'b', 'c'].map((program) => () => void programs.push({ isReady: () => true, program }));
        const rehearsal = new Rehearsal(renderer, { scenes: [], camera: new THREE.Camera(), update() { }, draw() { }, drawAll() { }, listPasses: () => [], listShaders });
        rehearsal.advance();
        assert.deepEqual(waited, ['a', 'b']);
        rehearsal.advance();
        assert.deepEqual(waited, ['a', 'b', 'c']);
    }
    finally {
        performance.now = now;
    }
});

test('the driver is asked for its messages only when a shader is broken, and only once', () => {
    const asked: string[] = [], told: unknown[][] = [], original = console.error;
    const gl = {
        LINK_STATUS: 4, isContextLost: () => false, getProgramParameter: (program: string) => program !== 'bad',
        getProgramInfoLog: (program: string) => asked.push(program) && 'no link', getShaderInfoLog: (shader: string) => asked.push(shader) && 'line 7',
    };
    const renderer = { getContext: () => gl } as unknown as THREE.WebGLRenderer;
    const [good, bad] = ['good', 'bad'].map((program) => ({ name: program, program, vertexShader: 'v', fragmentShader: 'f', isReady: () => true }) as unknown as Program);
    console.error = (...args) => told.push(args);
    try {
        assert.deepEqual([good, bad, bad, good].map((program) => isBroken(renderer, program)), [false, true, true, false]);
    }
    finally {
        console.error = original;
    }
    assert.deepEqual(asked, ['bad', 'v', 'f']);
    assert.deepEqual(told, [['THREE.WebGLProgram: Shader Error in bad:', 'no link', 'line 7', 'line 7']]);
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
    assert.deepEqual(calls.filter((call) => call !== 'clear'), ['draw 0', 'draw 1', 'draw 1']);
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

test('the battlefield keeps its late things for later, whatever is drawn above it', async () => {
    const { renderer, world } = setup(), late = createMesh(new THREE.RawShaderMaterial()), panel = { ...world, scene: new THREE.Scene() };
    late.visible = false;
    setLate(late, true);
    world.scene.add(late);
    renderer.addScene(panel);
    renderer.render();
    const done = renderer.rehearse(world, undefined, panel);
    for (let i = 0; renderer.isRehearsing; i++) {
        assert.ok(i < 20);
        renderer.render();
    }
    await done;
    assert.equal(late.layers.mask, 1);
    renderer.removeScene(panel);
    renderer.addScene(world);
    renderer.addScene(panel);
    assert.equal(late.layers.mask, 0);
    renderer.removeScene(world);
    assert.equal(late.layers.mask, 1);
});
