import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';
import { WorldScene } from '@/engine/renderable/WorldScene';
import { TheaterType } from '@/engine/TheaterType';
import { PIXEL_IN_WORLD } from '@/engine/vfx/core/SpriteBatch';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { GroundCanvas } from '@/engine/vfx/terrain/GroundCanvas';
import { TerrainGrid } from '@/engine/vfx/terrain/TerrainGrid';
import { TerrainModule } from '@/engine/vfx/terrain/TerrainModule';
import { TerrainPicture } from '@/engine/vfx/terrain/TerrainPicture';
import { GameEventBus } from '@/game/GameEventBus';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { createLighting, createMap, createPools } from './fixture';

const SIZE = 24;
const VIEW = { x: 0, y: 0, width: 600, height: 400 };
/** Seconds that a picture may be shown. */
const AGE = 0.03;
afterEach(() => getVisualQuality().setDeviceTier(EffectsQuality.High));

/** Writes down what is painted, for a screen with some pixels per pixel of the game. */
class FakeRenderer {
    paintings: { eye: THREE.OrthographicCamera; width: number; height: number; depth: boolean }[] = [];
    target: THREE.WebGLRenderTarget | null = null;
    alpha = 1;
    failure?: Error;
    constructor(private sharpness = 1, private corner = { x: 0, y: 0 }) { }
    getCurrentViewport(viewport: THREE.Vector4): THREE.Vector4 {
        return viewport.set(this.corner.x, this.corner.y, VIEW.width * this.sharpness, VIEW.height * this.sharpness);
    }
    getRenderTarget = () => this.target;
    setRenderTarget = (target: THREE.WebGLRenderTarget | null) => (this.target = target);
    getClearAlpha = () => this.alpha;
    setClearAlpha = (alpha: number) => (this.alpha = alpha);
    clear(): void {
        expect(this.alpha).toBe(0);
    }
    render(ground: THREE.Object3D, eye: THREE.OrthographicCamera): void {
        if (this.failure) {
            throw this.failure;
        }
        expect(ground.visible).toBe(true);
        const { material } = ground.children[0].children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
        this.paintings.push({ eye: eye.clone(), width: this.target!.viewport.z, height: this.target!.viewport.w, depth: material.depthWrite });
    }
}
function createCanvas(sharpness?: number, corner?: { x: number; y: number }) {
    const { ground, light, view, random } = createPools(SIZE);
    const picture = new TerrainPicture(new TerrainGrid(ground, random, 4), ground, light, view, { steps: 0, painted: 3 });
    const parent = new THREE.Object3D();
    parent.add(picture.root);
    const canvas = new GroundCanvas(parent, picture);
    const fake = new FakeRenderer(sharpness, corner);
    const renderer = fake as unknown as THREE.WebGLRenderer;
    const camera = WorldScene.createCamera(VIEW);
    /** Looks at a place of the map. */
    const look = (x: number, z: number, zoom = 1) => {
        camera.updateMatrix();
        camera.position.set(0, 0, 0);
        camera.translateZ(30000);
        camera.position.x += x;
        camera.position.z += z;
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld(true);
    };
    look(3000, 3000);
    const { uniforms } = (canvas.cover.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>).material;
    return { canvas, picture, parent, fake, renderer, camera, look, uniforms };
}

describe('the canvas of the ground', () => {
    test('shows every pixel of the map where it was painted, whatever the zoom and the sharpness of the screen', () => {
        for (const [sharpness, zoom] of [[1, 1], [2, 1], [2, 1.5], [1, 2], [1.25, 1.3], [1, 0.5], [3, 0.25]]) {
            const { canvas, fake, renderer, camera, look, uniforms: { uGrid, uCorner } } = createCanvas(sharpness, { x: 5, y: 64 });
            look(3000.7, 2900.3, zoom);
            canvas.prepare(renderer, camera, AGE);
            const [{ eye, width, height }] = fake.paintings;
            const pixel = sharpness * zoom;
            expect(uGrid.value.z).toBeCloseTo(Math.max(1, pixel), 6);
            expect(width).toBeLessThan((VIEW.width * sharpness) / uGrid.value.z + 70);
            for (const [x, z] of [[3000, 2900], [3300, 2800], [2700, 3300]]) {
                const drawn = new THREE.Vector3(x, 0, z).project(eye);
                const texel = [Math.floor((drawn.x * 0.5 + 0.5) * width), Math.floor((drawn.y * 0.5 + 0.5) * height)];
                // The middle of the pixel that was painted there, on the screen.
                const middle = new THREE.Vector3(((texel[0] + 0.5) / width) * 2 - 1, ((texel[1] + 0.5) / height) * 2 - 1, drawn.z).unproject(eye).project(camera);
                const seen = [5 + (middle.x * 0.5 + 0.5) * VIEW.width * sharpness, 64 + (middle.y * 0.5 + 0.5) * VIEW.height * sharpness];
                const found = [(seen[0] - uGrid.value.x) / uGrid.value.z - uCorner.value.x, (seen[1] - uGrid.value.y) / uGrid.value.z - uCorner.value.y];
                // The origin of the map is on whole pixels of the screen, that is less than half a pixel off.
                expect(Math.abs(found[0] - 0.5 - texel[0])).toBeLessThanOrEqual(0.5 / uGrid.value.z + 1e-6);
                expect(Math.abs(found[1] - 0.5 - texel[1])).toBeLessThanOrEqual(0.5 / uGrid.value.z + 1e-6);
            }
        }
    });

    test('covers the whole view with one point per pixel of the map', () => {
        const { canvas, fake, renderer, camera } = createCanvas(2);
        canvas.prepare(renderer, camera, AGE);
        const [{ eye, width, height }] = fake.paintings;
        expect((eye.right - eye.left) / width).toBeCloseTo(PIXEL_IN_WORLD, 6);
        expect((eye.top - eye.bottom) / height).toBeCloseTo(PIXEL_IN_WORLD, 6);
        expect([eye.left <= camera.left, eye.right >= camera.right, eye.bottom <= camera.bottom, eye.top >= camera.top]).toEqual([true, true, true, true]);
    });

    test('is painted again when it is too old, when the light changes and when the view leaves it', () => {
        const { canvas, fake, renderer, camera, look } = createCanvas();
        const count = () => {
            canvas.prepare(renderer, camera, AGE);
            return fake.paintings.length;
        };
        expect(count()).toBe(1);
        canvas.advance(0.016);
        expect(count()).toBe(1);
        canvas.advance(0.016);
        expect(count()).toBe(2);
        canvas.expire();
        expect(count()).toBe(3);
        look(3040, 3000);
        expect(count()).toBe(3);
        look(3400, 3000);
        expect(count()).toBe(4);
        // Closer to the ground everything in view is there already, from further away it is not.
        look(3400, 3000, 2);
        expect(count()).toBe(4);
        look(3400, 3000, 1);
        expect(count()).toBe(4);
        look(3400, 3000, 0.9);
        expect(count()).toBe(5);
    });

    test('takes the place of the ground on the battlefield, where hills hide themselves what lies behind them', () => {
        const { canvas, picture, parent, fake, renderer, camera } = createCanvas();
        const { material } = picture.root.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
        canvas.prepare(renderer, camera, AGE);
        expect([parent.visible, canvas.cover.visible]).toEqual([false, true]);
        expect(fake.paintings[0].depth).toBe(true);
        expect([material.blending, material.uniforms.uAlone.value]).toEqual([THREE.NoBlending, 1]);
        canvas.prepare(renderer, undefined, AGE);
        expect([parent.visible, canvas.cover.visible]).toEqual([true, false]);
        expect([material.depthWrite, material.blending, material.uniforms.uAlone.value]).toEqual([false, THREE.CustomBlending, 0]);
        expect(fake.paintings).toHaveLength(1);
    });

    test('leaves the renderer as it was, also after an error', () => {
        const { canvas, fake, renderer, camera } = createCanvas();
        canvas.prepare(renderer, camera, AGE);
        expect([fake.target, fake.alpha]).toEqual([null, 1]);
        fake.failure = new Error('test');
        canvas.expire();
        expect(() => canvas.prepare(renderer, camera, AGE)).toThrow('test');
        expect([fake.target, fake.alpha]).toEqual([null, 1]);
    });
});

describe('the ground of a match', () => {
    const createMatch = () => {
        const world = createMap(SIZE);
        const camera = WorldScene.createCamera(VIEW);
        camera.updateMatrixWorld(true);
        const worldScene = { scene: new THREE.Scene(), camera, viewport: VIEW };
        const system = new VfxSystem({
            map: world.map, theater: TheaterType.Temperate, lighting: createLighting().source, scene: worldScene, speed: { value: 2 },
            settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
        });
        system.add(new TerrainModule());
        system.connect({
            game: {
                events: new GameEventBus(), map: world.map,
                getWorld: () => ({ getAllObjects: () => [], onObjectSpawned: new EventDispatcher().asEvent(), onObjectRemoved: new EventDispatcher().asEvent() }),
            },
            theater: { tileSets: { getTile: () => undefined }, isoPalette: { getColor: () => ({ r: 0, g: 0, b: 0 }) } },
            worldScene,
        } as unknown as MatchView);
        const fake = new FakeRenderer();
        let time = 1000;
        const draw = (eye: THREE.Camera = camera) => {
            system.update((time += 50));
            worldScene.scene.onBeforeRender(fake as unknown as THREE.WebGLRenderer, worldScene.scene, eye, ...([] as unknown as [never, never, never]));
            return fake.paintings.length;
        };
        const isLookedUp = () => system.ctx.root.getObjectByName('vfx_terrain_cover')!.visible;
        return { system, scene: worldScene.scene, fake, draw, isLookedUp };
    };

    test('comes from the canvas, but not for another camera and not at the lowest quality', () => {
        const { draw, isLookedUp } = createMatch();
        expect([draw(), isLookedUp()]).toEqual([1, true]);
        expect([draw(new THREE.OrthographicCamera()), isLookedUp()]).toEqual([1, false]);
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        expect([draw(), isLookedUp()]).toEqual([1, false]);
        getVisualQuality().setDeviceTier(EffectsQuality.Low);
        expect([draw(), isLookedUp()]).toEqual([2, true]);
    });

    test('an error while it is painted does not end the match', () => {
        const errors = spyOn(console, 'error').mockImplementation(() => { });
        const { system, scene, fake, draw } = createMatch();
        const { onBeforeRender } = new THREE.Scene();
        expect(scene.onBeforeRender).not.toBe(onBeforeRender);
        fake.failure = new Error('test');
        draw();
        expect(errors).toHaveBeenCalledTimes(1);
        expect(scene.onBeforeRender).toBe(onBeforeRender);
        expect(system.ctx.root.getObjectByName('vfx_terrain')).toBeUndefined();
        draw();
        expect(errors).toHaveBeenCalledTimes(1);
        errors.mockRestore();
    });
});
