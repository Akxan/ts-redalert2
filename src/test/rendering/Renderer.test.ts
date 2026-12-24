import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BatchedMesh } from '../../engine/gfx/batch/BatchedMesh';
import { compileShaders } from '../../engine/gfx/compileShaders';
import { Renderer, type ScenePostPass, type ViewportArea } from '../../engine/gfx/Renderer';

function setup() {
    const calls: string[] = [], compiled: string[] = [];
    const programs: { usedTimes: number }[] = [];
    const gl = {
        info: { programs, render: { frame: 0 }, reset() { } },
        autoClear: false,
        autoClearDepth: false,
        clear: () => calls.push('clear'),
        clearDepth: () => calls.push('clearDepth'),
        setViewport: (...area: number[]) => calls.push(`viewport ${area.join(' ')}`),
        getContext: () => ({ isContextLost: () => false }),
        compile: (_seen: unknown, _camera: unknown, scene: string) => compiled.push(`${scene} after ${calls.filter((call) => call.startsWith('draw')).length} pictures`),
        render: (scene: string) => calls.push(`draw ${scene}`),
        setRenderTarget: (target: unknown) => calls.push(`target ${target}`),
        resetState: () => calls.push('reset'),
    };
    const renderer = new Renderer(1000, 700);
    (renderer as any).renderer = gl;
    const addScene = (scene: string, viewport: ViewportArea) => {
        const entry: { viewport: ViewportArea; scene: string; camera: object; postPass?: ScenePostPass; create3DObject(): void } = { scene, viewport, camera: { userData: {} }, create3DObject() { } };
        renderer.addScene(entry);
        return entry;
    };
    const world = addScene('world', { x: 0, y: 30, width: 832, height: 638 });
    addScene('ui', { x: 0, y: 0, width: 1000, height: 700 });
    return { calls, compiled, programs, gl, renderer, world, addScene };
}

test('runs the pass of a scene right after drawing it, with a viewport from the bottom left', () => {
    const { calls, gl, renderer, world } = setup();
    world.postPass = {
        render: (webgl, area) => {
            assert.equal(webgl, gl);
            calls.push(`pass ${area.x} ${area.y} ${area.width} ${area.height}`);
        },
        dispose() { },
    };
    renderer.render();
    assert.deepEqual(calls, ['clear', 'clearDepth', 'viewport 0 32 832 638', 'draw world', 'pass 0 32 832 638', 'clearDepth', 'viewport 0 0 1000 700', 'draw ui']);
    assert.equal(renderer.getWebGLRenderer(), gl as any);
});

test('removes a failing pass, reports it once and draws on', () => {
    const { calls, gl, renderer, world } = setup();
    let disposed = 0;
    world.postPass = {
        render: () => {
            gl.autoClear = true;
            throw new Error('no memory');
        },
        dispose: () => {
            disposed++;
            throw new Error('already gone');
        },
    };
    const reported: unknown[][] = [], original = console.error;
    console.error = (...args) => reported.push(args);
    try {
        renderer.render();
        calls.length = 0;
        renderer.render();
    }
    finally {
        console.error = original;
    }
    assert.equal(reported.length, 1);
    assert.equal(disposed, 1);
    assert.equal(world.postPass, undefined);
    assert.equal(gl.autoClear, false);
    assert.deepEqual(calls.filter((call) => call.startsWith('draw')), ['draw world', 'draw ui']);
});

test('compiles the shaders of a scene once, before it is drawn for the first time', () => {
    const { compiled, renderer, addScene } = setup();
    renderer.render();
    renderer.render();
    assert.deepEqual(compiled, ['world after 0 pictures', 'ui after 1 pictures']);
    addScene('menu', { x: 0, y: 0, width: 1000, height: 700 });
    renderer.render();
    assert.deepEqual(compiled.slice(2), ['menu after 6 pictures']);
});

test('asks for the shaders of all that the camera can see, but not for those of meshes that are drawn in batches', () => {
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(), asked: string[] = [];
    const add = (name: string, mesh: THREE.Mesh, parent: THREE.Object3D = scene) => {
        mesh.name = name;
        parent.add(mesh);
        return mesh;
    };
    add('shot that nobody has fired yet', new THREE.Mesh()).visible = false;
    add('batch', new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.Material(), 1));
    add('blade', new THREE.Mesh(), add('tank', new BatchedMesh(new THREE.BufferGeometry(), new THREE.Material())));
    const compile = (seen: THREE.Object3D, seenBy: THREE.Camera, whole: THREE.Scene) => {
        assert.equal(whole, scene);
        assert.equal(seenBy, camera);
        seen.traverse((object) => asked.push(object.name));
    };
    compileShaders({ compile } as unknown as THREE.WebGLRenderer, scene, camera);
    assert.deepEqual(asked, ['', 'shot that nobody has fired yet', 'batch', 'blade']);
});

test('keeps every shader that was used, but not without limit', () => {
    const { programs, renderer } = setup();
    programs.push({ usedTimes: 1 }, { usedTimes: 3 });
    renderer.render();
    programs.push({ usedTimes: 1 });
    renderer.render();
    renderer.render();
    assert.deepEqual(programs.map(({ usedTimes }) => usedTimes), [2, 4, 2]);
    for (let i = 0; i < 200; i++) programs.push({ usedTimes: 1 });
    renderer.render();
    const kept = programs.filter(({ usedTimes }) => usedTimes > 1).length;
    assert.ok(kept > 50 && kept < 150);
});
