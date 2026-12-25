import * as THREE from "three";
import { LEAVING_IN_VEIL, type Veil } from "@/engine/view3d/pipeline/Veil";
import { PIXEL_IN_WORLD, PIXEL_RISE } from "../../core/SpriteBatch";
import { viewFrame } from "../../core/ViewFrame";
import { HEIGHT_RANGE } from "../TileMap";
/**
 * Everything is placed in map pixels: screen pixels at zoom 1, x to the right, y down,
 * counted from the world origin. They stick to the map when the camera moves, and turn with it.
 */
export const MAP_PIXELS = `
uniform vec2 uViewport;
uniform vec4 uOrigin;
uniform float uPixel;
uniform float uSolid;
/** The place a picture is drawn at: on the grid of the map's pixels, in the 3D view exactly where the thing is. */
vec2 toGrid(vec2 at) {
    return uSolid > 0.5 ? at : floor(at);
}
/** Pixels that a point of a small picture covers. The 3D view has room for finer ones, they grow less than the picture. */
float pointSize() {
    return uSolid > 0.5 ? max(1.0, 0.85 * sqrt(uPixel)) / uPixel : 1.0;
}
vec2 toMapPixels(vec2 clip) {
    vec2 window = (clip * 0.5 + 0.5) * uViewport;
    return vec2(window.x - uOrigin.z, uOrigin.w - window.y) / uPixel;
}
vec2 toClip(vec2 at) {
    return (uOrigin.zw + vec2(at.x, -at.y) * uPixel) / uViewport * 2.0 - 1.0;
}`;
/**
 * `toPlane(at)`: a place of the view as it is seen from straight above in the direction of the classic view, in pixels.
 * Patterns made of it lie on the ground and turn with it. For fragment shaders.
 */
export const MAP_PLANE = `
uniform vec4 uToTiles;
uniform float uSolid;
/** The classic view paints broad patterns in blocks of some pixels, the 3D view as fine as the screen. */
vec2 toBlock(vec2 at, float size) {
    return uSolid > 0.5 ? at : floor(at / size) * size;
}
vec2 toPlane(vec2 at) {
    vec2 tile = vec2(dot(at, uToTiles.xy), dot(at, uToTiles.zw));
    return vec2(tile.x - tile.y, tile.x + tile.y) * 30.0;
}
/** The same for something in the air above a tile. In the 3D view it is drawn as it hangs over the ground, whichever way one looks. */
vec2 toPlaneOf(vec2 at, vec2 tile) {
    return uSolid > 0.5 ? vec2(tile.x - tile.y, tile.x + tile.y) * 30.0 : toPlane(at);
}`;
/**
 * What is too fast for the eye is a stroke. In the 3D view it is a thin line in the direction in which it is seen to fly.
 * `toStroke` gives the corner of its quad from the head, `at` = pixels from its middle line and from its head. Half a point of
 * the screen around it is as far as a soft edge goes: of so thin a line, more of it would be more than the line.
 */
export const STROKE_SHAPE = `
vec2 toStroke(vec2 corner, vec2 back, float wide, out vec2 at) {
    float far = max(length(back), 0.001), margin = 0.5 / uPixel;
    vec2 way = back / far;
    at = vec2((corner.x - 0.5) * (wide + 2.0 * margin), corner.y * (far + 2.0 * margin) - margin);
    return way * at.y + vec2(-way.y, way.x) * at.x;
}`;
/** For the fragment shader, needs `uPixel`: how much of a point of the screen the stroke covers. */
export const STROKE = `
float strokeAt(vec2 at, float wide, float far) {
    vec2 left = vec2(wide * 0.5 - abs(at.x), min(at.y, far - at.y)) * uPixel + 0.5;
    return clamp(left.x, 0.0, 1.0) * clamp(left.y, 0.0, 1.0);
}`;
/** Conversion between map pixels on the plane of height 0, tiles and world units. Heights are given in pixels of the classic view. */
export const MAP_PLACES = `
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform sampler2D uTiles;
uniform vec2 uTileCount;
uniform vec4 uToPixels;
uniform vec4 uToTiles;
uniform float uRise;
vec2 toTile(vec2 at) {
    return vec2(dot(at, uToTiles.xy), dot(at, uToTiles.zw));
}
vec2 fromTile(vec2 tile) {
    return vec2(dot(tile, uToPixels.xy), dot(tile, uToPixels.zw));
}
/** The same place in pixels of the classic view, for tables that are stored along its axes. */
vec2 toClassic(vec2 at) {
    vec2 tile = toTile(at);
    return vec2(tile.x - tile.y, (tile.x + tile.y) * 0.5) * 30.0;
}
/** Where a place is seen that lies some pixels above the plane. */
vec2 lift(vec2 at, float height) {
    return at - vec2(0.0, height * uRise);
}
/** Depth of a place, moved \`nearer\` pixels towards the viewer. */
float toDepth(vec2 at, float height, float nearer) {
    vec2 tile = toTile(at);
    vec4 view = modelViewMatrix * vec4(tile.x * 256.0, height * ${PIXEL_RISE.toFixed(5)}, tile.y * 256.0, 1.0);
    view.z += nearer * ${(PIXEL_IN_WORLD * Math.sqrt(3)).toFixed(5)};
    return (projectionMatrix * view).z;
}`;
/**
 * After `MAP_PLACES`, for layers that cover the whole screen. `toGround(at)` is the place in tiles that is seen at a point
 * of the view, on the ground with its hills.
 */
export const MAP_GROUND = `
vec2 toGround(vec2 at) {
    vec2 tile = toTile(at);
    for (int i = 0; i < 3; i++) {
        tile = toTile(at + vec2(0.0, textureLod(uTiles, tile / uTileCount, 0.0).a * ${HEIGHT_RANGE.toFixed(1)} * uRise));
    }
    return tile;
}`;
/** Ordered dither pattern, 0 to 15/16. */
export const BAYER = `
float bayer2(vec2 p) {
    return fract(p.x * 0.5 + p.y * p.y * 0.75);
}
float bayer4(vec2 p) {
    p = mod(p, 4.0);
    return bayer2(floor(p * 0.5)) * 0.25 + bayer2(mod(p, 2.0));
}`;
/** sRGB, 0 to 1. */
export type Tone = readonly [red: number, green: number, blue: number];
/** List of colours for a constant array in a shader. */
export function toGlsl(tones: readonly Tone[]): string {
    return tones.map((tone) => `vec3(${tone.map((value) => value.toFixed(3)).join(", ")})`).join(", ");
}
/** Enough for a 4K screen that is zoomed out. */
export const MAX_INSTANCES = 48000;
const PRECISION = "precision highp float;\nprecision highp int;\n";
const viewport = new THREE.Vector4();
const origin = new THREE.Vector3();
export type Uniforms = Record<string, THREE.IUniform>;
export interface LayerOptions {
    vertexShader: string;
    fragmentShader: string;
    uniforms: Uniforms;
    defines?: Record<string, string | number>;
    renderOrder: number;
    /** What is left of the picture below. Colours are given ready to be added, `OneFactor` by default. */
    blendSrc?: THREE.BlendingSrcFactor;
    blendDst?: THREE.BlendingDstFactor;
    depthTest?: boolean;
    /** The 3D view draws it into this one instead. The shader gets `VEIL_INPUT` then, and `uDepth`. */
    veil?: Veil;
}
/**
 * One draw call of the weather, the number of instances says how much of it there is.
 * A layer is drawn once with nothing in it, so that its shader is ready before the
 * weather needs it.
 */
export class WeatherLayer {
    readonly mesh: THREE.Mesh;
    protected readonly geometry = new THREE.InstancedBufferGeometry();
    protected readonly uniforms: Uniforms;
    private readonly material: THREE.RawShaderMaterial;
    private readonly veil?: Veil;
    /** Where it belongs in the classic view. */
    private home?: THREE.Object3D;
    private ready = false;
    constructor(options: LayerOptions) {
        this.uniforms = {
            ...options.uniforms,
            ...viewFrame.uniforms,
            uViewport: { value: new THREE.Vector2(1, 1) },
            uOrigin: { value: new THREE.Vector4() },
            uPixel: { value: 1 },
            ...options.veil && { uVeil: options.veil.grid, uDepth: { value: null } },
        };
        this.veil = options.veil;
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3,
            vertexShader: PRECISION + options.vertexShader,
            fragmentShader: PRECISION + options.fragmentShader,
            defines: options.defines ?? {},
            uniforms: this.uniforms,
            side: THREE.DoubleSide,
            transparent: true,
            depthTest: options.depthTest ?? true,
            depthWrite: false,
            blending: THREE.CustomBlending,
            blendSrc: options.blendSrc ?? THREE.OneFactor,
            blendDst: options.blendDst ?? THREE.SrcAlphaFactor,
            // The canvas has an alpha channel, it must stay opaque.
            blendSrcAlpha: THREE.ZeroFactor,
            blendDstAlpha: THREE.OneFactor,
        });
        this.mesh = new THREE.Mesh(this.geometry, this.material);
        this.mesh.renderOrder = options.renderOrder;
        this.mesh.frustumCulled = false;
        this.mesh.matrixAutoUpdate = false;
        this.mesh.raycast = () => { };
        this.mesh.onBeforeRender = (renderer, _scene, camera) => this.prepare(renderer, camera);
        this.geometry.instanceCount = 0;
    }
    get count(): number {
        return this.geometry.instanceCount;
    }
    show(instances: number): void {
        this.geometry.instanceCount = Math.min(MAX_INSTANCES, instances);
        this.mesh.visible = instances > 0 || !this.ready;
        if (this.veil && viewFrame.isSolid !== (this.mesh.parent === this.veil.scene)) {
            this.moveTo(this.veil);
        }
    }
    dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
    }
    /** Into the veil or back out of it, as the view wants it. */
    private moveTo({ scene }: Veil): void {
        const { mesh, material } = this;
        if (viewFrame.isSolid) {
            this.home = mesh.parent ?? undefined;
            scene.add(mesh);
        }
        else {
            this.home?.add(mesh);
        }
        material.blendDstAlpha = viewFrame.isSolid ? LEAVING_IN_VEIL.blendDstAlpha : THREE.OneFactor;
    }
    private prepare(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
        const { uViewport, uOrigin, uPixel, uDepth } = this.uniforms;
        if (uDepth && this.veil) {
            uDepth.value = viewFrame.surfaces?.uDepth.value ?? null;
        }
        renderer.getCurrentViewport(viewport);
        uViewport.value.set(viewport.z, viewport.w);
        uPixel.value = (viewport.z * camera.projectionMatrix.elements[0] * PIXEL_IN_WORLD) / 2;
        origin.setFromMatrixPosition(this.mesh.matrixWorld).project(camera);
        const x = (origin.x * 0.5 + 0.5) * viewport.z;
        const y = (origin.y * 0.5 + 0.5) * viewport.w;
        // The grid of the classic view goes along in whole pixels. In the 3D view nothing keeps to it, not even the map.
        uOrigin.value.set(x, y, viewFrame.isSolid ? x : Math.round(x), viewFrame.isSolid ? y : Math.round(y));
        this.material.uniformsNeedUpdate = true;
        this.ready = true;
    }
}
/** Layers made of many small quads, `corner` runs from 0 to 1. */
export class QuadLayer extends WeatherLayer {
    constructor(options: LayerOptions) {
        super(options);
        this.geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
        this.geometry.setIndex([0, 2, 1, 1, 2, 3]);
    }
}
/** Layers that cover the whole view with a single triangle. The fragment shader gets `vMap`. */
export class ScreenLayer extends WeatherLayer {
    constructor(options: Omit<LayerOptions, "vertexShader" | "depthTest">) {
        super({
            ...options,
            depthTest: false,
            vertexShader: `
in vec2 corner;
out vec2 vMap;
${MAP_PIXELS}
void main() {
    gl_Position = vec4(corner, 0.0, 1.0);
    vMap = toMapPixels(corner);
}`,
        });
        this.geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2));
        // three.js takes the number of vertices from the index, there is no "position" here.
        this.geometry.setIndex([0, 1, 2]);
    }
}
