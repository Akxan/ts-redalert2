import * as THREE from "three";
import { setCue } from "@/engine/gfx/rehearsal/cues";
import { Film } from "../core/OpenWater";
import { PIXEL_IN_WORLD } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { getTerrainNoise, NOISE_SIZE } from "../terrain/terrainNoise";
import { SHORE_CELLS, type Coastline } from "./Coastline";
import { getThickness, type Slick } from "./Slicks";
import { FILM_FRAGMENT_SHADER, FILM_VERTEX_SHADER, MASK_SLOTS, PATCH_FRAGMENT_SHADER, PATCH_VERTEX_SHADER } from "./slickShader";
/** Below everything that floats and swims, above the water of the map with its waves and banks. */
const RENDER_ORDER = -0.7;
/** The cloud changes slowly, so it is worked out only so often. In between it follows the map. */
const REDRAW_SECONDS = 0.09;
const MAX_TILES = 768;
const TILE = 256;
const PIXELS_PER_UNIT = 30 / 256;
/** Pixels that a lake in the mountains is shown further up than its place on the map. */
const HIGHEST_LAKE = 210;
/** The window grows in such steps, so that its texture is rarely a new one. */
const WINDOW_STEP = 64;
/** Pixels that noise moves the edge of a cloud at most. */
const MARGIN = 15;
/** The noise repeats, so the clock may start again after this. */
const CLOCK = 2560;
/** Radians. */
const STREAK_LEAN = 0.4;
const DRY = -1;
const WET = 0;
const INKS: Record<Film, readonly [number, number, number]> = {
    [Film.Blood]: [1, 0, 0],
    [Film.Oil]: [0, 1, 0],
    [Film.Ink]: [0, 0, 1],
};
const viewport = new THREE.Vector4();
const origin = new THREE.Vector3();
const size = new THREE.Vector2();
/**
 * Draws the patches in two steps: first all of them are added up in a small picture, so that they
 * melt into clouds, then the tiles of the water show it in a few flat tones on the pixel grid of the map. That picture
 * always has the axes of the classic view, so nothing has to be drawn again while the camera turns.
 */
export class SlickLayer {
    readonly mesh: THREE.Mesh;
    private target?: THREE.WebGLRenderTarget;
    private patches: Instances;
    private tiles: Instances;
    private patchMaterial: THREE.RawShaderMaterial;
    private filmMaterial: THREE.RawShaderMaterial;
    private scene = new THREE.Scene();
    private camera = new THREE.Camera();
    private noise: THREE.DataTexture;
    private shore: THREE.DataTexture;
    /** Mask of every tile that was needed so far: `DRY`, `WET` or the number of its place in the texture. */
    private masks = new Map<number, number>();
    private lastMask = 0;
    private cells = new Uint8Array(SHORE_CELLS * SHORE_CELLS);
    private stamps: Uint32Array;
    private stamp = 0;
    private sinceDraw = Infinity;
    /** @param heading Where the current runs to, in radians */
    constructor(private ctx: VfxContext, private coast: Coastline, capacity: number, heading: number) {
        this.stamps = new Uint32Array(ctx.ground.width * ctx.ground.height);
        this.patches = new Instances(capacity, [-1, 1, -1, -1, 1, 1, 1, -1], { aPlace: false, aAxes: false, aInk: false });
        this.tiles = new Instances(MAX_TILES, [0, 1, 0, 0, 1, 1, 1, 0], { aTile: false, aTint: true });
        const noise = (this.noise = new THREE.DataTexture(getTerrainNoise(), NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat));
        noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
        noise.magFilter = noise.minFilter = THREE.LinearFilter;
        noise.needsUpdate = true;
        const side = MASK_SLOTS * SHORE_CELLS;
        this.shore = new THREE.DataTexture(new Uint8Array(side * side), side, side, THREE.RedFormat);
        this.shore.magFilter = this.shore.minFilter = THREE.LinearFilter;
        this.shore.needsUpdate = true;
        const window = { value: new THREE.Vector4(0, 0, 1, 1) };
        this.patchMaterial = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: PATCH_VERTEX_SHADER, fragmentShader: PATCH_FRAGMENT_SHADER, uniforms: { uWindow: window },
            side: THREE.DoubleSide, depthTest: false, depthWrite: false,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        });
        this.filmMaterial = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: FILM_VERTEX_SHADER, fragmentShader: FILM_FRAGMENT_SHADER,
            uniforms: {
                uWindow: window, uDensity: { value: null }, uNoise: { value: this.noise }, uShore: { value: this.shore },
                uOrigin: { value: new THREE.Vector4() }, uPixel: { value: 1 }, uTime: { value: 0 }, uCold: { value: ctx.ground.isSnowy ? 1 : 0 }, uSolid: viewFrame.uniforms.uSolid, uStreak: { value: new THREE.Vector2(1, 0) },
            },
            side: THREE.DoubleSide, depthWrite: false,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        });
        // Mostly across the screen like the waves of the map, and leaning towards the current.
        const lean = STREAK_LEAN * Math.sin(heading + Math.PI / 4);
        this.filmMaterial.uniforms.uStreak.value.set(Math.cos(lean), Math.sin(lean));
        const patches = new THREE.Mesh(this.patches.geometry, this.patchMaterial);
        patches.frustumCulled = false;
        this.scene.add(patches);
        this.mesh = new THREE.Mesh(this.tiles.geometry, this.filmMaterial);
        this.mesh.name = "vfx_slicks";
        this.mesh.renderOrder = RENDER_ORDER;
        this.mesh.frustumCulled = false;
        this.mesh.matrixAutoUpdate = false;
        this.mesh.visible = false;
        this.mesh.raycast = () => { };
        this.mesh.onBeforeRender = (renderer, _scene, camera) => this.updateUniforms(renderer, camera);
        setCue(this.mesh, (renderer) => this.rehearse(renderer));
        ctx.root.add(this.mesh);
    }
    update(slicks: readonly Slick[], realDt: number, time: number, renderer: THREE.WebGLRenderer): void {
        this.sinceDraw += realDt;
        if (this.sinceDraw < REDRAW_SECONDS) {
            return;
        }
        this.sinceDraw = 0;
        this.filmMaterial.uniforms.uTime.value = time % CLOCK;
        const isShown = this.collect(slicks);
        this.mesh.visible = isShown;
        if (isShown) {
            this.melt(renderer);
        }
    }
    /** Coasts are looked at again after a bridge has come or gone. */
    forgetTiles(): void {
        this.masks.clear();
        this.lastMask = 0;
    }
    dispose(): void {
        this.ctx.root.remove(this.mesh);
        this.target?.dispose();
        this.patches.geometry.dispose();
        this.tiles.geometry.dispose();
        this.patchMaterial.dispose();
        this.filmMaterial.dispose();
        this.noise.dispose();
        this.shore.dispose();
    }
    /** Picks the patches on the screen and the tiles below them. Returns false if there are none. */
    private collect(slicks: readonly Slick[]): boolean {
        const { patches, tiles, ctx: { view } } = this;
        patches.count = tiles.count = 0;
        this.stamp++;
        let left = Infinity;
        let top = Infinity;
        let right = -Infinity;
        let bottom = -Infinity;
        for (const slick of slicks) {
            const { x, y, z, reach, stretch, heading } = slick;
            const thickness = getThickness(slick);
            const long = reach * Math.sqrt(stretch);
            const across = reach / Math.sqrt(stretch);
            if (thickness <= 0 || !view.contains(x, y, z, long * 2 * PIXELS_PER_UNIT)) {
                continue;
            }
            const dirX = Math.cos(heading);
            const dirZ = Math.sin(heading);
            const u = (x - z) * PIXELS_PER_UNIT;
            const v = ((x + z) * PIXELS_PER_UNIT) / 2;
            const [red, green, blue] = INKS[slick.film];
            patches.add([
                u, v, thickness, 0,
                (dirX - dirZ) * long * PIXELS_PER_UNIT, ((dirX + dirZ) * long * PIXELS_PER_UNIT) / 2,
                (-dirZ - dirX) * across * PIXELS_PER_UNIT, ((dirX - dirZ) * across * PIXELS_PER_UNIT) / 2,
                red, green, blue, 0,
            ]);
            const width = long * Math.SQRT2 * PIXELS_PER_UNIT;
            left = Math.min(left, u - width);
            right = Math.max(right, u + width);
            top = Math.min(top, v - width / 2);
            bottom = Math.max(bottom, v + width / 2);
            this.addTiles(x, z, long + MARGIN / PIXELS_PER_UNIT);
        }
        if (!patches.count || !tiles.count) {
            return false;
        }
        const { centerX, halfWidth, centerY, halfHeight } = view.classicBox;
        left = Math.floor(Math.max(left, centerX - halfWidth - 2 * WINDOW_STEP) - MARGIN);
        top = Math.floor(Math.max(top, centerY - halfHeight - 2 * WINDOW_STEP) - MARGIN);
        const width = Math.min(right, centerX + halfWidth + 2 * WINDOW_STEP) + MARGIN - left;
        const height = Math.min(bottom, centerY + halfHeight + HIGHEST_LAKE + 2 * WINDOW_STEP) + MARGIN - top;
        this.patchMaterial.uniforms.uWindow.value.set(left, top,
            Math.ceil(width / WINDOW_STEP) * WINDOW_STEP, Math.ceil(height / WINDOW_STEP) * WINDOW_STEP);
        patches.upload();
        tiles.upload();
        return true;
    }
    private addTiles(x: number, z: number, reach: number): void {
        const { ground, light, view } = this.ctx;
        for (let ry = Math.floor((z - reach) / TILE); ry <= (z + reach) / TILE; ry++) {
            for (let rx = Math.floor((x - reach) / TILE); rx <= (x + reach) / TILE; rx++) {
                const middleX = (rx + 0.5) * TILE;
                const middleZ = (ry + 0.5) * TILE;
                const index = ground.indexAt(middleX, middleZ);
                if (index < 0 || this.stamps[index] === this.stamp) {
                    continue;
                }
                this.stamps[index] = this.stamp;
                const y = ground.mapY(middleX, middleZ);
                if (!view.contains(middleX, y, middleZ, 40)) {
                    continue;
                }
                const mask = this.maskOf(index);
                if (mask !== DRY) {
                    const tint = light.tintAt(middleX, middleZ);
                    this.tiles.add([rx, ry, y, mask, tint & 255, (tint >> 8) & 255, (tint >> 16) & 255, 0]);
                }
            }
        }
    }
    private maskOf(index: number): number {
        let mask = this.masks.get(index);
        if (mask === undefined) {
            const kind = this.coast.readTile(index, this.cells);
            mask = kind === "water" ? WET : kind === "dry" ? DRY : this.addMask();
            this.masks.set(index, mask);
        }
        return mask;
    }
    private addMask(): number {
        const slot = ++this.lastMask;
        if (slot >= MASK_SLOTS * MASK_SLOTS) {
            return DRY;
        }
        const data = this.shore.image.data as Uint8Array;
        const stride = MASK_SLOTS * SHORE_CELLS;
        const start = (slot % MASK_SLOTS) * SHORE_CELLS + Math.floor(slot / MASK_SLOTS) * SHORE_CELLS * stride;
        this.cells.forEach((cell, i) => {
            data[start + (i % SHORE_CELLS) + Math.floor(i / SHORE_CELLS) * stride] = cell * 255;
        });
        this.shore.needsUpdate = true;
        return slot;
    }
    /** With one patch that has no size. */
    private rehearse(renderer: THREE.WebGLRenderer): void {
        const { geometry } = this.patches, { instanceCount } = geometry;
        geometry.instanceCount = 1;
        this.melt(renderer);
        geometry.instanceCount = instanceCount;
    }
    private melt(renderer: THREE.WebGLRenderer): void {
        const { z: width, w: height } = this.patchMaterial.uniforms.uWindow.value as THREE.Vector4;
        if (this.target?.width !== width || this.target.height !== height) {
            this.target?.dispose();
            this.target = new THREE.WebGLRenderTarget(width, height, {
                magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, depthBuffer: false,
            });
            this.filmMaterial.uniforms.uDensity.value = this.target.texture;
        }
        const before = renderer.getRenderTarget();
        const alpha = renderer.getClearAlpha();
        const color = renderer.getClearColor(new THREE.Color());
        renderer.setRenderTarget(this.target);
        renderer.setClearColor(0, 0);
        renderer.clear(true, false, false);
        renderer.render(this.scene, this.camera);
        renderer.setClearColor(color, alpha);
        renderer.setRenderTarget(before);
    }
    private updateUniforms(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
        const { uOrigin, uPixel } = this.filmMaterial.uniforms;
        renderer.getCurrentViewport(viewport);
        uPixel.value = (viewport.z * camera.projectionMatrix.elements[0] * PIXEL_IN_WORLD) / 2;
        origin.setFromMatrixPosition(this.mesh.matrixWorld).project(camera);
        size.set((origin.x * 0.5 + 0.5) * viewport.z + viewport.x, (origin.y * 0.5 + 0.5) * viewport.w + viewport.y);
        uOrigin.value.set(size.x, size.y, Math.round(size.x), Math.round(size.y));
        this.filmMaterial.uniformsNeedUpdate = true;
    }
}
/** A quad that is drawn many times, with four numbers each per attribute. */
class Instances {
    readonly geometry = new THREE.InstancedBufferGeometry();
    count = 0;
    private attributes: THREE.InstancedBufferAttribute[] = [];
    constructor(private capacity: number, corners: number[], names: Record<string, boolean>) {
        this.geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array(corners), 2));
        this.geometry.setIndex([0, 1, 2, 2, 1, 3]);
        for (const [name, isColor] of Object.entries(names)) {
            const data = isColor ? new Uint8Array(capacity * 4) : new Float32Array(capacity * 4);
            const attribute = new THREE.InstancedBufferAttribute(data, 4, isColor);
            attribute.setUsage(THREE.DynamicDrawUsage);
            this.geometry.setAttribute(name, attribute);
            this.attributes.push(attribute);
        }
    }
    /** @param values All attributes one after another */
    add(values: number[]): void {
        if (this.count < this.capacity) {
            const at = this.count++ * 4;
            this.attributes.forEach(({ array }, n) => {
                for (let i = 0; i < 4; i++) {
                    array[at + i] = values[n * 4 + i];
                }
            });
        }
    }
    upload(): void {
        this.geometry.instanceCount = this.count;
        for (const attribute of this.attributes) {
            attribute.clearUpdateRanges();
            attribute.addUpdateRange(0, this.count * 4);
            attribute.needsUpdate = true;
        }
    }
}
