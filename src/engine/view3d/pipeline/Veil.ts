import * as THREE from 'three';
import { isIdle, setLate } from '@/engine/gfx/rehearsal/cues';
import { PIXEL_IN_WORLD } from '@/engine/vfx/core/SpriteBatch';
import type { ViewWindow } from '@/engine/vfx/core/ViewWindow';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
/** World units, and pixels of the veil, between two things that are not to blur into each other. Fog and dust change little over a way like that. */
const EDGE = 40, EDGE_PIXELS = 5;
/** Frames without anything in it after which the picture is given back. */
const PATIENCE = 600;
/** Share of the view around what is in a box: the camera may have moved a little since. */
const BOX_ROOM = 0.03;
/**
 * In the alpha of a veil is what it leaves of the picture below. For shaders that return how much they cover, and for those that return
 * what they leave. Both have multiplied their colour already.
 */
export const COVERING_IN_VEIL = {
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const;
export const LEAVING_IN_VEIL = {
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor,
} as const;
/** The picture itself stays opaque. */
const LEAVING = { ...LEAVING_IN_VEIL, blendDstAlpha: THREE.OneFactor } as const;
/** For the shaders of what is drawn into a veil: `seenAt()` is the pixel of the whole picture that they look at. Needs `uDepth`. */
export const VEIL_INPUT = `
/** Pixels of the picture per pixel of the veil, and which of them it looks at. */
uniform vec2 uVeil;
ivec2 seenAt() {
    return min(ivec2(floor(gl_FragCoord.xy) * uVeil.x + uVeil.y), textureSize(uDepth, 0) - 1);
}`;
const COVER_VERTEX = `
precision highp float;
uniform vec4 uBox;
in vec2 corner;
void main() {
    gl_Position = vec4(mix(uBox.xy, uBox.zw, corner), 0.0, 1.0);
}`;
/**
 * Between the pixels of the veil the colours flow into each other, but not over the edge of a thing: only those count that looked at
 * something as far away as what is seen here.
 */
const COVER_FRAGMENT = `
precision highp float;
precision highp int;
uniform highp sampler2D uPicture;
uniform highp sampler2D uDepth;
uniform vec2 uVeil;
/** What a difference in depth counts, 1 = it is an edge. */
uniform float uEdge;
layout(location = 0) out vec4 fragColor;
float depthAt(ivec2 at, ivec2 last) {
    return texelFetch(uDepth, min(ivec2(vec2(at) * uVeil.x + uVeil.y), last), 0).r;
}
void main() {
    vec2 place = (gl_FragCoord.xy - uVeil.y) / uVeil.x, first = floor(place), share = place - first;
    ivec2 a = ivec2(first), end = textureSize(uPicture, 0) - 1, b = min(a + 1, end);
    a = max(a, 0);
    vec4 aa = texelFetch(uPicture, a, 0), ba = texelFetch(uPicture, ivec2(b.x, a.y), 0), ab = texelFetch(uPicture, ivec2(a.x, b.y), 0), bb = texelFetch(uPicture, b, 0);
    if (min(min(aa.a, ba.a), min(ab.a, bb.a)) > 0.997) {
        discard;
    }
    ivec2 last = textureSize(uDepth, 0) - 1;
    vec4 off = (vec4(depthAt(a, last), depthAt(ivec2(b.x, a.y), last), depthAt(ivec2(a.x, b.y), last), depthAt(b, last))
        - texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r) * uEdge;
    vec4 weights = vec4((1.0 - share.x) * (1.0 - share.y), share.x * (1.0 - share.y), (1.0 - share.x) * share.y, share.x * share.y) / (1.0 + off * off * off * off) + 1e-5;
    fragColor = (aa * weights.x + ba * weights.y + ab * weights.z + bb * weights.w) / (weights.x + weights.y + weights.z + weights.w);
}`;
const clearColor = new THREE.Color();
/** What a veil has to know of the pictures of the solid things: `uDepth`, and in `uEye.w` how far a depth of 1 is away. */
type Surfaces = Readonly<Record<string, THREE.IUniform>>;
/** Larger pixels where the smaller ones are too many. */
export function findGrain(tier: QualityTier): number {
    return tier >= EffectsQuality.Medium ? 2 : 3;
}
/**
 * Fog, dust and other soft things that fill much of the view cost the graphics card more per pixel than all the rest, and nobody can
 * tell whether each pixel of them has been worked out. They are drawn in larger pixels before everything else, and laid over the
 * finished picture at their place in the order of the effects.
 */
export class Veil {
    /** What is drawn in it. Materials with `COVERING_IN_VEIL` or `LEAVING_IN_VEIL`, and `VEIL_INPUT`. */
    readonly scene = new THREE.Scene();
    /** Lays it over the picture. Belongs among the effects. */
    readonly cover: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
    /** For the shaders of what is in it, see `VEIL_INPUT`. */
    readonly grid: THREE.IUniform<THREE.Vector2> = { value: new THREE.Vector2(2, 1.5) };
    /** The part of the view that it fills: left, bottom, right, top, from -1 to 1. */
    readonly box = new THREE.Vector4(-1, -1, 1, 1);
    /** Pixels of the picture per pixel of the veil. */
    grain = 2;
    private readonly camera = new THREE.OrthographicCamera();
    private target?: THREE.WebGLRenderTarget;
    private idle = 0;
    private view!: ViewWindow;
    constructor(renderOrder: number) {
        this.scene.matrixWorldAutoUpdate = false;
        this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('corner', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        const uniforms = { uPicture: { value: null }, uDepth: { value: null }, uVeil: this.grid, uEdge: { value: 1 }, uBox: { value: this.box } };
        const material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: COVER_VERTEX, fragmentShader: COVER_FRAGMENT, uniforms,
            depthTest: false, depthWrite: false, transparent: true, ...LEAVING,
        });
        const mesh = this.cover = new THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>(geometry, material);
        mesh.renderOrder = renderOrder;
        mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
        mesh.raycast = () => { };
        setLate(mesh, true);
    }
    /** There is something to be seen in it. Some layers without anything in them count as visible until they have been drawn once. */
    private get isInUse(): boolean {
        return this.scene.children.some((thing) => thing.visible && !isIdle(thing as THREE.Mesh));
    }
    /**
     * Before the picture is begun: draws what is in it, if there is anything.
     * @param view Camera of the picture, of `width` times `height` pixels
     */
    draw(renderer: THREE.WebGLRenderer, view: THREE.OrthographicCamera, width: number, height: number, { uDepth, uEye }: Surfaces): void {
        const { scene, camera, cover, grain, grid, box } = this;
        if (!this.isInUse) {
            cover.visible = false;
            if (this.target && ++this.idle > PATIENCE) {
                this.release();
            }
            return;
        }
        this.idle = 0;
        cover.visible = box.x < box.z && box.y < box.w;
        const target = this.fit(Math.ceil(width / grain), Math.ceil(height / grain)), seen = Math.floor(grain / 2) + 0.5;
        grid.value.set(grain, seen);
        // Its pixels look exactly through the middle of those that they stand for.
        const unit = (view.right - view.left) / width, off = (seen - grain / 2) * unit;
        camera.left = view.left + off;
        camera.bottom = view.bottom + off;
        camera.right = camera.left + target.width * grain * unit;
        camera.top = camera.bottom + target.height * grain * unit;
        camera.near = view.near;
        camera.far = view.far;
        camera.layers.mask = view.layers.mask;
        camera.matrixWorld.copy(view.matrixWorld);
        camera.matrixWorldInverse.copy(view.matrixWorldInverse);
        camera.updateProjectionMatrix();
        const alpha = renderer.getClearAlpha();
        renderer.getClearColor(clearColor);
        renderer.setClearColor(0, 1);
        renderer.setRenderTarget(target);
        renderer.clear(true, false, false);
        renderer.setClearColor(clearColor, alpha);
        renderer.render(scene, camera);
        const { uniforms } = cover.material;
        uniforms.uPicture.value = target.texture;
        uniforms.uDepth.value = uDepth.value;
        uniforms.uEdge.value = uEye.value.w / Math.max(EDGE, EDGE_PIXELS * grain * unit);
        cover.material.uniformsNeedUpdate = true;
    }
    /** Every frame, with the stage of the 3D view: it draws what is in it from now on. Without one nothing is left of it. */
    follow(stage: { readonly veils: Set<Veil> } | undefined): void {
        stage?.veils.add(this);
        // Known before the first picture is drawn: the loading screen has to tell whether this belongs to it, see `isLate`.
        this.cover.visible = !!stage && this.isInUse;
        stage || this.release();
    }
    /** From now on it fills only the places that are given to `include`. */
    beginBox(view: ViewWindow): void {
        this.view = view;
        this.box.set(1, 1, -1, -1);
    }
    /** World units. */
    include(x: number, y: number, z: number, radius: number): void {
        const { box, view } = this, { centerX, centerY, halfWidth, halfHeight } = view;
        const across = (view.toScreenX(x, z) - centerX) / halfWidth, up = (centerY - view.toScreenY(x, y, z)) / halfHeight;
        const wide = radius / PIXEL_IN_WORLD / halfWidth + BOX_ROOM, tall = radius / PIXEL_IN_WORLD / halfHeight + BOX_ROOM;
        box.x = Math.min(box.x, Math.max(-1, across - wide));
        box.y = Math.min(box.y, Math.max(-1, up - tall));
        box.z = Math.max(box.z, Math.min(1, across + wide));
        box.w = Math.max(box.w, Math.min(1, up + tall));
    }
    release(): void {
        this.target?.dispose();
        this.target = undefined;
        this.idle = 0;
    }
    dispose(stage?: { readonly veils: Set<Veil> }): void {
        stage?.veils.delete(this);
        this.release();
        this.cover.geometry.dispose();
        this.cover.material.dispose();
        this.cover.removeFromParent();
    }
    private fit(width: number, height: number): THREE.WebGLRenderTarget {
        if (this.target?.width !== width || this.target.height !== height) {
            this.release();
            this.target = new THREE.WebGLRenderTarget(width, height, {
                minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false,
            });
        }
        return this.target!;
    }
}
