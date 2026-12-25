import * as THREE from 'three';
const ROOM = 420;
const FLOATS = 12;
/** What a puff looks like: it takes light, it shines by itself, or it is a flash of light. */
export enum PuffKind {
    Smoke = 0,
    Flame = 1,
    Flash = 2,
}
export interface PuffPlan {
    kind: PuffKind;
    /** World units, from the middle to the edge. */
    size: number;
    /** By how much it has grown at the end. */
    growth?: number;
    seconds: number;
    /** 0xRRGGBB */
    color: number;
    /** Greatest strength, 0..1. */
    strength?: number;
}
interface Puff {
    plan: PuffPlan;
    x: number;
    y: number;
    z: number;
    /** World units per second. */
    wayX: number;
    wayY: number;
    wayZ: number;
    age: number;
    seed: number;
}
const VERTEX_SHADER = `
precision highp float;
in vec4 aPlace;
in vec4 aColor;
in vec4 aLook;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
out vec2 vAt;
flat out vec4 vColor;
flat out vec4 vLook;
flat out float vSize;
void main() {
    vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
    vAt = corner;
    vColor = aColor;
    vLook = aLook;
    vSize = aPlace.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(aPlace.xyz + (uRight * corner.x + uUp * corner.y) * aPlace.w + uBack * aPlace.w * 0.6, 1.0);
}`;
/** Balls of a few hard tones on the grid of the pixels of the models. Their rims fray as they fade. */
const FRAGMENT_SHADER = `
precision highp float;
precision highp int;
in vec2 vAt;
flat in vec4 vColor;
flat in vec4 vLook;
flat in float vSize;
uniform vec3 uLight;
layout(location = 0) out vec4 outColor;
float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float billow(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
    float grain = max(1.2, vSize / 26.0);
    vec2 cell = floor(vAt * vSize / grain);
    vec2 at = (cell + 0.5) * grain / vSize;
    float lumps = billow(at * 2.6 + vLook.y * 91.0) * 0.65 + billow(at * 6.0 + vLook.y * 37.0) * 0.35;
    float far = length(at);
    if (vLook.x > 1.5) {
        // A star: long along the axes, bright in the middle.
        float rays = max(1.0 - far * 1.25, (1.0 - far) * (1.0 - smoothstep(0.0, 0.16, min(abs(at.x), abs(at.y)))));
        float light = floor(max(0.0, rays) * vColor.a * 5.0 + 0.5) / 5.0;
        outColor = vec4(mix(vColor.rgb, vec3(1.0), light * light) * light * 1.5, 0.0);
        return;
    }
    float body = 1.0 - far - (lumps - 0.35) * 0.75;
    if (body < 1.0 - vColor.a) {
        discard;
    }
    float lit = clamp(0.5 + at.y * 0.45 + (0.5 - lumps) * 0.9, 0.0, 1.0);
    lit = floor(lit * 4.0) / 3.0;
    if (vLook.x > 0.5) {
        vec3 fire = mix(vec3(0.72, 0.13, 0.04), mix(vec3(1.0, 0.55, 0.12), vec3(1.0, 0.92, 0.55), clamp(body * 2.2 - 0.6, 0.0, 1.0)), clamp(body * 3.0, 0.0, 1.0));
        outColor = vec4(fire * 0.95, 0.55);
        return;
    }
    float veil = vLook.z;
    outColor = vec4(vColor.rgb * mix(0.55, 1.12, lit) * uLight * veil, veil);
}`;
/** Smoke, fire and the flash of guns for the models on show. Far fewer than on the battlefield, and drawn by themselves. */
export class Puffs {
    readonly mesh: THREE.Mesh;
    /** Light that falls on the smoke. */
    readonly light = new THREE.Vector3(1, 1, 1);
    private readonly puffs: Puff[] = [];
    private readonly values = new Float32Array(ROOM * FLOATS);
    private readonly buffer = new THREE.InstancedInterleavedBuffer(this.values, FLOATS, 1);
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private readonly material: THREE.RawShaderMaterial;
    /** @param axes Of the screen in the world, see `ViewRig` */
    constructor(axes: { right: THREE.Vector3; up: THREE.Vector3; back: THREE.Vector3 }) {
        const { geometry, buffer } = this;
        buffer.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        ['aPlace', 'aColor', 'aLook'].forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
        geometry.instanceCount = 0;
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER,
            uniforms: { uRight: { value: axes.right }, uUp: { value: axes.up }, uBack: { value: axes.back }, uLight: { value: this.light } },
            depthTest: true, depthWrite: false, transparent: true, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
            blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        this.mesh = new THREE.Mesh(geometry, this.material);
        this.mesh.frustumCulled = false;
    }
    get count(): number {
        return this.puffs.length;
    }
    /** @param way World units per second */
    add(plan: PuffPlan, place: THREE.Vector3, wayX = 0, wayY = 0, wayZ = 0): void {
        if (this.puffs.length < ROOM) {
            this.puffs.push({ plan, x: place.x, y: place.y, z: place.z, wayX, wayY, wayZ, age: 0, seed: Math.random() });
        }
    }
    clear(): void {
        this.puffs.length = 0;
    }
    /** @param wind World units per second */
    update(dt: number, wind: { x: number; z: number }): void {
        const { puffs, values } = this;
        let kept = 0;
        for (const puff of puffs) {
            const { kind, seconds } = puff.plan;
            puff.age += dt;
            if (puff.age >= seconds) {
                continue;
            }
            if (kind === PuffKind.Smoke) {
                // Air slows what flies out of a barrel, and the wind takes it along.
                const slowed = Math.exp(-dt * 3.4);
                puff.wayX = wind.x + (puff.wayX - wind.x) * slowed;
                puff.wayZ = wind.z + (puff.wayZ - wind.z) * slowed;
                puff.wayY = 34 + (puff.wayY - 34) * slowed;
            }
            puff.x += puff.wayX * dt;
            puff.y += puff.wayY * dt;
            puff.z += puff.wayZ * dt;
            puffs[kept++] = puff;
        }
        puffs.length = kept;
        puffs.forEach(({ plan: { kind, size, growth = 1, seconds, color, strength = 1 }, x, y, z, age, seed }, i) => {
            const share = age / seconds, at = i * FLOATS;
            const fades = kind === PuffKind.Flash ? 1 - share : Math.min(1, share * 9) * (1 - share * share);
            values.set([
                x, y, z, size * (1 + (growth - 1) * (1 - (1 - share) ** 2)),
                (color >> 16 & 255) / 255, (color >> 8 & 255) / 255, (color & 255) / 255, kind === PuffKind.Flash ? fades * strength : fades,
                kind, seed, strength * Math.min(1, (1 - share) * 1.6), 0,
            ], at);
        });
        this.geometry.instanceCount = kept;
        if (kept) {
            this.buffer.clearUpdateRanges();
            this.buffer.addUpdateRange(0, kept * FLOATS);
            this.buffer.needsUpdate = true;
        }
    }
    dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
    }
}
