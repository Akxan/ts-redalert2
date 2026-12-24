import * as THREE from "three";
import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { landPoison, POISON_UNIFORMS } from "../terrain/paint/LandPoison";
import { getTerrainNoise, NOISE_SIZE } from "../terrain/terrainNoise";
import { FIELD_SIZE, FogField } from "../weather/FogField";
import { createNoiseTexture } from "../weather/weatherNoise";
import { WeatherKind } from "../WeatherInfo";
import type { Contamination } from "./Contamination";
const TILE = 256;
/** Cells with fog above them, a bridge counts twice. */
const CAPACITY = 2600;
const FLOATS = 10;
const MAX_SHEETS = 4;
/** Sheets of fog above each other. */
const SHEETS: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 1, [EffectsQuality.Medium]: 2, [EffectsQuality.High]: 3, [EffectsQuality.Ultra]: MAX_SHEETS,
};
/** Share of the wind that takes the fog along: it is heavy and sticks to the ground. */
const CREEP = 0.22;
/** Share of a hole that closes per second. */
const CLOSING = 0.35;
/** Shortest time between two looks at where it lies, in seconds: what has just begun to glow is dark for longer than that. */
const PAUSE = 0.12;
/** Difference between two corners that is a cliff. The fog above it ends there softly. */
const CLIFF = 40;
const VERTEX_SHADER = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform sampler2D uNoise;
uniform float uTime;
uniform float uSheets;
/** Place in the cell, number of the sheet. */
in vec3 corner;
in vec2 aCell;
/** Of the corners (0, 1), (0, 0), (1, 0), (1, 1), a half more where the cell breaks off. */
in vec4 aHeights;
in vec4 aLight;
out vec3 vPlace;
out float vDistance;
out float vHold;
flat out float vSheet;
flat out vec3 vLight;
void main() {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (corner.z >= uSheets) {
        return;
    }
    vSheet = uSheets > 1.0 ? corner.z / (uSheets - 1.0) : 0.35;
    vec2 place = aCell + corner.xy * ${TILE}.0;
    float held = corner.x < 0.5 ? (corner.y < 0.5 ? aHeights.y : aHeights.x) : (corner.y < 0.5 ? aHeights.z : aHeights.w);
    vHold = fract(held) > 0.25 ? 0.0 : 1.0;
    float swell = textureLod(uNoise, place / 6100.0 + uTime * vec2(0.006, 0.004), 0.0).g;
    vPlace = vec3(place.x, floor(held) + (10.0 + 78.0 * pow(vSheet, 1.2)) * (0.72 + 0.56 * swell), place.y);
    vec4 view = modelViewMatrix * vec4(vPlace, 1.0);
    vDistance = -view.z;
    vLight = aLight.rgb * 2.0;
    gl_Position = projectionMatrix * view;
}`;
const FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uNoise;
uniform sampler2D uLumps;
uniform highp sampler2D uSolidDepth;
uniform float uFar;
uniform sampler2D uStirred;
uniform float uTime;
uniform vec2 uDrift;
uniform float uThick;
${POISON_UNIFORMS}
in vec3 vPlace;
in float vDistance;
in float vHold;
flat in float vSheet;
flat in vec3 vLight;
out vec4 fragColor;
void main() {
    vec2 p = vPlace.xz;
    float level = textureLod(uPoison, p / 256.0 * uPoisonScale, 0.0).r;
    if (level <= 0.015) {
        discard;
    }
    // Banks that the wind drives, heaps that turn over on them, curls that lag behind, and strands of them.
    vec2 q = p - uDrift;
    float bank = textureLod(uLumps, q / 5200.0, 0.0).r;
    float heap = textureLod(uLumps, (q + (bank - 0.5) * vec2(700.0, -520.0)) / 2300.0 + uTime * vec2(0.0021, -0.0014), 0.0).r;
    vec4 curl = textureLod(uLumps, (q - uDrift * 0.3 + (heap - 0.5) * vec2(-380.0, 300.0)) / 900.0 + uTime * vec2(-0.0042, 0.0034), 0.0);
    float strand = textureLod(uLumps, (q - uDrift * 0.5 + (curl.r - 0.5) * vec2(240.0, 210.0)) / 330.0 + uTime * vec2(0.011, 0.008), 0.0).r;
    float stirred = textureLod(uStirred, p / ${TILE * FIELD_SIZE}.0, 0.0).r;
    // It rises from the hollows where the poison stands (\`hollow\` in the painter of the land), and there it is lit from below.
    float low = 0.62 * textureLod(uNoise, p / 4096.0, 0.0).r + 0.38 * textureLod(uNoise, (p / 11.3 + vec2(71.0, 23.0)) / 256.0, 0.0).r;
    float source = smoothstep(-0.17, 0.06, 0.33 * sqrt(level) - low);
    float mass = bank * 0.3 + heap * 0.3 + curl.r * 0.12 + curl.g * 0.17 + strand * 0.11 + 0.07 * source;
    float need = 0.44 + 0.08 * vSheet - 0.1 * level - 0.12 * uThick + 0.42 * smoothstep(0.1, 0.7, stirred) - 0.06 * smoothstep(0.0, 0.1, stirred);
    float body = smoothstep(need, need + 0.3, mass) * smoothstep(0.02, 0.3, level);
    // It does not end in a line where it touches something.
    float room = texelFetch(uSolidDepth, ivec2(gl_FragCoord.xy), 0).r * uFar - vDistance;
    body *= smoothstep(0.0, 46.0, room) * smoothstep(0.0, 1.0, vHold);
    if (body < 0.01) {
        discard;
    }
    // Dark smoke, and the light lies on the sides of the heaps that the sky does not reach.
    float form = clamp(0.5 + (curl.b - 0.5) * 0.8 + (strand - 0.5) * 0.35 + (heap - 0.5) * 0.5, 0.0, 1.0);
    float glow = smoothstep(0.0, 0.6, level) * (0.85 + 0.15 * breathAt(p)) * (1.0 - 0.5 * vSheet)
        * (0.07 + 0.95 * pow(source, 1.6) * smoothstep(1.05, 0.1, form) + 0.12 * (1.0 - body) * strand);
    vec3 smoke = mix(vec3(0.030, 0.025, 0.045), vec3(0.20, 0.185, 0.20), smoothstep(0.2, 0.9, form)) * vLight;
    vec3 color = smoke * (1.0 - 0.7 * min(1.0, glow)) + poisonColor(0.32 + 0.55 * glow) * min(1.0, glow);
    // Nothing that moves may get lost in it.
    float cover = body * mix(0.6, 0.34, vSheet);
    fragColor = vec4(color * cover, cover);
}`;
const viewport = new THREE.Vector4();
const corners = [0, 0, 0, 0];
/**
 * Heavy fog above contaminated land. It lies in sheets that follow the ground, creeps along with the wind, glows from below
 * and lets whoever goes through it leave a gap. One draw call for all of it, only in the 3D view.
 */
export class PoisonFog {
    readonly mesh: THREE.Mesh;
    /** Where somebody has just gone through it. */
    readonly field = new FogField();
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private readonly buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(CAPACITY * FLOATS), FLOATS, 1);
    private readonly material: THREE.RawShaderMaterial;
    private readonly noise: THREE.DataTexture;
    private readonly lumps = createNoiseTexture();
    private readonly drift = new THREE.Vector2();
    private count = 0;
    /** Versions of what the buffer was made of. */
    private readonly seen = [-1, -1, -1];
    private filledAt = -PAUSE;
    /** Cells that have it already. */
    private readonly taken: Uint8Array;
    /** The graphics card has built the shader. */
    private isReady = false;
    constructor(private readonly ctx: VfxContext, private readonly land: Contamination) {
        const { geometry, buffer } = this;
        this.taken = new Uint8Array(ctx.ground.width * ctx.ground.height);
        const places: number[] = [], index: number[] = [];
        for (let sheet = 0; sheet < MAX_SHEETS; sheet++) {
            const first = sheet * 4;
            places.push(0, 1, sheet, 0, 0, sheet, 1, 0, sheet, 1, 1, sheet);
            // Along the diagonal that the ground bends at.
            index.push(first + 1, first, first + 3, first + 1, first + 3, first + 2);
        }
        geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array(places), 3));
        geometry.setIndex(index);
        buffer.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute("aCell", new THREE.InterleavedBufferAttribute(buffer, 2, 0));
        geometry.setAttribute("aHeights", new THREE.InterleavedBufferAttribute(buffer, 4, 2));
        geometry.setAttribute("aLight", new THREE.InterleavedBufferAttribute(buffer, 4, 6));
        geometry.instanceCount = 0;
        this.noise = new THREE.DataTexture(getTerrainNoise(), NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.noise.wrapS = this.noise.wrapT = THREE.RepeatWrapping;
        this.noise.magFilter = this.noise.minFilter = THREE.LinearFilter;
        this.noise.needsUpdate = true;
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER,
            uniforms: {
                ...landPoison.uniforms, uNoise: { value: this.noise }, uLumps: { value: this.lumps }, uSolidDepth: { value: null }, uFar: { value: 1 }, uStirred: { value: this.field.texture },
                uTime: { value: 0 }, uDrift: { value: this.drift }, uThick: { value: 0 }, uSheets: { value: 0 },
            },
            transparent: true, depthWrite: false, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
            blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        const mesh = (this.mesh = new THREE.Mesh(geometry, this.material));
        // Above everything that lies on the ground, below what flies through the air.
        mesh.renderOrder = 2.6;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.raycast = () => { };
        mesh.onBeforeRender = (renderer) => this.prepare(renderer);
        ctx.root.add(mesh);
    }
    /** @param dt Match seconds @param time Seconds */
    update(dt: number, time: number): void {
        const { ctx, land, material: { uniforms }, drift } = this, { wind, weather, quality } = ctx;
        const sheets = SHEETS[quality.tier], isShown = viewFrame.isSolid && sheets > 0 && land.hot.length > 0;
        this.mesh.visible = isShown || !this.isReady;
        if (!isShown) {
            this.geometry.instanceCount = 0;
            return;
        }
        const { seen } = this;
        if (Math.abs(time - this.filledAt) >= PAUSE && (seen[0] !== land.version || seen[1] !== ctx.light.version || seen[2] !== ctx.ground.version)) {
            this.filledAt = time;
            seen[0] = land.version;
            seen[1] = ctx.light.version;
            seen[2] = ctx.ground.version;
            this.fill();
        }
        drift.x += wind.x * CREEP * dt;
        drift.y += wind.z * CREEP * dt;
        uniforms.uTime.value = time % 4096;
        uniforms.uSheets.value = sheets;
        // Rain washes it out of the air, on days with fog it is at home.
        uniforms.uThick.value = 0.6 * (weather.kind === WeatherKind.Fog ? weather.intensity : 0) - 0.7 * weather.rain;
        this.geometry.instanceCount = this.count;
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.geometry.dispose();
        this.material.dispose();
        this.noise.dispose();
        this.lumps.dispose();
        this.field.dispose();
    }
    /** Lets the holes close. @returns whether everybody in it should `stir` it now */
    close(dt: number): boolean {
        return this.field.update(dt, CLOSING, 0, 0);
    }
    private fill(): void {
        const { ctx: { ground: { width, height } }, land, buffer, taken } = this;
        this.count = 0;
        taken.fill(0);
        for (const { index } of land.hot) {
            // It thins out until the middle of the next cell.
            const rx = index % width, ry = Math.floor(index / width);
            for (let y = Math.max(0, ry - 1); y <= Math.min(height - 1, ry + 1); y++) {
                for (let x = Math.max(0, rx - 1); x <= Math.min(width - 1, rx + 1); x++) {
                    const near = x + y * width;
                    if (!taken[near] && this.count < CAPACITY - 1) {
                        taken[near] = 1;
                        this.cover(near, (x + 0.5) * TILE, (y + 0.5) * TILE);
                    }
                }
            }
        }
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, this.count * FLOATS);
        buffer.needsUpdate = true;
    }
    private cover(index: number, x: number, z: number): void {
        const { ground } = this.ctx, left = x - TILE / 2, back = z - TILE / 2;
        if (!ground.contains(index)) {
            return;
        }
        ground.corners(index, corners);
        for (let i = 0; i < 4; i++) {
            // The corner as the three cells around it have it.
            const cornerX = i < 2 ? left : left + TILE, cornerZ = i === 0 || i === 3 ? back + TILE : back, height = Math.round(corners[i]);
            let lowest = height;
            for (let other = 0; other < 4; other++) {
                const asideX = cornerX + (other & 1 ? 1 : -1), asideZ = cornerZ + (other & 2 ? 1 : -1);
                lowest = ground.indexAt(asideX, asideZ) < 0 ? lowest : Math.min(lowest, ground.mapY(asideX, asideZ));
            }
            corners[i] = height + (height - lowest > CLIFF ? 0.5 : 0);
        }
        this.put(x, z);
        const deck = ground.floorY(x, z, 1e5);
        if (deck > ground.groundY(x, z) + CLIFF) {
            corners.fill(Math.round(deck));
            this.put(x, z);
        }
    }
    /** One more cell with the heights in `corners`. */
    private put(x: number, z: number): void {
        const values = this.buffer.array as Float32Array, at = this.count++ * FLOATS, tint = this.ctx.light.tintAt(x, z);
        values[at] = x - TILE / 2;
        values[at + 1] = z - TILE / 2;
        values.set(corners, at + 2);
        values[at + 6] = (tint & 255) / 255;
        values[at + 7] = ((tint >> 8) & 255) / 255;
        values[at + 8] = ((tint >> 16) & 255) / 255;
    }
    private prepare(renderer: THREE.WebGLRenderer): void {
        const { uniforms } = this.material;
        renderer.getCurrentViewport(viewport);
        uniforms.uSolidDepth.value = viewFrame.surfaces?.uDepth.value ?? null;
        uniforms.uFar.value = viewFrame.surfaces?.uEye.value.w ?? 1;
        this.material.uniformsNeedUpdate = true;
        this.isReady = true;
    }
}
