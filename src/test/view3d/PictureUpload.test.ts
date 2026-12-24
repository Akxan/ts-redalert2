import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { ViewRig } from '@/engine/view3d/camera/ViewRig';
import { createSolidMesh, SolidMaterial } from '@/engine/view3d/material/SolidMaterial';
import { ViewPipeline } from '@/engine/view3d/pipeline/ViewPipeline';
import { EffectsQuality, getCarefulProfile, getQualityProfile } from '@/performance/quality/VisualQuality';

/** A graphics card that writes down when it gets a picture and when something is drawn. */
function setup(pictures: THREE.Texture[]) {
    const seen: string[] = [], scene = new THREE.Scene(), rig = new ViewRig();
    const camera = new THREE.OrthographicCamera(-100, 100, 80, -80, 0, 5000);
    camera.position.set(0, 2000, 0);
    const asked = new Set<THREE.Material>();
    const renderer = {
        initTexture: (picture: THREE.Texture) => seen.push(picture.name), getContext: () => ({ flush: () => seen.push('flush'), invalidateFramebuffer() { } }),
        compile: (things: THREE.Object3D) => things.traverse((thing) => {
            [(thing as THREE.Mesh).material ?? []].flat().forEach((material) => asked.add(material));
        }),
        render: () => seen.at(-1) !== 'draw' && seen.push('draw'), setRenderTarget() { }, clear() { }, clearDepth() { }, setViewport() { }, getPixelRatio: () => 2,
    };
    const source = { fresh: pictures, isRefreshing: false }, pipeline = new ViewPipeline({ scene, camera, rig }, source);
    const frame = (): string[] => {
        seen.length = 0;
        asked.clear();
        pipeline.follow();
        pipeline.render(renderer as unknown as THREE.WebGLRenderer, { x: 0, y: 0, width: 400, height: 320 }, 2);
        return [...seen];
    };
    return { pipeline, frame, asked, source };
}
/** @param size Edge of each in texels: of 2048 every one is more than a frame has room for */
const createPictures = (names: string, size = 2048) => [...names].map((name) => Object.assign(new THREE.Texture(), { name, image: { width: size, height: size } }));

describe('pictures of the models on their way to the graphics card', () => {
    test('behind the loading screen all at once, but each as a piece of its own, later a few per frame', () => {
        const pictures = createPictures('abc'), { pipeline, frame } = setup(pictures);
        pipeline.setQuality(getQualityProfile(EffectsQuality.High), 1024);
        expect(pipeline.isReady).toBe(false);
        expect(frame()).toEqual(['a', 'flush', 'b', 'flush', 'c', 'flush', 'draw']);
        expect(pipeline.isReady).toBe(true);
        pictures.push(...createPictures('de'));
        expect(frame()).toEqual(['d', 'flush', 'draw']);
        expect(frame()).toEqual(['e', 'flush', 'draw']);
        expect(frame()).toEqual(['draw']);
        // Those of small models come together.
        pictures.push(...createPictures('fghi', 1024));
        expect(frame()).toEqual(['f', 'flush', 'g', 'flush', 'draw']);
        expect(frame()).toEqual(['h', 'flush', 'i', 'flush', 'draw']);
    });

    test('a card that has given up gets one per frame, and nothing is drawn before it has them all', () => {
        const pictures = createPictures('a'), { pipeline, frame, source } = setup(pictures);
        pipeline.setQuality(getQualityProfile(EffectsQuality.High), 1024);
        frame();
        pictures.push(...createPictures('abc'));
        pipeline.setQuality(getCarefulProfile(EffectsQuality.Medium), 1024);
        pipeline.handleContextRestored();
        expect(pipeline.isReady).toBe(false);
        expect([frame(), frame()]).toEqual([['a', 'flush'], ['b', 'flush']]);
        expect(pipeline.isReady).toBe(false);
        expect(frame()).toEqual(['c', 'flush', 'draw']);
        expect(pipeline.isReady).toBe(true);
        // Some have to be read again and are still on their way.
        source.isRefreshing = true;
        pipeline.handleContextRestored();
        expect(frame()).toEqual([]);
        pictures.push(...createPictures('a'));
        expect(frame()).toEqual(['a', 'flush']);
        source.isRefreshing = false;
        expect(frame()).toEqual(['draw']);
    });
});

describe('shaders', () => {
    const createThing = () => new SolidMaterial({ vertex: '', fragment: '', uniforms: {} });

    test('are asked for all at once before the first picture, for shadows only where there are any', () => {
        const { pipeline, frame, asked } = setup([]), land = createThing(), figure = createThing(), geometry = new THREE.BufferGeometry();
        pipeline.land.add(createSolidMesh(geometry, land), createSolidMesh(geometry, land, false));
        pipeline.solids.add(createSolidMesh(geometry, figure, false));
        pipeline.setQuality(getQualityProfile(EffectsQuality.High), 1024);
        frame();
        expect([land.surface, land.shadow, figure.surface].every((material) => asked.has(material))).toBe(true);
        expect(asked.has(figure.shadow)).toBe(false);
        const count = asked.size;
        frame();
        expect(asked.size).toBe(0);
        // Another level of quality has other shaders, and a card that comes back has none.
        pipeline.setQuality(getQualityProfile(EffectsQuality.High), 0);
        frame();
        expect(asked.size).toBe(count - 1);
        pipeline.handleContextRestored();
        frame();
        expect(asked.size).toBe(count - 1);
    });

    test('are left to their first use on a card that has given up', () => {
        const { pipeline, frame, asked } = setup([]);
        pipeline.setQuality(getCarefulProfile(EffectsQuality.Medium), 1024);
        frame();
        expect(asked.size).toBe(0);
    });
});
