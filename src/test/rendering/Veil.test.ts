import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { viewFrame } from '../../engine/vfx/core/ViewFrame';
import { ViewWindow } from '../../engine/vfx/core/ViewWindow';
import { QuadLayer } from '../../engine/vfx/weather/layers/WeatherLayer';
import { createScene } from '../vfx/fixture';
import { Veil } from '../../engine/view3d/pipeline/Veil';
import { isLate, setLate } from '../../engine/gfx/rehearsal/cues';

const surfaces = { uDepth: { value: null }, uEye: { value: new THREE.Vector4(0, 0, 0, 1000) } };

/** Knows only what a veil asks of it, and which targets were drawn into. */
function createRenderer() {
    const drawn: THREE.WebGLRenderTarget[] = [];
    let target: THREE.WebGLRenderTarget;
    const renderer = {
        getClearAlpha: () => 1, getClearColor: () => { }, setClearColor: () => { }, clear: () => { },
        setRenderTarget: (next: THREE.WebGLRenderTarget) => void (target = next), render: () => void drawn.push(target),
    } as unknown as THREE.WebGLRenderer;
    return { renderer, drawn };
}

test('costs nothing while nothing is in it, and is as coarse as it is told', () => {
    const veil = new Veil(5), camera = new THREE.OrthographicCamera(-500, 500, 250, -250, 1, 1000), { renderer, drawn } = createRenderer(), thing = new THREE.Object3D();
    veil.scene.add(thing);
    thing.visible = false;
    veil.draw(renderer, camera, 1001, 500, surfaces);
    expect(drawn.length).toBe(0);
    expect(veil.cover.visible).toBe(false);
    thing.visible = true;
    veil.draw(renderer, camera, 1001, 500, surfaces);
    veil.grain = 3;
    veil.draw(renderer, camera, 1001, 500, surfaces);
    expect(drawn.map(({ width, height }) => [width, height])).toEqual([[501, 250], [334, 167]]);
    expect(veil.cover.visible).toBe(true);
    veil.dispose();
});

test('its cover is no larger than what is in it', () => {
    const veil = new Veil(5), view = new ViewWindow(createScene());
    view.update();
    veil.beginBox(view);
    expect(veil.box.x < veil.box.z).toBe(false);
    const { x, z } = viewFrame.toPlace(view.centerX + view.halfWidth / 2, view.centerY, { x: 0, z: 0 });
    veil.include(x, 0, z, 10);
    expect(veil.box.x).toBeGreaterThan(0.4);
    expect(veil.box.z).toBeLessThan(0.6);
    expect(veil.box.y).toBeLessThan(0);
    expect(veil.box.w).toBeGreaterThan(0);
    veil.dispose();
});

test('a layer goes into its veil with the 3D view and comes back with the classic one', () => {
    const veil = new Veil(5), root = new THREE.Object3D(), layer = new QuadLayer({ vertexShader: '', fragmentShader: '', uniforms: {}, renderOrder: 1, veil });
    root.add(layer.mesh);
    layer.show(1);
    expect(layer.mesh.parent).toBe(root);
    viewFrame.isSolid = true;
    layer.show(1);
    expect(layer.mesh.parent).toBe(veil.scene);
    viewFrame.isSolid = false;
    layer.show(1);
    expect(layer.mesh.parent).toBe(root);
    layer.dispose();
    veil.dispose();
});

test('the loading screen waits for its cover only when something is to be seen in it from the start', () => {
    const veil = new Veil(5), thing = new THREE.Object3D(), stage = { veils: new Set<Veil>() };
    veil.scene.add(thing);
    setLate(thing, true);
    thing.visible = false;
    veil.follow(stage);
    expect([stage.veils.has(veil), isLate(thing), isLate(veil.cover)]).toEqual([true, true, true]);
    thing.visible = true;
    veil.follow(stage);
    expect([isLate(thing), isLate(veil.cover)]).toEqual([false, false]);
    veil.follow(undefined);
    expect(veil.cover.visible).toBe(false);
    veil.scene.remove(thing);
    const empty = new THREE.Mesh(new THREE.InstancedBufferGeometry());
    empty.geometry.instanceCount = 0;
    veil.scene.add(empty);
    veil.follow(stage);
    expect(veil.cover.visible).toBe(false);
    empty.geometry.instanceCount = 1;
    veil.follow(stage);
    expect(veil.cover.visible).toBe(true);
    veil.dispose(stage);
});
