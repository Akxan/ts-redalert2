import * as THREE from "three";
import { QuadLayer } from "../../weather/layers/WeatherLayer";
import { KNOTS, LIFE, type Plume } from "./Plume";
/** Way of a shadow on the map for every unit of height, away from the sun of the battlefield. */
const SUN_X = 0.426;
const SUN_Z = -0.956;
/** Every second knot of a plume throws a round shadow, and between them the smoke is just as thick. */
const DISCS = Math.ceil(KNOTS / 2);
/** Texels of a plume: the box around it, its height, then the discs. */
const TEXELS = DISCS + 2;
/** Steps of the soft edge. */
const STEPS = 6;
const VERTEX_SHADER = `
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform highp sampler2D uDiscs;
in vec2 corner;
out vec2 vPlace;
flat out int vRow;
void main() {
    vRow = gl_InstanceID;
    vec4 box = texelFetch(uDiscs, ivec2(0, vRow), 0);
    vPlace = mix(box.xy, box.zw, corner);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vPlace.x, texelFetch(uDiscs, ivec2(1, vRow), 0).x, vPlace.y, 1.0);
}`;
const FRAGMENT_SHADER = `
uniform highp sampler2D uDiscs;
uniform sampler2D uLumps;
uniform float uSolid;
in vec2 vPlace;
flat in int vRow;
out vec4 fragColor;
void main() {
    float shade = 0.0;
    vec4 last = texelFetch(uDiscs, ivec2(2, vRow), 0);
    for (int i = 1; i < ${DISCS}; i++) {
        vec4 next = texelFetch(uDiscs, ivec2(i + 2, vRow), 0);
        vec2 way = next.xy - last.xy;
        vec4 disc = mix(last, next, clamp(dot(vPlace - last.xy, way) / max(1.0, dot(way, way)), 0.0, 1.0));
        vec2 away = (vPlace - disc.xy) / disc.z;
        shade = max(shade, (1.0 - dot(away, away)) * disc.w);
        last = next;
    }
    shade += (texture(uLumps, vPlace / 2600.0).b - 0.5) * 0.3 * min(1.0, shade * 4.0);
    shade = clamp(shade * 1.5, 0.0, 1.0);
    shade = uSolid > 0.5 ? shade * shade * (3.0 - 2.0 * shade) : floor(shade * ${STEPS}.0 + 0.4) / ${STEPS}.0;
    if (shade <= 0.0) {
        discard;
    }
    fragColor = vec4(vec3(0.02, 0.015, 0.05) * shade, 1.0 - shade * 0.34);
}`;
/** Soft shadows of the smoke on the ground. */
export class SmokeShade extends QuadLayer {
    private data: Float32Array;
    private texture: THREE.DataTexture;
    private rows = 0;
    constructor(private capacity: number, lumps: THREE.IUniform, renderOrder: number) {
        const data = new Float32Array(TEXELS * capacity * 4);
        const texture = new THREE.DataTexture(data, TEXELS, capacity, THREE.RGBAFormat, THREE.FloatType);
        super({
            vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER, renderOrder, depthTest: false,
            uniforms: { uDiscs: { value: texture }, uLumps: lumps },
        });
        this.data = data;
        this.texture = texture;
    }
    begin(): void {
        this.rows = 0;
    }
    /** @param floor Height of the ground at the foot of the plume */
    add(plume: Plume, floor: number): void {
        if (this.rows >= this.capacity) {
            return;
        }
        const { data } = this;
        const start = this.rows++ * TEXELS * 4;
        let left = Infinity;
        let right = -Infinity;
        let top = Infinity;
        let bottom = -Infinity;
        for (let i = 0; i < DISCS; i++) {
            const at = start + (i + 2) * 4;
            const knot = i * 2;
            if (knot >= plume.count) {
                data.copyWithin(at, at - 4, at - 1);
                data[at + 3] = 0;
                continue;
            }
            const height = Math.max(0, plume.y[knot] - floor);
            const x = plume.x[knot] + height * SUN_X;
            const z = plume.z[knot] + height * SUN_Z;
            const radius = plume.getRadius(knot) * 1.5;
            data[at] = x;
            data[at + 1] = z;
            data[at + 2] = radius;
            data[at + 3] = plume.density[knot] * plume.opacity * (1 - (0.75 * plume.age[knot]) / LIFE);
            left = Math.min(left, x - radius);
            right = Math.max(right, x + radius);
            top = Math.min(top, z - radius);
            bottom = Math.max(bottom, z + radius);
        }
        data[start] = left;
        data[start + 1] = top;
        data[start + 2] = right;
        data[start + 3] = bottom;
        data[start + 4] = floor + 3;
    }
    end(): void {
        this.show(this.rows);
        this.texture.needsUpdate = this.rows > 0;
    }
    dispose(): void {
        super.dispose();
        this.texture.dispose();
    }
}
