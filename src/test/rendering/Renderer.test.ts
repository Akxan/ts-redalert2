import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GraphicsHealth } from '../../engine/gfx/recovery/GraphicsHealth';
import { Renderer, type ScenePipeline, type ScenePostPass, type ViewportArea } from '../../engine/gfx/Renderer';
import { getVisualQuality } from '../../performance/quality/QualityManager';
import { EffectsQuality } from '../../performance/quality/VisualQuality';
import { BoxedVar } from '../../util/BoxedVar';

function setup(outputScale?: number) {
    const calls: string[] = [], compiled: string[] = [];
    const programs: { type: string; usedTimes: number }[] = [];
    const gl = {
        info: { programs, render: { frame: 0 }, reset() { } },
        autoClear: false,
        autoClearDepth: false,
        clear: () => calls.push('clear'),
        clearDepth: () => calls.push('clearDepth'),
        setViewport: (...area: number[]) => calls.push(`viewport ${area.join(' ')}`),
        compile: (scene: string) => compiled.push(`${scene} after ${calls.filter((call) => call.startsWith('draw')).length} pictures`),
        render: (scene: unknown) => calls.push(typeof scene === 'string' ? `draw ${scene}` : 'enlarge'),
        copyFramebufferToTexture: ({ image }: any, corner: { x: number; y: number }) => calls.push(`copy ${corner.x} ${corner.y} ${image.width} ${image.height}`),
        setPixelRatio: (ratio: number) => calls.push(`ratio ${ratio}`),
        setSize: (width: number, height: number) => calls.push(`size ${width} ${height}`),
        setRenderTarget: (target: unknown) => calls.push(`target ${target}`),
        resetState: () => calls.push('reset'),
        getContext: () => ({ isContextLost: () => false }),
    };
    const renderer = new Renderer(1000, 700, outputScale, new GraphicsHealth(() => ({ isGranted: true, reason: '' })));
    (renderer as any).renderer = gl;
    const addScene = (scene: string, viewport: ViewportArea) => {
        const entry = {
            scene, viewport, camera: { userData: {} as { pixelScale?: number } }, postPass: undefined as ScenePostPass | undefined,
            pipeline: undefined as ScenePipeline | undefined,
            keepsGamePixels: undefined as boolean | undefined, create3DObject() { },
        };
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

test('draws the battlefield in game pixels and enlarges it, everything else at the resolution of the screen', () => {
    const { calls, renderer, world } = setup(2);
    world.keepsGamePixels = true;
    world.postPass = {
        render: (_webgl, area, pixelScale) => calls.push(`pass ${area.x} ${area.y} ${area.width} ${area.height} x${pixelScale}`),
        dispose() { },
    };
    renderer.render();
    // Viewports are in game pixels, passes and copies in pixels of the drawing buffer.
    assert.deepEqual(calls, [
        'clear', 'clearDepth', 'viewport 0 32 416 319', 'draw world', 'pass 0 64 832 638 x1', 'viewport 0 32 832 638', 'copy 0 64 832 638', 'enlarge',
        'clearDepth', 'viewport 0 0 1000 700', 'draw ui',
    ]);
    assert.equal(world.camera.userData.pixelScale, 1);
    calls.length = 0;
    world.keepsGamePixels = false;
    renderer.render();
    assert.deepEqual(calls.slice(2, 6), ['viewport 0 32 832 638', 'draw world', 'pass 0 64 1664 1276 x2', 'clearDepth']);
    assert.equal(world.camera.userData.pixelScale, 2);
    calls.length = 0;
    world.keepsGamePixels = true;
    renderer.setSize(1000, 700, 1);
    renderer.render();
    assert.deepEqual(calls.slice(0, 7), ['ratio 1', 'size 1000 700', 'clear', 'clearDepth', 'viewport 0 32 832 638', 'draw world', 'pass 0 32 832 638 x1']);
    assert.ok(!calls.includes('enlarge'));
    assert.deepEqual(renderer.getSize(), { width: 1000, height: 700 });
});

test('draws the battlefield at full resolution if it cannot be enlarged', () => {
    const { calls, gl, renderer, world } = setup(2);
    world.keepsGamePixels = true;
    gl.copyFramebufferToTexture = () => {
        throw new Error('no memory');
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
    assert.deepEqual(calls.slice(2, 4), ['viewport 0 32 832 638', 'draw world']);
});

test('a pipeline draws in place of the renderer at the resolution of the screen, and its failure ends in the plain picture', () => {
    const { calls, renderer, world } = setup(2);
    let hasFailed = false;
    world.keepsGamePixels = true;
    world.pipeline = {
        render: (_webgl, area, pixelScale) => {
            if (hasFailed) {
                throw new Error('no memory');
            }
            calls.push(`pipeline ${area.x} ${area.y} ${area.width} ${area.height} x${pixelScale}`);
        },
        dispose: () => calls.push('dispose'),
    };
    renderer.render();
    assert.deepEqual(calls.slice(2, 5), ['viewport 0 32 832 638', 'pipeline 0 64 1664 1276 x2', 'clearDepth']);
    hasFailed = true;
    calls.length = 0;
    const reported: unknown[][] = [], original = console.error;
    console.error = (...args) => reported.push(args);
    try {
        renderer.render();
    }
    finally {
        console.error = original;
    }
    assert.equal(reported.length, 1);
    assert.deepEqual(calls.slice(2, 8), ['viewport 0 32 832 638', 'target null', 'reset', 'dispose', 'viewport 0 32 832 638', 'draw world']);
    calls.length = 0;
    renderer.render();
    assert.deepEqual(calls.slice(2, 4), ['viewport 0 32 416 319', 'draw world']);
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

test('keeps every shader that can come back, but not without limit', () => {
    const { programs, renderer } = setup();
    const program = (type: string, usedTimes = 1) => ({ type, usedTimes, isReady: () => false });
    const [sprites, smoke, models] = [program('PaletteBasicMaterial'), program('RawShaderMaterial'), program('PalettePhongMaterial', 3)];
    programs.push(sprites, smoke, models);
    renderer.render();
    renderer.render();
    assert.deepEqual(programs.map(({ usedTimes }) => usedTimes), [2, 1, 4]);
    // Three.js fills the gap of a deleted program with the last one.
    const lines = program('LineBasicMaterial');
    programs.splice(1, 2, lines, models);
    programs.push(program('ShadowMaterial'));
    renderer.render();
    renderer.render();
    assert.deepEqual(programs.map(({ usedTimes }) => usedTimes), [2, 2, 4, 2]);
    for (let i = 0; i < 200; i++) programs.push(program('MeshBasicMaterial'));
    renderer.render();
    const kept = programs.filter(({ usedTimes }) => usedTimes > 1).length;
    assert.ok(kept > 50 && kept < 150);
});

test('draws again after the context came back and tells it, because the canvases of the interface are empty then', () => {
    const { calls, gl, renderer } = setup();
    const canvas = Object.assign(new EventTarget(), { style: {} }) as unknown as HTMLCanvasElement;
    Object.assign(gl, { domElement: canvas, dispose: () => calls.push('dispose') });
    renderer.createGlRenderer = (kept) => {
        assert.ok(!kept || kept === canvas);
        return gl as any;
    };
    renderer.init({ appendChild() { } } as unknown as HTMLElement);
    // The interface listens to the canvas, after the renderer.
    renderer.getCanvas().addEventListener('webglcontextrestored', () => {
        calls.push('restored');
        renderer.render();
    });
    calls.length = 0;
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    renderer.render();
    assert.deepEqual(calls, []);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    // A choice by hand ends the careful mode, which other tests must not inherit.
    const setting = new BoxedVar<EffectsQuality>(EffectsQuality.Auto);
    getVisualQuality().bind(setting);
    setting.value = EffectsQuality.High;
    setting.value = EffectsQuality.Auto;
    assert.deepEqual(calls.slice(0, 3), ['dispose', 'restored', 'clear']);
    assert.ok(calls.includes('draw ui'));
});
