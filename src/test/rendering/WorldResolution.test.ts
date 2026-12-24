import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { OutputScaleWatcher } from '@/engine/gfx/OutputScale';
import { ShadowQuality } from '@/engine/renderable/entity/unit/ShadowQuality';
import { WorldScene } from '@/engine/renderable/WorldScene';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, getQualityProfile, type QualityTier } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';

const viewport = { x: 0, y: 0, width: 832, height: 638 };
const createWorld = (): WorldScene => WorldScene.factory(viewport, new BoxedVar(false), new BoxedVar(ShadowQuality.Off));

describe('resolution of the battlefield', () => {
    test('is the one of the screen, unless a weak device sees nearly as much in the small picture', () => {
        const { profile } = getVisualQuality(), before = profile.value;
        const areSmall = (tier: QualityTier): boolean[] => {
            profile.value = getQualityProfile(tier);
            const world = createWorld();
            return [1, 2, 0.5, 1.5].map((zoom) => {
                world.cameraZoom.setZoom(zoom);
                return world.keepsGamePixels;
            });
        };
        try {
            expect(areSmall(EffectsQuality.Medium)).toEqual([true, true, false, false]);
            expect(areSmall(EffectsQuality.High)).toEqual([false, false, false, false]);
        }
        finally {
            profile.value = before;
        }
    });

    test('keeps the pixels of a sharp screen off the borders between pixels of the map', () => {
        const query = { addEventListener() { }, removeEventListener() { } };
        const screen = { devicePixelRatio: 2, matchMedia: () => query } as unknown as Window;
        const watcher = new OutputScaleWatcher(screen, () => viewport, new BoxedVar(getQualityProfile(EffectsQuality.High)), () => { });
        watcher.init();
        const world = createWorld(), { camera, cameraZoom } = world;
        for (const zoom of [0.5, 0.6, 0.75, 1.25, 1.5]) {
            cameraZoom.setZoom(zoom);
            world.updateCamera({ x: 123, y: 45 }, zoom);
            const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
            const middle = camera.position.dot(right) * viewport.width / (camera.right - camera.left);
            let closest = 1;
            for (let pixel = 0; pixel < 80; pixel++) {
                const place = middle + (pixel + 0.5 - viewport.width) / (zoom * 2);
                closest = Math.min(closest, Math.abs(place - Math.round(place)));
            }
            expect(closest).toBeGreaterThan(0.01);
        }
        watcher.dispose();
    });
});
