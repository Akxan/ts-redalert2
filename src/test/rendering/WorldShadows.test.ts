import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BatchedMesh, BatchMode } from '../../engine/gfx/batch/BatchedMesh';
import { WorldScene } from '../../engine/renderable/WorldScene';
import { SHADOW_SURFACE_LAYER } from '../../engine/renderable/entity/map/MapSurface';
import { ShadowQuality } from '../../engine/renderable/entity/unit/ShadowQuality';
import { getVisualQuality } from '../../performance/quality/QualityManager';
import { EffectsQuality, type QualityTier } from '../../performance/quality/VisualQuality';
import { BoxedVar } from '../../util/BoxedVar';

const { Off, Low, High } = ShadowQuality;
// The level belongs to the whole process, and so to the tests in other files too.
afterEach(() => getVisualQuality().setDeviceTier(EffectsQuality.High));
function setup(tier: QualityTier, option = High) {
    getVisualQuality().setDeviceTier(tier);
    const shadowQuality = new BoxedVar(option);
    const world = WorldScene.factory({ x: 0, y: 0, width: 800, height: 600 }, new BoxedVar(false), shadowQuality);
    world.create3DObject();
    world.setShadowReceiverHeights(0, 1000);
    const light = world.scene.children.find((object) => (object as THREE.DirectionalLight).isDirectionalLight) as THREE.DirectionalLight;
    const tank = new BatchedMesh(new THREE.BoxGeometry(200, 200, 200), new THREE.MeshPhongMaterial(), BatchMode.Instancing);
    tank.castShadow = true;
    world.scene.add(tank);
    let pan = { x: 0, y: 0 };
    world.cameraPan.getPan = () => pan;
    const { shadow } = light;
    return {
        world, light, tank, shadowQuality,
        scroll(x: number) { pan = { x, y: 0 }; },
        /** Returns whether the shadow map is drawn in this frame. */
        frame(time: number) {
            world.update(time);
            const isDrawn = light.castShadow && shadow.needsUpdate;
            if (isDrawn) {
                shadow.map ??= new THREE.WebGLRenderTarget(4, 4);
                shadow.needsUpdate = false;
                world.scene.traverse((object) => {
                    for (const attribute of Object.values((object as THREE.Mesh).geometry?.attributes ?? {})) {
                        ((attribute as THREE.InterleavedBufferAttribute).data ?? attribute as THREE.BufferAttribute).onUploadCallback();
                    }
                });
            }
            return isDrawn;
        },
        /** Where a point of the ground is in the shadow map, or null outside of it. */
        isCovered(x: number, y: number) {
            const { camera } = world, from = new THREE.Vector3(x, y, -1).unproject(camera), to = new THREE.Vector3(x, y, 1).unproject(camera);
            const place = from.lerp(to, from.y / (from.y - to.y)).applyMatrix4(shadow.matrix);
            return place.x >= 0 && place.x <= 1 && place.y >= 0 && place.y <= 1;
        },
    };
}

test('draws shadows of moving units in every frame at the high levels, and none while nothing moves', () => {
    const { frame, tank } = setup(EffectsQuality.High);
    assert.equal(frame(0), true);
    assert.equal(frame(16), false);
    tank.position.x = 50;
    assert.equal(frame(32), true);
    tank.position.x = 60;
    assert.equal(frame(48), true);
    assert.equal(frame(64), false);
});

test('waits between two shadow maps at the lower levels, but never loses the last movement', () => {
    const { frame, tank } = setup(EffectsQuality.Low);
    assert.equal(frame(1000), true);
    const drawn = [1016, 1033, 1050, 1066, 1083, 1100, 1116].map((time, i) => {
        if (i < 5) tank.position.x += 10;
        return frame(time);
    });
    assert.deepEqual(drawn, [false, false, true, false, false, true, false]);
    // Stopped right after a shadow map: the last step follows when the next one is due.
    tank.position.x += 10;
    assert.deepEqual([frame(1120), frame(1130), frame(1146), frame(1300)], [false, false, true, false]);
});

test('keeps the shadow map while the camera scrolls inside its margin, and covers the picture beyond', () => {
    const { frame, isCovered, scroll, world } = setup(EffectsQuality.Low);
    frame(1000);
    scroll(60);
    assert.equal(frame(1010), false);
    scroll(500);
    assert.equal(frame(1020), true);
    for (const x of [-1, 1]) {
        for (const y of [-1, 1]) {
            assert.ok(isCovered(x, y));
        }
    }
    scroll(-3000);
    world.updateViewport({ x: 0, y: 0, width: 1000, height: 500 });
    assert.equal(frame(1021), true);
    assert.ok(isCovered(-1, 1) && isCovered(1, -1));
});

test('makes shadow maps no larger than the level allows and follows both settings', () => {
    const { frame, light, shadowQuality, world } = setup(EffectsQuality.Medium);
    const { shadow } = light, state = () => [light.castShadow, shadow.mapSize.x, world.camera.layers.isEnabled(SHADOW_SURFACE_LAYER)];
    frame(0);
    assert.deepEqual(state(), [true, 2048, true]);
    let disposed = 0;
    shadow.map!.addEventListener('dispose', () => disposed++);
    getVisualQuality().setDeviceTier(EffectsQuality.Ultra);
    assert.equal(frame(16), true);
    assert.deepEqual([...state(), disposed], [true, 4096, true, 1]);
    getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
    assert.deepEqual([frame(32), light.castShadow, shadow.map, state()[2]], [false, false, null, false]);
    getVisualQuality().setDeviceTier(EffectsQuality.High);
    shadowQuality.value = Low;
    assert.equal(frame(48), true);
    assert.deepEqual(state(), [true, 1024, true]);
    shadowQuality.value = Off;
    assert.deepEqual([frame(64), shadow.map], [false, null]);
    shadowQuality.value = High;
    assert.equal(frame(80), true);
    world.dispose();
    getVisualQuality().setDeviceTier(EffectsQuality.Low);
    assert.deepEqual([shadow.mapSize.x, shadow.map], [4096, null]);
});

test('draws its shadows again after the graphics card has lost everything', () => {
    const { frame, light, world } = setup(EffectsQuality.Low);
    frame(1000);
    assert.equal(frame(1001), false);
    world.handleContextRestored();
    assert.equal(light.shadow.map, null);
    assert.equal(frame(1002), true);
});
