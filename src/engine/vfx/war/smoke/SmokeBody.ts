import * as THREE from "three";
import { BILLOWS } from "../../core/cloudShader";
import { getHeaps, HIGHEST_HEAP } from "../../core/heaps";
import { PIXEL_IN_WORLD } from "../../core/SpriteBatch";
import { viewFrame } from "../../core/ViewFrame";
import { WeatherLayer } from "../../weather/layers/WeatherLayer";
/** Lumps from the middle of a column to its edge. They grow with it, because eddies join to larger ones on their way up. */
const LUMPS = 1.7;
/** The band is so much wider than the smoke, for lumps that stick out. */
const MARGIN = 1.4;
const LEAST_DENSITY = 0.01;
/** Slowest pace of the smoke that counts for the length of its lumps, world units per second. */
const LEAST_PACE = 14;
/** One end of a piece of a column. Give the same object again and again. */
export interface SmokeKnot {
    x: number; y: number; z: number;
    /** Half the width as a vector in world units, across the line of sight. */
    sideX: number; sideY: number; sideZ: number;
    /** The same direction on the screen with the length 1: right and up. */
    right: number; up: number;
    /** Half the width in world units, and how fast the smoke passes here. */
    radius: number; pace: number;
    /** When this smoke left the fire, in seconds: its lumps stick to it. */
    born: number;
    /** All 0 to 1: how much smoke there is, its age, the light of the fire below it, and how black it is. */
    density: number; age: number; glow: number; soot: number;
}
/** What a whole column has in common: the light on it, 1 = neutral, and how much of it is seen. */
export interface SmokeLight { seed: number; opacity: number; red: number; green: number; blue: number }
const VERTEX_SHADER = `
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
in vec3 aPlace;
/** Across -1..1 and beyond, when it left the fire, lumps per second as a power of two, half the width in world units. */
in vec4 aAlong;
/** Density, age, light of the fire, soot. */
in vec4 aBody;
in vec4 aLight;
/** Direction of its side on the screen, number of its own. */
in vec3 aSide;
out vec4 vAlong;
out vec4 vBody;
out vec3 vSide;
out float vDistance;
flat out vec4 vLight;
void main() {
    vec4 view = modelViewMatrix * vec4(aPlace, 1.0);
    gl_Position = projectionMatrix * view;
    vDistance = -view.z;
    vAlong = aAlong;
    vBody = aBody;
    vSide = aSide;
    vLight = aLight;
}`;
const FRAGMENT_SHADER = `
/** Distance of the solid things of the 3D view, 1 = uFar world units. */
uniform highp sampler2D uSolidDepth;
uniform float uFar;
/** Direction to the sun as the viewer sees it: right, up, towards the viewer. */
uniform vec3 uSunSeen;
uniform float uTime;
uniform float uPixel;
in vec4 vAlong;
in vec4 vBody;
in vec3 vSide;
in float vDistance;
flat in vec4 vLight;
out vec4 fragColor;
${BILLOWS}
/** Lumps of one size. Those of the next size are others. */
vec3 heapsOf(vec2 at, float size, float seed, float lod) {
    vec2 p = vec2(at.x * ${LUMPS} + seed * 61.0 + size * 7.3, at.y * exp2(size) + at.x * at.x * 0.55 + seed * 37.0);
    // It turns over while it rises.
    p += vec2(sin(p.y * 0.9 + uTime * 0.7) + 0.6 * sin(p.y * 0.37 + 2.0), cos(p.x * 1.1 - uTime * 0.5)) * 0.24;
    vec3 heap = heapsAt(p, lod), fine = slopes(p * 9.0 + 5.0);
    return heap + vec3((fine.x - 0.5) * 0.16, fine.yz * 0.55);
}
void main() {
    float across = vAlong.x, density = vBody.x, age = vBody.y, soot = vBody.w, rounded = 1.0 - across * across;
    float size = floor(vAlong.z), next = smoothstep(0.15, 0.85, vAlong.z - size);
    vec2 at = vec2(across, -vAlong.y);
    // It comes apart where there is little of it, and not at an even edge.
    float torn = mix(0.95, 1.7, max(age * age, 1.0 - density)), even = rounded * 1.1 - (1.0 - density) + 0.1;
    if (even + ${(HIGHEST_HEAP + 0.08 - 0.38).toFixed(2)} * torn <= 0.0) {
        discard;
    }
    // Most of it is of one size only.
    float lod = heapLevel(vAlong.w * uPixel * ${(1 / PIXEL_IN_WORLD / LUMPS).toFixed(5)});
    vec3 heap = next < 1.0 ? heapsOf(at, size, vSide.z, lod) : vec3(0.0);
    heap = next > 0.0 ? mix(heap, heapsOf(at, size + 1.0, vSide.z, lod), next) : heap;
    float thick = even + (heap.x - 0.38) * torn;
    if (thick <= 0.0) {
        discard;
    }
    float cover = (1.0 - exp(-thick * thick * mix(1.5, 5.0, soot))) * smoothstep(0.0, 0.25, density);
    vec2 rise = vec2(-vSide.y, vSide.x);
    vec3 normal = normalize(vec3(vSide.xy * across * 0.95 - (vSide.xy * heap.y + rise * heap.z) * 0.26, sqrt(max(rounded, 0.0)) * 0.75 + 0.22));
    // The sun gets deep into thin smoke, and not into the creases of thick one.
    float sun = smoothstep(-0.55, 0.95, dot(normal, uSunSeen)) * mix(0.55, 1.0, smoothstep(0.12, 0.62, heap.x));
    float lit = mix(sun, 0.62, 0.45 * (1.0 - cover));
    vec3 color = mix(mix(vec3(0.27, 0.262, 0.26), vec3(0.036, 0.032, 0.032), soot), mix(vec3(0.74, 0.72, 0.69), vec3(0.34, 0.317, 0.298), soot), lit) * vLight.rgb;
    // Close to the fire the lumps are lit from below, and flames show in the creases.
    float below = max(0.0, 0.25 - dot(normal.xy, rise)) * smoothstep(0.13, 0.0, age), inside = pow(1.0 - clamp(heap.x, 0.0, 1.0), 5.0) * smoothstep(0.07, 0.0, age);
    color += vec3(1.0, 0.4, 0.1) * vBody.z * (below * 0.26 + inside * 1.1);
    float room = smoothstep(0.0, 1.0, (texelFetch(uSolidDepth, ivec2(gl_FragCoord.xy), 0).r * uFar - vDistance) / max(vAlong.w * 0.7, 10.0));
    float alpha = cover * vLight.a * room;
    fragColor = vec4(color * alpha, 1.0 - alpha);
}`;
const PARTS: readonly (readonly [name: string, size: number])[] = [["aPlace", 3], ["aAlong", 4], ["aBody", 4], ["aLight", 4], ["aSide", 3]];
const FLOATS = 18;
/** The smoke of the 3D view: bands that follow a column on its way through the air, always turned to the viewer, and shaded like round clouds. */
export class SmokeBody extends WeatherLayer {
    private readonly data: Float32Array;
    private readonly buffer: THREE.InterleavedBuffer;
    private readonly index: THREE.BufferAttribute;
    private vertices = 0;
    private indices = 0;
    private hasStart = false;
    private isBare = false;
    constructor(private readonly capacity: number, uTime: THREE.IUniform<number>, renderOrder: number) {
        super({ vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER, uniforms: { uTime, uSolidDepth: { value: null }, uFar: { value: 1 }, uHeaps: { value: getHeaps() } }, renderOrder });
        this.data = new Float32Array(capacity * 2 * FLOATS);
        this.buffer = new THREE.InterleavedBuffer(this.data, FLOATS).setUsage(THREE.DynamicDrawUsage);
        let from = 0;
        for (const [name, size] of PARTS) {
            this.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, size, from));
            from += size;
        }
        this.index = new THREE.BufferAttribute(new Uint16Array(capacity * 6), 1).setUsage(THREE.DynamicDrawUsage);
        this.geometry.setIndex(this.index);
        const { mesh, uniforms } = this, prepare = mesh.onBeforeRender;
        mesh.onBeforeRender = (...args) => {
            uniforms.uSolidDepth.value = viewFrame.surfaces?.uDepth.value ?? null;
            uniforms.uFar.value = viewFrame.surfaces?.uEye.value.w ?? 1;
            prepare.apply(mesh, args);
        };
    }
    begin(): void {
        this.vertices = this.indices = 0;
        this.hasStart = false;
    }
    /** The next knot starts a new column. */
    cut(): void {
        this.hasStart = false;
    }
    add(knot: Readonly<SmokeKnot>, light: Readonly<SmokeLight>): void {
        if (this.vertices >= this.capacity * 2) {
            return;
        }
        const isBare = knot.density < LEAST_DENSITY;
        // Between two places without smoke there is nothing to draw.
        this.hasStart &&= !(isBare && this.isBare);
        this.isBare = isBare;
        const { data } = this, first = this.vertices, stretch = Math.log2((LUMPS * Math.max(LEAST_PACE, knot.pace)) / knot.radius);
        for (let across = -MARGIN; across <= MARGIN; across += 2 * MARGIN) {
            const at = this.vertices++ * FLOATS;
            data[at] = knot.x + knot.sideX * across;
            data[at + 1] = knot.y + knot.sideY * across;
            data[at + 2] = knot.z + knot.sideZ * across;
            data[at + 3] = across;
            data[at + 4] = knot.born;
            data[at + 5] = stretch;
            data[at + 6] = knot.radius;
            data[at + 7] = knot.density;
            data[at + 8] = knot.age;
            data[at + 9] = knot.glow;
            data[at + 10] = knot.soot;
            data[at + 11] = light.red;
            data[at + 12] = light.green;
            data[at + 13] = light.blue;
            data[at + 14] = light.opacity;
            data[at + 15] = knot.right;
            data[at + 16] = knot.up;
            data[at + 17] = light.seed;
        }
        if (this.hasStart) {
            const { array } = this.index;
            array[this.indices] = first - 2;
            array[this.indices + 1] = array[this.indices + 4] = first - 1;
            array[this.indices + 2] = array[this.indices + 3] = first;
            array[this.indices + 5] = first + 1;
            this.indices += 6;
        }
        this.hasStart = true;
    }
    end(): void {
        const { geometry, buffer, index } = this;
        geometry.setDrawRange(0, this.indices);
        this.show(this.indices ? 1 : 0);
        buffer.clearUpdateRanges();
        index.clearUpdateRanges();
        if (this.indices) {
            buffer.addUpdateRange(0, this.vertices * FLOATS);
            buffer.needsUpdate = true;
            index.addUpdateRange(0, this.indices);
            index.needsUpdate = true;
        }
    }
}
