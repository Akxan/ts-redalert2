import * as THREE from "three";
import { shade } from "@/engine/gfx/lighting/shade";
import { CLOUD_PAINTERS, CLOUD_ROOM, CloudKind, FIRST_MADE, MADE_SIZE_STEPS, MADE_TIME_STEPS, SHINE_ROOM, type Shine } from "./cloudShader";
import { getHeaps, HEAPS } from "./heaps";
import { LAMP_HEIGHT, LAMP_REACH, LAMP_TONE, type LampBatches, type LampSink } from "./LampLight";
import { OCTAGON, OCTAGON_INDEX, SQUARE, SQUARE_INDEX } from "./outlines";
import type { SpriteBank, SpriteRef } from "./SpriteBank";
import { MAX_ROWS, PALETTE_SIZE, softTone, type VfxPalette } from "./VfxPalette";
import { showInSolidView, viewFrame } from "./ViewFrame";
export enum BatchMode {
    /**
     * Hard pixels, fading leaves some of them out. Writes depth, so no sorting is needed. The 3D view draws what is
     * fading on its own, truly transparent.
     */
    Solid = 0,
    /** Adds its colour. */
    Glow = 1,
    /** Brightens what is below it by its colour, like a lamp. */
    Light = 2,
    /** Darkens what is below it, like all shadows of the game. */
    Shade = 3
}
/** The one sprite that a solid batch does not draw as such: it darkens what is below it. */
export const SHADOW_SPRITE = "shadow";
const MAX_SHADOWS = 256;
export enum SpriteFlag {
    None = 0,
    FlipX = 1,
    /** The image is seen from above and lies on the ground. */
    Ground = 2,
    /** Missing coverage looks like lumps of snow on it, or like holes torn into it, instead of a dither pattern. */
    Snowed = 4,
    /** The same for a cloud: it comes apart in tufts. */
    Torn = 8,
    /** Set by `SpriteBatch.paint()`, the three bits above it say what it is made of. */
    Cloud = 16
}
const KIND_SHIFT = 5;
/** What the 3D view has to know of a cloud. Whoever draws clouds fills one of these again and again. */
export interface CloudLook {
    kind: CloudKind | Shine;
    /** Images that it is between, and how far it is on its way from one to the other, 0 to 1. */
    image: number;
    next: number;
    share: number;
    /** Share of its life. */
    age: number;
    /** Seconds since it began, for what moves inside it. */
    time: number;
    /** 0 to 255, clouds with the same number look the same. */
    seed: number;
    /** Row that its colours turn into, and how far they are. */
    row: number;
    change: number;
    /** 1 for fire, 0 for smoke. For small things that are thrown: what they consist of, see `Thrown`. */
    heat: number;
    /** For what shines along a direction: how much of its length is seen, 1 = all of it. For a flame: how long the air draws it. */
    length: number;
}
/**
 * One sprite, see `SpriteBatch.add()`. Whoever draws thousands in every frame fills one of these again and again: a dozen numbers that are handed over
 * one by one are put on the heap each time.
 */
export interface Spot {
    image: number;
    palette: number;
    x: number;
    y: number;
    z: number;
    size: number;
    rotation: number;
    coverage: number;
    tint: number;
    nearer: number;
    flags: number;
    squashX: number;
    squashY: number;
}
/** The numbers begin with halves, so that no place for a whole number has to be changed into one for a fraction later. */
export function createSpot(): Spot {
    return { image: 0, palette: 0, x: 0.5, y: 0.5, z: 0.5, size: 0.5, rotation: 0.5, coverage: 0.5, tint: 0, nearer: 0.5, flags: 0, squashX: 1, squashY: 1 };
}
const TONE_STEPS = 32;
function toByte(share: number): number {
    return share >= 1 ? 255 : share <= 0 ? 0 : share * 255;
}
export function createCloudLook(kind: CloudKind | Shine): CloudLook {
    return { kind, image: 0, next: 0, share: 0, age: 0.5, time: 0, seed: 0, row: 0, change: 0, heat: 0, length: 1 };
}
/** Size of one screen pixel at zoom 1, in world units on the plane of the screen. */
export const PIXEL_IN_WORLD = (256 / 30) * Math.SQRT1_2;
/** Rise in world units that moves something one pixel up on the screen. */
export const PIXEL_RISE = PIXEL_IN_WORLD / Math.cos(Math.PI / 6);
/** `nearer` is a distance along the line of sight, which goes down one unit per two units of length. */
const VIEW_STEP = PIXEL_IN_WORLD * Math.sqrt(3);
/** Pixels `nearer` for every world unit below the flat ground, or the picture of the ground covers it. */
export const NEARER_PER_DEPTH = 2 / VIEW_STEP;
const SIZE_STEPS = 32;
const MAX_UPLOAD_RANGES = 32;
/** How far a puff of smoke and one of fire reach, as a share of its image. */
const PUFF_REACH = [0.67, 0.58] as const;
/** Coverage from which on a sprite of the 3D view hides what is behind it. For the shader. */
const WHOLE = "0.97";
const listRoom = (rooms: Partial<Record<number, readonly [number, number]>>): string =>
    Array.from({ length: 8 }, (_, kind) => `vec2(${(rooms[kind] ?? [1, 1]).map((room) => room.toFixed(2)).join()})`).join();
/** GLSL, needs `uPalette`: the colour between two tones of a row, mixed by the graphics card in one look. The step from one to the next is a soft one. */
const MIX_TONES = `
vec3 mixTones(float tone, float row) {
    float low = floor(tone);
    return textureLod(uPalette, (vec2(low + smoothstep(0.15, 0.85, tone - low), floor(row + 0.5)) + 0.5) / vec2(${PALETTE_SIZE}.0, ${MAX_ROWS}.0), 0.0).rgb;
}`;
const VERTEX_SHADER = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform vec2 uViewport;
uniform vec4 uOrigin;
uniform float uPixel;
uniform float uSolid;
uniform vec2 uGround;
in vec2 corner;
in vec4 aPosition;
in vec4 aRect;
in vec4 aNext;
in vec4 aTint;
in vec4 aShape;
/** Row of the palette, flags, share of the next image, a number of its own */
in vec4 aLook;
out vec2 vLocal;
out vec2 vCell;
flat out vec4 vRect;
flat out vec4 vNext;
flat out vec4 vTint;
flat out vec4 vBasis;
flat out vec3 vLook;
/** Screen pixels per pixel of the image, share of the next image or heat, a number of its own, radius in world units */
flat out vec4 vCloud;
/** What a cloud is made of, share of its life, tone of its images or how much of its length is seen, seconds since it began */
flat out vec4 vNature;
/** Distance from the viewer in world units */
out float vDistance;
/** 1 below snow, 2 for what comes apart in tufts, 3 for a cloud */
flat out float vSnowed;
#ifdef PUFFS
uniform highp sampler2D uPalette;
/** What all points of a puff have in common: how black its smoke is, how much of it is there, and which size of the heaps is right for it */
flat out vec3 vPuff;
${HEAPS}
${MIX_TONES}
#endif
#if MODE == ${BatchMode.Glow}
const int FIRST_MADE = 0;
const vec2 ROOM[8] = vec2[8](${listRoom(SHINE_ROOM)});
#else
const int FIRST_MADE = ${FIRST_MADE};
const vec2 ROOM[8] = vec2[8](${listRoom(CLOUD_ROOM)});
#endif
void main() {
    float art = aShape.y / ${SIZE_STEPS}.0;
    float cell = max(uPixel * art, 0.001);
    int flags = int(aLook.y + 0.5);
    int kind = flags >> ${KIND_SHIFT};
    bool isCloud = (flags & ${SpriteFlag.Cloud}) != 0, isMade = isCloud && kind >= FIRST_MADE;
    float flat2 = float((flags >> 1) & 1);
    float angle = aShape.x * 0.02454369 + flat2 * uGround.x;
    vec2 turn = vec2(cos(angle), sin(angle));
    vec2 squash = isCloud ? vec2(1.0) : max(aShape.zw / 255.0, 0.02);
    float depth = mix(1.0, uGround.y, flat2);
    vec2 image = isMade ? aNext.zw / ${MADE_SIZE_STEPS}.0 : max(aRect.zw, aNext.zw);
    bool isPuff = isCloud && kind == ${CloudKind.Puff}, isSolid = uSolid > 0.5;
    vec2 extent = image * squash * 0.5 * (isMade ? ROOM[kind] : vec2(1.0)), local;
    if (isSolid) {
        // As long and wide as the image, however it is turned: a square around it would be twice as large and mostly empty. Room for soft edges, and for the tufts of a cloud.
        float room = isCloud ? 2.0 + 2.5 / art : 1.0;
        vec2 side = corner * (extent + vec2(room, room / depth));
#ifdef PUFFS
        // Nothing of a puff lies in its corners, and fire holds together better than smoke.
        side = corner * image * mix(${PUFF_REACH[0].toFixed(3)}, ${PUFF_REACH[1].toFixed(3)}, aLook.z / 255.0);
#endif
        local = vec2(turn.x * side.x - turn.y * side.y, -(turn.y * side.x + turn.x * side.y) * depth);
    }
    else {
        local = corner * ceil(vec2(
            abs(turn.x) * extent.x + abs(turn.y) * extent.y,
            (abs(turn.y) * extent.x + abs(turn.x) * extent.y) * depth) - 0.01);
    }
    vec4 view = modelViewMatrix * vec4(aPosition.xyz, 1.0);
    view.z += aPosition.w;
    vec4 clip = projectionMatrix * view;
    vec2 pixel = (clip.xy * 0.5 + 0.5) * uViewport - uOrigin.xy;
    vec2 snapped = floor(pixel / cell + 0.5);
    // The 3D view has no grid: there everything is exactly where it is, and its pattern goes along with it.
    pixel = isSolid ? uOrigin.xy + pixel + local * cell : uOrigin.zw + (snapped + local) * cell;
    gl_Position = vec4(pixel / uViewport * 2.0 - 1.0, clip.z, 1.0);
#if defined(PUFFS)
    bool isElsewhere = !isPuff;
#elif defined(FADING)
    bool isElsewhere = isPuff || (aTint.a > ${WHOLE} && !isCloud);
#elif defined(PARTED)
    bool isElsewhere = isSolid && (aTint.a <= ${WHOLE} || isCloud);
#else
    bool isElsewhere = false;
#endif
    if (isElsewhere) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }
    vLocal = vec2(local.x, -local.y);
    vCell = isSolid ? local + 512.0 : snapped + local;
    vRect = isMade ? vec4(0.0, 0.0, image) : aRect;
    // What is made without images has no use for the place of the next one.
    vNext = isMade ? vec4(mod(aNext.x, 256.0), floor(aNext.x / 256.0) / 255.0, 0.0, 0.0) : aNext;
    vTint = vec4(aTint.rgb * (255.0 / 128.0), aTint.a);
    vBasis = vec4(turn, 1.0 / squash);
    vLook = vec3(aLook.x, float(1 - 2 * (flags & 1)), 1.0 / depth);
    vCloud = vec4(art, aLook.z / 255.0, aLook.w, max(extent.x, extent.y) * art * ${PIXEL_IN_WORLD.toFixed(4)});
    vDistance = -view.z;
    vNature = vec4(float(kind), aShape.z / 255.0, aShape.w / ${TONE_STEPS}.0, aNext.y / ${MADE_TIME_STEPS}.0);
    vSnowed = isCloud ? 3.0 : (flags & ${SpriteFlag.Torn}) != 0 ? 2.0 : float((flags >> 2) & 1);
#ifdef PUFFS
    vPuff = vec3(0.0);
    if (isPuff) {
        vec3 middling = mix(mixTones(4.5, vLook.x), mixTones(4.5, vNext.x), vNext.y);
        float age = vNature.y;
        vPuff = vec3(1.0 - smoothstep(0.14, 0.42, dot(middling, vec3(0.3, 0.6, 0.1))),
            (1.0 - exp(-sqrt(image.x * image.y) * 0.5 * art * 0.26)) * smoothstep(0.0, 0.06, age) * smoothstep(1.0, 0.7, age),
            heapLevel(clamp(min(image.x, image.y) * 0.5 * art * 0.6, 1.6, 8.0) * uPixel));
        // Nobody would see it, neither at its first moment nor at its last.
        if (vPuff.y < 0.01) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }
    }
#endif
}`;
const FRAGMENT_SHADER = `
precision highp float;
precision highp int;
uniform highp sampler2D uAtlas;
uniform highp sampler2D uPalette;
uniform float uSolid;
/** Distance of the solid things of the 3D view, 1 = uFar world units */
uniform highp sampler2D uSolidDepth;
uniform float uFar;
uniform vec4 uShade;
uniform float uPixel;
/** Where the sun is, seen from the viewer: right, up, towards the viewer. */
uniform vec3 uSunSeen;
in vec2 vLocal;
in vec2 vCell;
flat in vec4 vRect;
flat in vec4 vNext;
flat in vec4 vTint;
flat in vec4 vBasis;
flat in vec3 vLook;
flat in vec4 vCloud;
flat in vec4 vNature;
in float vDistance;
flat in float vSnowed;
#ifdef PUFFS
flat in vec3 vPuff;
#endif
out vec4 fragColor;
/** What only adds its light covers nothing. */
#if MODE == ${BatchMode.Glow}
#define GLOWS 0.0
#else
#define GLOWS 1.0
#endif
float bayer2(vec2 p) {
    return fract(p.x * 0.5 + p.y * p.y * 0.75);
}
float bayer4(vec2 p) {
    p = mod(floor(p), 4.0);
    return bayer2(floor(p * 0.5)) * 0.25 + bayer2(mod(p, 2.0));
}
float scatter(vec2 p) {
    return fract(sin(dot(mod(p, 512.0), vec2(12.9898, 78.233))) * 43758.5453);
}
/** Tufts about three pixels wide with values from 0 to 1. */
float tufts(vec2 p) {
    vec2 at = p / 3.0;
    vec2 cell = floor(at);
    vec2 f = at - cell;
    return mix(mix(scatter(cell), scatter(cell + vec2(1.0, 0.0)), f.x),
        mix(scatter(cell + vec2(0.0, 1.0)), scatter(cell + vec2(1.0, 1.0)), f.x), f.y);
}
/** The same with grain. */
float lumps(vec2 p) {
    return clamp((tufts(floor(p)) + (scatter(floor(p) + 7.0) - 0.5) * 0.35 - 0.5) * 1.35 + 0.5, 0.0, 0.99);
}
/** Palette index at a pixel of the atlas, as a share of 255. */
float readAtlas(ivec2 at) {
    vec4 lanes = texelFetch(uAtlas, ivec2(at.x >> 2, at.y), 0);
    int lane = at.x & 3;
    return lane == 0 ? lanes.x : lane == 1 ? lanes.y : lane == 2 ? lanes.z : lanes.w;
}
vec3 readPalette(float index, float row) {
    return texelFetch(uPalette, ivec2(int(index * 255.0 + 0.5), int(row + 0.5)), 0).rgb;
}
${MIX_TONES}
//PAINTER
/** Palette index at a pixel of the image, 0 outside of it. */
float look(vec2 texel) {
    bool isOutside = texel.x < 0.0 || texel.y < 0.0 || texel.x > vRect.z - 0.5 || texel.y > vRect.w - 0.5;
    return isOutside ? 0.0 : readAtlas(ivec2(vRect.xy + texel + 0.5));
}
/** The place on the image, in its pixels, from the middle. */
vec2 toImage(vec2 p) {
    p.y *= vLook.z;
    vec2 q = vec2(vBasis.x * p.x + vBasis.y * p.y, vBasis.x * p.y - vBasis.y * p.x) * vBasis.zw;
    q.x *= vLook.y;
    return q;
}
#ifndef PAINTED
${CLOUD_PAINTERS}
#if MODE == ${BatchMode.Solid}
/** Whether the colours of the palette are one ramp from dark to light. */
bool isRamp() {
    return texelFetch(uPalette, ivec2(0, int(vLook.x + 0.5)), 0).a > 0.5;
}
/** The image as if it had twice as many pixels, with round corners. */
float refine(vec2 at) {
    vec2 texel = floor(at), side = step(0.5, fract(at)) * 2.0 - 1.0;
    float beside = look(texel + vec2(side.x, 0.0)), above = look(texel + vec2(0.0, side.y));
    bool isCorner = beside == above && beside != look(texel - vec2(0.0, side.y)) && above != look(texel - vec2(side.x, 0.0));
    return isCorner ? beside : look(texel);
}
vec4 paintCrisp(vec2 at) {
    if (isRamp()) {
        vec2 mixed = blend(at, vRect, 0.0, 256.0);
        return mixed.y < 0.5 ? vec4(0.0) : vec4(readTone(mixed.x / mixed.y), 1.0);
    }
    float index = refine(at) * 255.0;
    if (index < 0.5) {
        return vec4(0.0);
    }
    vec2 mixed = blend(at, vRect, index, 1.5);
    return vec4(readTone(mixed.y > 0.0 ? mixed.x / mixed.y : index), 1.0);
}
#endif
/** The colours of the image flow into each other. */
vec4 paintSoft(vec2 at) {
    vec2 cell = floor(at - 0.5), share = smoothstep(0.0, 1.0, at - 0.5 - cell);
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 4; i++) {
        vec2 side = vec2(i & 1, i >> 1), part = mix(1.0 - share, share, side);
        float index = look(cell + side);
        sum += index < 0.002 ? vec4(0.0) : vec4(readPalette(index, vLook.x), 1.0) * part.x * part.y;
    }
    return sum;
}
/** Nothing in the 3D view is dithered: a pattern of holes would catch the eye much more than what it is made of. */
vec4 paintSolidView() {
    vec2 middle = toImage(vLocal), at = middle + vRect.zw * 0.5;
#if MODE == ${BatchMode.Shade}
    return vec4(pow(uShade.rgb, vec3(1.0 / 2.2)), uShade.a * vTint.a * paintSoft(at).a);
#elif MODE != ${BatchMode.Solid}
    if (vSnowed > 2.5) {
        return paintShine(middle);
    }
    vec4 color = paintSoft(at);
    return vec4(color.rgb * vTint.rgb * vTint.a, 0.0);
#elif defined(PUFFS)
    return paintPuff(middle);
#elif defined(FADING)
    if (vSnowed > 2.5) {
        return paintCloud(middle);
    }
    bool isSnowed = vSnowed > 0.5 && vSnowed < 1.5;
    vec4 color = isSnowed ? paintCrisp(at) : paintSoft(at);
    float share = isSnowed ? smoothstep(-0.12, 0.12, vTint.a - lumps(vCell * 2.0))
        : vSnowed > 1.5 ? smoothstep(-0.45, 0.45, vTint.a - tufts(vCell)) : vTint.a;
    return vec4(color.rgb * vTint.rgb, color.a) * share;
#else
    vec4 color = paintCrisp(at);
    return vec4(color.rgb * vTint.rgb, color.a);
#endif
}
#endif
void main() {
#ifndef PAINTED
    if (uSolid > 0.5) {
        fragColor = paintSolidView();
        if (max(max(fragColor.r, fragColor.g), max(fragColor.b, fragColor.a)) < 0.01) {
            discard;
        }
        return;
    }
#endif
    vec2 texel = floor(toImage(floor(vLocal) + 0.5) + vRect.zw * 0.5 + 0.001);
    if (texel.x < 0.0 || texel.y < 0.0 || texel.x > vRect.z - 0.5 || texel.y > vRect.w - 0.5) {
        discard;
    }
    ivec2 at = ivec2(vRect.xy + texel + 0.5);
#ifdef PAINTED
    fragColor = vec4(paint(at, texel), GLOWS);
#else
    float index = readAtlas(at);
    if (index < 0.002) {
        discard;
    }
#if MODE == ${BatchMode.Shade}
    fragColor = vec4(pow(uShade.rgb, vec3(1.0 / 2.2)), uShade.a * vTint.a);
#elif MODE == ${BatchMode.Solid}
    // The lumps move along with what they cover.
    if (vTint.a < 1.0 && vTint.a <= (vSnowed > 0.5 ? lumps(vLocal + vRect.xy) : bayer4(vCell))) {
        discard;
    }
    fragColor = vec4(readPalette(index, vLook.x) * vTint.rgb, 1.0);
#else
    fragColor = vec4(readPalette(index, vLook.x) * vTint.rgb * vTint.a, GLOWS);
#endif
#endif
}`;
const given = createSpot();
const viewport = new THREE.Vector4();
const origin = new THREE.Vector3();
interface BatchOptions {
    depthWrite?: boolean;
    depthTest?: boolean;
    /**
     * GLSL function `vec3 paint(ivec2 at, vec2 texel)` for sprites that need more than a look into the palette.
     * `at` is the pixel in the atlas, `texel` the one in the image. It may discard, and `vTint.a` is free for its own use.
     */
    painter?: string;
    /** For pools of light: where the 3D view finds this batch, see `LampBatches`. It is not drawn there. */
    lamps?: LampBatches;
}
/** Draws many atlas sprites with one draw call, every sprite on its own pixel grid. */
export class SpriteBatch {
    readonly mesh: THREE.Mesh;
    count = 0;
    /** Sprites beyond this number are left out. */
    limit: number;
    private geometry = new THREE.InstancedBufferGeometry();
    /** The same sprites in another outline, for the puffs of the 3D view. They fill far more of the picture than all others, so they have a small shader of their own. */
    private round?: THREE.InstancedBufferGeometry;
    private puffs?: THREE.RawShaderMaterial;
    private hasPuffs = false;
    private material: THREE.RawShaderMaterial;
    /** Draws in the 3D view what is fading. */
    private fading?: THREE.RawShaderMaterial;
    private positions: Float32Array;
    private rects: Uint16Array;
    private nexts: Uint16Array;
    private tints: Uint8Array;
    private shapes: Uint8Array;
    private looks: Uint8Array;
    private attributes: THREE.InstancedBufferAttribute[];
    private shadows?: SpriteBatch;
    private readonly lamps?: LampBatches;
    constructor(readonly capacity: number, private bank: SpriteBank, private palette: VfxPalette, private mode: BatchMode,
        renderOrder: number, { depthWrite = mode === BatchMode.Solid, depthTest = true, painter, lamps }: BatchOptions = {}) {
        this.limit = capacity;
        this.lamps = lamps?.add(this);
        this.positions = new Float32Array(capacity * 4);
        this.rects = new Uint16Array(capacity * 4);
        this.nexts = new Uint16Array(capacity * 4);
        this.tints = new Uint8Array(capacity * 4);
        this.shapes = new Uint8Array(capacity * 4);
        this.looks = new Uint8Array(capacity * 4);
        this.geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array(SQUARE), 2));
        this.geometry.setIndex(SQUARE_INDEX);
        this.attributes = [
            this.addAttribute("aPosition", this.positions, false),
            this.addAttribute("aRect", this.rects, false),
            this.addAttribute("aNext", this.nexts, false),
            this.addAttribute("aTint", this.tints, true),
            this.addAttribute("aShape", this.shapes, false),
            this.addAttribute("aLook", this.looks, false),
        ];
        this.geometry.instanceCount = 0;
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3,
            vertexShader: VERTEX_SHADER,
            fragmentShader: painter ? FRAGMENT_SHADER.replace("//PAINTER", () => painter) : FRAGMENT_SHADER,
            defines: { MODE: mode, ...(painter ? { PAINTED: "" } : mode === BatchMode.Solid && { PARTED: "" }) },
            uniforms: {
                uAtlas: { value: bank.texture },
                uPalette: { value: palette.texture },
                uHeaps: { value: getHeaps() },
                uShade: shade,
                uViewport: { value: new THREE.Vector2(1, 1) },
                /** World origin in pixels: exact, then rounded, so that the grid sticks to the map. */
                uOrigin: { value: new THREE.Vector4() },
                uPixel: { value: 1 },
                uSolid: viewFrame.uniforms.uSolid,
                uGround: viewFrame.uniforms.uGround,
                uSunSeen: viewFrame.uniforms.uSunSeen,
                uSolidDepth: { value: null },
                uFar: { value: 1 },
            },
            side: THREE.DoubleSide,
            depthTest,
            depthWrite,
            transparent: mode !== BatchMode.Solid,
            blending: mode === BatchMode.Solid || mode === BatchMode.Shade ? THREE.NormalBlending : THREE.CustomBlending,
            blendSrc: mode === BatchMode.Light ? THREE.DstColorFactor : THREE.OneFactor,
            // What glows covers as much as its alpha says: nothing in the classic view, but fire hides some of what is behind it.
            blendDst: mode === BatchMode.Glow ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor,
        });
        this.mesh = this.createMesh(this.material, renderOrder);
        this.mesh.visible = false;
        if (mode === BatchMode.Solid && !painter) {
            this.fading = this.material.clone();
            this.fading.uniforms = this.material.uniforms;
            this.fading.defines = { MODE: mode, FADING: "" };
            this.fading.transparent = true;
            this.fading.depthWrite = false;
            this.fading.blending = THREE.CustomBlending;
            this.fading.blendSrc = THREE.OneFactor;
            this.fading.blendDst = THREE.OneMinusSrcAlphaFactor;
            const puffs = this.puffs = this.fading.clone(), round = this.round = new THREE.InstancedBufferGeometry();
            puffs.uniforms = this.material.uniforms;
            puffs.defines = { ...this.fading.defines, PUFFS: "" };
            Object.entries(this.geometry.attributes).forEach(([name, attribute]) => round.setAttribute(name, attribute));
            round.setAttribute("corner", new THREE.BufferAttribute(new Float32Array(OCTAGON), 2));
            round.setIndex(OCTAGON_INDEX);
            round.instanceCount = 0;
            // The older mesh is drawn first: flames and drops lie over the smoke.
            const cloud = Object.defineProperty(this.createMesh(puffs, renderOrder, round), "visible", { get: () => viewFrame.isSolid && this.hasPuffs });
            const others = showInSolidView(this.createMesh(this.fading, renderOrder));
            this.mesh.add(others.add(cloud));
        }
    }
    /** Starts a new frame for batches that are refilled every time. */
    begin(): void {
        this.count = 0;
        this.hasPuffs = false;
        this.shadows?.begin();
    }
    /**
     * @param size Screen pixels per sprite pixel at zoom 1, up to 7.9
     * @param rotation Radians, clockwise on the screen
     * @param coverage 0 to 1, how many of its pixels are drawn, or how strong a light or shadow is
     * @param tint Light as `r | g << 8 | b << 16`, 128 is neutral
     * @param nearer Pixels the sprite is moved towards the viewer for the depth test
     */
    add(sprite: SpriteRef, image: number, palette: number, x: number, y: number, z: number, size: number,
        rotation: number, coverage: number, tint: number, nearer: number, flags: number = SpriteFlag.None,
        squashX: number = 1, squashY: number = 1): number {
        if (sprite.name === SHADOW_SPRITE && this.mode === BatchMode.Solid) {
            this.getShadows().add(sprite, image, palette, x, y, z, size, rotation, coverage, tint, nearer, flags, squashX, squashY);
            return -1;
        }
        if (this.count >= this.limit) {
            return -1;
        }
        this.set(this.count, sprite, image, palette, x, y, z, size, rotation, coverage, tint, nearer, flags, squashX, squashY);
        return this.count++;
    }
    /** The same as `add`, but no shadows. */
    addSpot(sprite: SpriteRef, spot: Spot): number {
        if (this.count >= this.limit) {
            return -1;
        }
        this.write(this.count, sprite, spot);
        return this.count++;
    }
    set(index: number, sprite: SpriteRef, image: number, palette: number, x: number, y: number, z: number, size: number,
        rotation: number, coverage: number, tint: number, nearer: number, flags: number = SpriteFlag.None,
        squashX: number = 1, squashY: number = 1): void {
        given.image = image;
        given.palette = palette;
        given.x = x;
        given.y = y;
        given.z = z;
        given.size = size;
        given.rotation = rotation;
        given.coverage = coverage;
        given.tint = tint;
        given.nearer = nearer;
        given.flags = flags;
        given.squashX = squashX;
        given.squashY = squashY;
        this.write(index, sprite, given);
    }
    private write(index: number, sprite: SpriteRef, spot: Spot): void {
        const i = index * 4, { positions, rects, nexts, tints, shapes, looks } = this, { image, size, coverage, tint } = spot;
        positions[i] = spot.x;
        positions[i + 1] = spot.y + sprite.lift * size * PIXEL_RISE;
        positions[i + 2] = spot.z;
        positions[i + 3] = spot.nearer * VIEW_STEP;
        rects[i] = sprite.x[image];
        rects[i + 1] = sprite.y[image];
        rects[i + 2] = sprite.w[image];
        rects[i + 3] = sprite.h[image];
        nexts[i + 2] = nexts[i + 3] = 0;
        tints[i] = tint;
        tints[i + 1] = tint >> 8;
        tints[i + 2] = tint >> 16;
        tints[i + 3] = coverage >= 1 ? 255 : coverage <= 0 ? 0 : coverage * 255;
        shapes[i] = Math.round(spot.rotation * 40.743665);
        shapes[i + 1] = Math.min(255, Math.max(1, Math.round(size * SIZE_STEPS)));
        shapes[i + 2] = Math.min(255, Math.max(0, spot.squashX * 255));
        shapes[i + 3] = Math.min(255, Math.max(0, spot.squashY * 255));
        looks[i] = spot.palette;
        looks[i + 1] = spot.flags;
        looks[i + 2] = looks[i + 3] = 0;
    }
    /**
     * Adds a cloud. The classic view shows its image, the 3D view paints it anew.
     * @param first Number of the first image of its film
     * @param frame Place in the film: 2.5 is halfway between the third and the fourth image
     * @param palette Has to be a ramp
     */
    addCloud(sprite: SpriteRef, first: number, frame: number, isLoop: boolean, palette: number, x: number, y: number, z: number, size: number,
        rotation: number, coverage: number, tint: number, nearer: number, look: CloudLook): number {
        const { frames } = sprite, whole = Math.floor(frame);
        const at = (number: number): number => first + (isLoop ? number % frames : Math.min(number, frames - 1));
        look.image = at(whole);
        const index = this.add(sprite, look.image, palette, x, y, z, size, rotation, coverage, tint, nearer);
        if (index >= 0 && viewFrame.isSolid) {
            look.next = at(whole + 1);
            look.share = frame - whole;
            this.paint(index, sprite, look);
        }
        return index;
    }
    /** Makes a cloud of a sprite, for the 3D view only. Its palette has to be a ramp. */
    paint(index: number, sprite: SpriteRef, { kind, image, next, share, age, time, seed, row, change, heat, length }: CloudLook): void {
        const i = index * 4, { nexts, looks, shapes } = this;
        const isMade = this.mode === BatchMode.Glow || kind >= FIRST_MADE;
        this.hasPuffs ||= kind === CloudKind.Puff;
        const mix = (list: ArrayLike<number>) => list[image] + (list[next] - list[image]) * share;
        if (isMade) {
            nexts[i] = row | (toByte(change) << 8);
            nexts[i + 1] = time * MADE_TIME_STEPS;
            nexts[i + 2] = mix(sprite.w) * MADE_SIZE_STEPS;
            nexts[i + 3] = mix(sprite.h) * MADE_SIZE_STEPS * (kind === CloudKind.Flame && this.mode === BatchMode.Solid ? length : 1);
        }
        else {
            nexts[i] = sprite.x[next];
            nexts[i + 1] = sprite.y[next];
            nexts[i + 2] = sprite.w[next];
            nexts[i + 3] = sprite.h[next];
        }
        looks[i + 1] = (looks[i + 1] & (SpriteFlag.Cloud - 1)) | SpriteFlag.Cloud | (kind << KIND_SHIFT);
        looks[i + 2] = toByte(isMade ? heat : share);
        looks[i + 3] = seed;
        shapes[i + 2] = toByte(age);
        shapes[i + 3] = (this.mode === BatchMode.Glow ? length : isMade ? mix(sprite.tone) : heat) * TONE_STEPS;
    }
    /** Hands its pools of light over as lamps. */
    light(lamps: LampSink): void {
        const { positions, rects, shapes, tints, looks, palette } = this;
        for (let i = 0; i < this.count * 4; i += 4) {
            const reach = ((rects[i + 2] * shapes[i + 1]) / SIZE_STEPS) * LAMP_REACH;
            lamps.add(positions[i], positions[i + 1] + reach * LAMP_HEIGHT, positions[i + 2], reach, palette.getColor(looks[i], softTone(LAMP_TONE)), tints[i + 3] / 255);
        }
    }
    setCoverage(index: number, coverage: number): void {
        this.tints[index * 4 + 3] = Math.min(255, Math.max(0, coverage * 255));
    }
    setFlags(index: number, flags: number): void {
        this.looks[index * 4 + 1] = flags;
    }
    /** Moves a sprite up or down. */
    lift(index: number, rise: number, nearer: number): void {
        this.positions[index * 4 + 1] += rise;
        this.positions[index * 4 + 3] = nearer * VIEW_STEP;
    }
    setTint(index: number, tint: number): void {
        this.tints[index * 4] = tint;
        this.tints[index * 4 + 1] = tint >> 8;
        this.tints[index * 4 + 2] = tint >> 16;
    }
    /** Uploads the sprites added since `begin()`. */
    end(): void {
        this.show(this.count);
        for (const attribute of this.attributes) {
            attribute.clearUpdateRanges();
        }
        if (this.count) {
            this.upload(0, this.count);
        }
        if (this.shadows) {
            this.shadows.end();
            // Whoever throws them may be out of the picture.
            this.mesh.visible ||= this.shadows.count > 0;
        }
    }
    /** Number of sprites that are drawn, for batches that are changed in place. */
    show(count: number): void {
        this.count = count;
        this.geometry.instanceCount = count;
        if (this.round) {
            this.round.instanceCount = count;
        }
        this.mesh.visible = count > 0 && !(this.lamps && viewFrame.isSolid);
    }
    upload(start: number, count: number): void {
        for (const attribute of this.attributes) {
            // Ranges pile up while nothing is drawn, for example after a lost GL context.
            if (attribute.updateRanges.length >= MAX_UPLOAD_RANGES) {
                attribute.clearUpdateRanges();
                start = 0;
                count = this.capacity;
            }
            attribute.addUpdateRange(start * 4, count * 4);
            attribute.needsUpdate = true;
        }
    }
    dispose(): void {
        this.lamps?.delete(this);
        this.geometry.dispose();
        this.material.dispose();
        this.fading?.dispose();
        this.puffs?.dispose();
        this.round?.dispose();
        this.shadows?.dispose();
    }
    /** There will be shadows, so the graphics card can get ready for them before the first one is thrown. */
    expectShadows(): void {
        this.getShadows();
    }
    /** Drawn after everything that covers something, so they take a mesh of their own. It hangs on that of this batch. */
    private getShadows(): SpriteBatch {
        if (!this.shadows) {
            this.shadows = new SpriteBatch(Math.min(this.capacity, MAX_SHADOWS), this.bank, this.palette, BatchMode.Shade, this.mesh.renderOrder);
            this.mesh.add(this.shadows.mesh);
        }
        return this.shadows;
    }
    private createMesh(material: THREE.RawShaderMaterial, renderOrder: number, geometry: THREE.BufferGeometry = this.geometry): THREE.Mesh {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.renderOrder = renderOrder;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.raycast = () => { };
        mesh.onBeforeRender = (renderer, _scene, camera) => this.updateUniforms(renderer, camera, material);
        return mesh;
    }
    private addAttribute(name: string, array: Float32Array | Uint16Array | Uint8Array, normalized: boolean): THREE.InstancedBufferAttribute {
        const attribute = new THREE.InstancedBufferAttribute(array, 4, normalized);
        attribute.setUsage(THREE.DynamicDrawUsage);
        this.geometry.setAttribute(name, attribute);
        return attribute;
    }
    private updateUniforms(renderer: THREE.WebGLRenderer, camera: THREE.Camera, material: THREE.RawShaderMaterial): void {
        const uniforms = this.material.uniforms;
        renderer.getCurrentViewport(viewport);
        uniforms.uViewport.value.set(viewport.z, viewport.w);
        uniforms.uPixel.value = (viewport.z * camera.projectionMatrix.elements[0] * PIXEL_IN_WORLD) / 2;
        origin.setFromMatrixPosition(this.mesh.matrixWorld).project(camera);
        const x = (origin.x * 0.5 + 0.5) * viewport.z;
        const y = (origin.y * 0.5 + 0.5) * viewport.w;
        uniforms.uOrigin.value.set(x, y, Math.round(x), Math.round(y));
        uniforms.uSolidDepth.value = viewFrame.surfaces?.uDepth.value ?? null;
        uniforms.uFar.value = viewFrame.surfaces?.uEye.value.w ?? 1;
        material.uniformsNeedUpdate = true;
    }
}
