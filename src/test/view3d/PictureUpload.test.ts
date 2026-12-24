import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { ViewRig } from '@/engine/view3d/camera/ViewRig';
import { ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { ViewPipeline } from '@/engine/view3d/pipeline/ViewPipeline';
import { EffectsQuality, getCarefulProfile, getQualityProfile } from '@/performance/quality/VisualQuality';

/** A graphics card that writes down when it gets a picture and when something is drawn. */
function setup(pictures: THREE.Texture[]) {
    const seen: string[] = [], scene = new THREE.Scene(), rig = new ViewRig();
    const camera = new THREE.OrthographicCamera(-100, 100, 80, -80, 0, 5000);
    camera.position.set(0, 2000, 0);
    const renderer = {
        initTexture: (picture: THREE.Texture) => seen.push(picture.name), getContext: () => ({ flush: () => seen.push('flush'), invalidateFramebuffer() { } }),
        render: () => seen.at(-1) !== 'draw' && seen.push('draw'), setRenderTarget() { }, clear() { }, clearDepth() { }, setViewport() { }, getPixelRatio: () => 2,
    };
    const pipeline = new ViewPipeline({ scene, camera, rig }, pictures);
    const frame = (): string[] => {
        seen.length = 0;
        pipeline.follow();
        pipeline.render(renderer as unknown as THREE.WebGLRenderer, { x: 0, y: 0, width: 400, height: 320 }, 2);
        return [...seen];
    };
    return { pipeline, frame };
}
const createPictures = (...names: string[]) => names.map((name) => Object.assign(new THREE.Texture(), { name }));

describe('pictures of the models on their way to the graphics card', () => {
    test('behind the loading screen all at once, but each as a piece of its own, later one per frame', () => {
        const pictures = createPictures('a', 'b', 'c'), { pipeline, frame } = setup(pictures);
        pipeline.setQuality(getQualityProfile(EffectsQuality.High), 1024);
        expect(pipeline.isReady).toBe(false);
        expect(frame()).toEqual(['a', 'flush', 'b', 'flush', 'c', 'flush', 'draw']);
        expect(pipeline.isReady).toBe(true);
        pictures.push(...createPictures('d', 'e'));
        expect(frame()).toEqual(['d', 'flush', 'draw']);
        expect(frame()).toEqual(['e', 'flush', 'draw']);
        expect(frame()).toEqual(['draw']);
    });

    test('a card that has given up gets one per frame, and nothing is drawn before it has them all', () => {
        const pictures = createPictures('a'), { pipeline, frame } = setup(pictures);
        pipeline.setQuality(getQualityProfile(EffectsQuality.High), 1024);
        frame();
        pictures.push(...createPictures('a', 'b', 'c'));
        pipeline.setQuality(getCarefulProfile(EffectsQuality.Medium), 1024);
        pipeline.handleContextRestored();
        expect(pipeline.isReady).toBe(false);
        expect([frame(), frame()]).toEqual([['a', 'flush'], ['b', 'flush']]);
        expect(pipeline.isReady).toBe(false);
        expect(frame()).toEqual(['c', 'flush', 'draw']);
        expect(pipeline.isReady).toBe(true);
    });
});

test('the library hands a picture over again after a loss, and when the last match has given it back', () => {
    const library = new ModelLibrary(), [ships, tanks] = createPictures('ships', 'tanks');
    const models = (library as unknown as { models: Map<string, unknown> }).models;
    for (const [name, picture] of [['DEST', ships], ['MTNK', tanks], ['HTNK', tanks]] as const) {
        models.set(name, { source: { picture } });
    }
    library.renew();
    library.renew();
    expect(library.fresh).toEqual([ships, tanks]);
    const { fresh } = library;
    fresh.length = 0;
    let disposed = 0;
    tanks.addEventListener('dispose', () => disposed++);
    library.release(tanks);
    library.release(tanks);
    expect(library.fresh).toBe(fresh);
    expect(fresh).toEqual([tanks]);
    expect(disposed).toBe(2);
});
