import * as THREE from "three";
import { skipMeasuring } from "@/engine/view3d/material/SolidMaterial";
import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
import type { viewFrame } from "../core/ViewFrame";
import { AIR_NOISE } from "../glow/glowShader";
/** Behind the bolts, which light it up. */
const RENDER_ORDER = 44;
/** World units per second, and how far a drop is seen as a streak. */
const FALL = 5200;
const STREAK = 150;
type Stage = NonNullable<typeof viewFrame.stage>;
type Surfaces = NonNullable<typeof viewFrame.surfaces>;
const VERTEX = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec4 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
uniform vec3 uFrame;
/** Middle on the ground, and radius. */
uniform vec4 uField;
/** Height that it falls from, seconds, wind along x and z in units per second. */
uniform vec4 uFall;
in vec2 aCorner;
/** Four random numbers for each drop. */
in vec4 aDrop;
out float vDeep;
out float vAlong;
flat out float vSeed;
void main() {
    // Denser in the middle than at the edge. Every time it falls it comes down somewhere else.
    float fall = aDrop.x + uFall.y * ${FALL}.0 * (0.85 + 0.3 * aDrop.y) / uFall.x, round3 = floor(fall), way = fall - round3;
    float angle = (aDrop.z + fract(round3 * 0.618)) * 6.2832, far = sqrt(fract(aDrop.w + round3 * 0.377)) * uField.w;
    vec3 slant = vec3(uFall.z, 0.0, uFall.w) * (uFall.x / ${FALL}.0), down = normalize(vec3(uFall.z, -${FALL}.0, uFall.w));
    vec3 place = uField.xyz + vec3(cos(angle) * far, uFall.x * (1.0 - way), sin(angle) * far) + slant * (way - 1.0);
    place += down * (aCorner.x - 1.0) * ${STREAK}.0 * (0.6 + 0.6 * aDrop.y);
    vec2 along = vec2(dot(down, uRight), dot(down, uUp));
    vec2 side = normalize(vec2(-along.y, along.x)) * aCorner.y * uFrame.z * 0.55;
    vDeep = -dot(place - uEye.xyz, uBack);
    vAlong = aCorner.x;
    vSeed = aDrop.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(place + uRight * side.x + uUp * side.y, 1.0);
}`;
const FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2D;
${SURFACE_INPUT}
/** How bright the drops are, and how much a bolt lights them up. */
uniform vec2 uShine;
in float vDeep;
in float vAlong;
flat in float vSeed;
out vec4 outColor;
${AIR_NOISE}
void main() {
    if (distanceAt(ivec2(gl_FragCoord.xy)) < vDeep || vAlong * (0.55 + 0.45 * vSeed) < grainAt(gl_FragCoord.xy) * 0.8) {
        discard;
    }
    float light = uShine.x * (0.5 + 0.5 * vSeed);
    outColor = vec4(vec3(0.5, 0.6, 0.72) * light + vec3(0.7, 0.85, 1.0) * uShine.y, light * 0.55);
}`;
/** Rain that falls out of one cloud, and nowhere else. The card moves it, nothing is uploaded. */
export class Downpour {
    private readonly mesh: THREE.Mesh;
    private readonly geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
    private readonly material: THREE.RawShaderMaterial;
    private readonly field = new THREE.Vector4();
    private readonly fall = new THREE.Vector4();
    private readonly shine = new THREE.Vector2();
    constructor({ late }: Stage, surfaces: Surfaces, private readonly drops: number) {
        const { geometry } = this, seeds = new Float32Array(drops * 4);
        for (let i = 0; i < seeds.length; i++) {
            seeds[i] = (Math.sin(i * 78.233 + 0.5) * 43758.5453) % 1;
            seeds[i] += seeds[i] < 0 ? 1 : 0;
        }
        geometry.setAttribute("aCorner", new THREE.BufferAttribute(new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), 2));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        geometry.setAttribute("aDrop", new THREE.InstancedBufferAttribute(seeds, 4));
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT,
            uniforms: { ...surfaces, uField: { value: this.field }, uFall: { value: this.fall }, uShine: { value: this.shine } },
            depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
            blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        const mesh = this.mesh = new THREE.Mesh(geometry, this.material);
        mesh.renderOrder = RENDER_ORDER;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
        mesh.raycast = () => { };
        late.add(mesh);
    }
    /** @param strength 0..1, how many drops fall @param flash 0..1, light of a bolt in them */
    show(x: number, y: number, z: number, radius: number, height: number, seconds: number, windX: number, windZ: number, strength: number, flash: number): void {
        const count = Math.round(this.drops * Math.min(1, strength));
        this.mesh.visible = count > 0;
        this.geometry.instanceCount = count;
        this.field.set(x, y, z, radius);
        // The seconds start again before the numbers on the card get coarse.
        this.fall.set(height, seconds % 600, windX, windZ);
        this.shine.set(0.55, flash);
    }
    hide(): void {
        this.mesh.visible = false;
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.geometry.dispose();
        this.material.dispose();
    }
}
