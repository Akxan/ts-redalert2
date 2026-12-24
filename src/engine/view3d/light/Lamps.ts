import * as THREE from 'three';
import { SURFACE_INPUT } from '../material/surface.glsl';
const VERTEX_SHADER = `
precision highp float;
in vec4 aPlace;
in vec4 aLight;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec3 uRight;
uniform vec3 uUp;
flat out vec4 vPlace;
flat out vec4 vLight;
void main() {
    vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
    vPlace = aPlace;
    vLight = aLight;
    gl_Position = projectionMatrix * viewMatrix * vec4(aPlace.xyz + (uRight * corner.x + uUp * corner.y) * aPlace.w, 1.0);
}`;
/** Light on everything near the lamp that is turned to it. What is smooth or wet mirrors the lamp. */
const FRAGMENT_SHADER = `
precision highp float;
precision highp int;
precision highp sampler2D;
${SURFACE_INPUT}
flat in vec4 vPlace;
flat in vec4 vLight;
layout(location = 0) out vec4 outLight;
void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    float depth = texelFetch(uDepth, at, 0).r;
    if (depth >= 1.0) {
        discard;
    }
    vec3 way = vPlace.xyz - placeAt(gl_FragCoord.xy, depth * uEye.w);
    float far = length(way) / vPlace.w;
    if (far >= 1.0) {
        discard;
    }
    vec4 surface = texelFetch(uColor, at, 0), shape = texelFetch(uShape, at, 0);
    vec3 normal = unpackNormal(shape.xy), towards = way / max(length(way), 1.0);
    float near = (1.0 - far) * (1.0 - far) * vLight.a, facing = clamp(dot(normal, towards) * 1.1 + 0.3, 0.0, 1.0);
    float shine = pow(max(dot(normal, normalize(towards + uBack)), 0.0), 22.0) * shape.b * 0.9;
    // What shines by itself needs no lamp.
    outLight = vec4(((surface.rgb * 0.9 + 0.08) * facing + shine) * vLight.rgb * near * (1.0 - surface.a), 1.0);
}`;
const FLOATS = 8;
/** Fires, explosions, lamps and shots that light up what is around them. Filled anew for every frame. */
export class Lamps {
    readonly scene = new THREE.Scene();
    private readonly values: Float32Array;
    private readonly buffer: THREE.InstancedInterleavedBuffer;
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private readonly material: THREE.RawShaderMaterial;
    private count = 0;
    constructor(uniforms: Record<string, THREE.IUniform>, private readonly room = 192) {
        this.values = new Float32Array(room * FLOATS);
        this.buffer = new THREE.InstancedInterleavedBuffer(this.values, FLOATS, 1);
        this.buffer.setUsage(THREE.DynamicDrawUsage);
        this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
        this.geometry.setIndex([0, 1, 2, 2, 1, 3]);
        this.geometry.setAttribute('aPlace', new THREE.InterleavedBufferAttribute(this.buffer, 4, 0));
        this.geometry.setAttribute('aLight', new THREE.InterleavedBufferAttribute(this.buffer, 4, 4));
        this.geometry.instanceCount = 0;
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER, uniforms,
            depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
            blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        const mesh = new THREE.Mesh(this.geometry, this.material);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
        this.scene.matrixWorldAutoUpdate = false;
    }
    begin(): void {
        this.count = 0;
    }
    /**
     * @param reach How far the light gets, world units
     * @param color 0xRRGGBB
     * @param strength 1 = bright lamp
     */
    add(x: number, y: number, z: number, reach: number, color: number, strength: number): void {
        if (this.count < this.room && strength > 0.02) {
            const { values } = this, at = this.count++ * FLOATS;
            values[at] = x;
            values[at + 1] = y;
            values[at + 2] = z;
            values[at + 3] = reach;
            values[at + 4] = (color >> 16 & 255) / 255;
            values[at + 5] = (color >> 8 & 255) / 255;
            values[at + 6] = (color & 255) / 255;
            values[at + 7] = strength;
        }
    }
    end(): void {
        if (this.count) {
            this.buffer.clearUpdateRanges();
            this.buffer.addUpdateRange(0, this.count * FLOATS);
            this.buffer.needsUpdate = true;
        }
        this.geometry.instanceCount = this.count;
    }
    get isEmpty(): boolean {
        return this.count === 0;
    }
    dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
    }
}
