import * as THREE from "three";
import { createSolidMesh, skipMeasuring, SolidMaterial } from "@/engine/view3d/material/SolidMaterial";
import type { ViewUniforms } from "@/engine/view3d/pipeline/ViewUniforms";
import type { VfxContext } from "../core/VfxContext";
/** World units per second squared, a little more than in nature: what is small on the screen has to be quick. */
const GRAVITY = 760;
const FLOATS = 11;
/** Numbers of every field. */
const FIELDS = { aStart: 4, aMove: 4, aEnd: 3 };
/** Seconds after which nothing is left of a plate. */
const LONGEST = 7.5;
const CORNERS = [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1];
const SIDES = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 1, 2, 6, 1, 6, 5, 0, 4, 7, 0, 7, 3];
/** The graphics card moves them: it knows where each of them is at any time, from the place and the speed at which it came off. */
const VERTEX = `
in vec3 aCorner;
/** Place and time at which it comes off. */
in vec4 aStart;
/** Speed, and half of its length. */
in vec4 aMove;
/** Height of the ground where it falls, a number of its own 0..1, seconds until it crumbles. */
in vec3 aEnd;
uniform float uClock;
uniform vec2 uPixel3;
out vec3 vOn;
#ifndef SHADOW
/** Heat, rust, a number of its own. */
flat out vec3 vLook;
out vec3 vAt;
#endif
flat out float vGone;
flat out float vShape;
vec3 turnedAround(vec3 v, vec3 axis, float angle) {
    float s = sin(angle), c = cos(angle);
    return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
}
void main() {
    float t = uClock - aStart.w, seed = aEnd.y, g = ${GRAVITY}.0;
    vec3 size = vec3(aMove.w, max(1.0, 0.1 * aMove.w), aMove.w * (0.62 + 0.3 * fract(seed * 7.0)));
    float drop = max(0.0, aStart.y - aEnd.x - size.y);
    // It falls, bounces twice, each time lower and slower, and lies there.
    float first = (aMove.y + sqrt(aMove.y * aMove.y + 2.0 * g * drop)) / g, speed = g * first - aMove.y;
    float up = speed * 0.33, second = 2.0 * up / g, small = up * 0.36, third = 2.0 * small / g;
    float a = min(t, first), b = clamp(t - first, 0.0, second), c = clamp(t - first - second, 0.0, third);
    vec3 at = aStart.xyz;
    at.xz += aMove.xz * (a + 0.5 * b + 0.22 * c);
    at.y = t < first ? aStart.y + aMove.y * t - 0.5 * g * t * t : aEnd.x + size.y + up * b - 0.5 * g * b * b + small * c - 0.5 * g * c * c;
    // It turns ever slower until it lies flat.
    float rest = first + 0.55 * second + 0.4 * third - (a + 0.55 * b + 0.4 * c), turn = fract(seed * 13.0) * 6.2831853;
    vec3 axis = normalize(vec3(cos(turn), 0.35, sin(turn)));
    vec3 x = turnedAround(vec3(cos(turn * 2.0), 0.0, sin(turn * 2.0)), axis, rest * (7.0 + 9.0 * fract(seed * 29.0))), y = turnedAround(vec3(0.0, 1.0, 0.0), axis, rest * (7.0 + 9.0 * fract(seed * 29.0)));
    vec3 z = cross(x, y);
    // Rust eats it up from its edges.
    float gone = smoothstep(aEnd.z, aEnd.z + 1.5, t);
    size.xz = max(size.xz, vec2(uPixel3.x * 0.6));
    vec3 corner = aCorner * size;
    // Torn off a hull it is bent, no sheet of iron stays flat.
    corner.y += aCorner.x * aCorner.z * size.x * (fract(seed * 23.0) - 0.5) * 0.55;
    vec3 place = at + x * corner.x + y * corner.y + z * corner.z - vec3(0.0, gone * 3.0, 0.0);
    vOn = aCorner;
    vGone = gone;
    vShape = seed;
#ifndef SHADOW
    vLook = vec3(1.0 - smoothstep(0.0, 0.6 + 0.9 * fract(seed * 5.0), t), smoothstep(0.35 * aEnd.z, aEnd.z, t), seed);
    vAt = place;
#endif
    gl_Position = t < 0.0 || gone >= 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(place, 1.0);
}`;
const FRAGMENT = `
in vec3 vOn;
flat in float vGone;
flat in float vShape;
#ifndef SHADOW
flat in vec3 vLook;
in vec3 vAt;
#endif
float diceOf(float n) {
    return fract(sin(n * 127.1 + vShape * 311.7) * 43758.5453);
}
/** A number that changes in jumps and ramps around the plate, the same at its beginning and its end. */
float around(float turn, float steps, float other) {
    float at = turn * steps, i = floor(at);
    return mix(diceOf(i + other), diceOf(mod(i + 1.0, steps) + other), at - i);
}
void main() {
    // Broken, not cut: two of its corners are missing, its edge is torn, no two plates have the same outline.
    vec2 broken = vec2(0.62 + 0.55 * fract(vShape * 17.0), 0.55 + 0.6 * fract(vShape * 41.0));
    float turn = atan(vOn.z, vOn.x) / 6.2831853 + 0.5;
    float edge = max(max(abs(vOn.x), abs(vOn.z)), max(vOn.x * broken.x + vOn.z, vOn.z * broken.y - vOn.x)) / (1.0 - 0.42 * around(turn, 11.0, 3.0) * around(turn, 5.0, 71.0));
    if (edge > 1.0) {
        discard;
    }
    float crumb = fract(sin(dot(floor(vOn * 2.5 + 0.5), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    if (vGone > 0.0 && crumb * 0.7 + 0.45 * (1.0 - edge) < vGone) {
        discard;
    }
#ifndef SHADOW
    vec3 normal = normalize(cross(dFdx(vAt), dFdy(vAt)));
    vec3 color = mix(vec3(0.135, 0.14, 0.165), vec3(0.30, 0.31, 0.35), vLook.z * vLook.z);
    color = mix(color, vec3(0.36, 0.175, 0.085) * (0.8 + 0.4 * crumb), vLook.y * 0.92);
    // Dark red as it tears off, bright for a moment only where it held on longest; what is thin is black first.
    float torn = smoothstep(0.45, 0.9, around(turn, 7.0, 29.0)) * smoothstep(0.5, 0.95, edge);
    float heat = floor(clamp(vLook.x * (0.34 + 0.2 * crumb - 0.12 * edge) + torn * (1.9 * vLook.x - 0.6), 0.0, 1.0) * 6.0 + 0.5) / 6.0;
    color = mix(color, heat < 0.45 ? vec3(0.40, 0.045, 0.03) : heat < 0.75 ? vec3(0.86, 0.20, 0.05) : vec3(1.0, 0.58, 0.22), smoothstep(0.05, 0.45, heat));
    writeSurface(color, normal, 0.5 * (1.0 - vLook.y), heat * 0.85, 0);
#endif
}`;
/** Plates of iron that come off a hull, glow, bounce on the ground and crumble to rust. */
export class FallingPlates {
    readonly mesh: THREE.Mesh;
    private readonly material: SolidMaterial;
    private readonly geometry: THREE.InstancedBufferGeometry;
    private readonly values: Float32Array;
    private readonly buffer: THREE.InstancedInterleavedBuffer;
    private readonly clock = { value: 0 };
    private next = 0;
    private used = 0;
    private from = Infinity;
    private to = -1;
    /** When the last one is gone. */
    private end = 0;
    /** @param room Plates at the same time, new ones take the place of the oldest */
    constructor(private readonly room: number, { uPixel3 }: ViewUniforms) {
        this.material = new SolidMaterial({ vertex: VERTEX, fragment: FRAGMENT, uniforms: { uClock: this.clock, uPixel3 } });
        this.values = new Float32Array(room * FLOATS);
        this.buffer = new THREE.InstancedInterleavedBuffer(this.values, FLOATS, 1);
        this.buffer.setUsage(THREE.DynamicDrawUsage);
        const geometry = this.geometry = skipMeasuring(new THREE.InstancedBufferGeometry());
        geometry.setIndex(SIDES);
        geometry.setAttribute("aCorner", new THREE.BufferAttribute(new Float32Array(CORNERS), 3));
        let offset = 0;
        for (const [name, size] of Object.entries(FIELDS)) {
            geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, size, offset));
            offset += size;
        }
        geometry.instanceCount = 0;
        this.mesh = createSolidMesh(geometry, this.material);
        this.mesh.visible = false;
    }
    /**
     * @param size Half of its length in world units
     * @param delay Seconds until it comes off
     * @param crumbles Seconds until it falls to rust
     */
    drop({ ground }: VfxContext, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, delay: number, crumbles: number, seed: number): void {
        const { values, room } = this, start = this.clock.value + delay, at = this.next * FLOATS;
        const flight = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * Math.max(0, y - ground.floorY(x, z, y)))) / GRAVITY * 1.2;
        values[at] = x;
        values[at + 1] = y;
        values[at + 2] = z;
        values[at + 3] = start;
        values[at + 4] = vx;
        values[at + 5] = vy;
        values[at + 6] = vz;
        values[at + 7] = size;
        values[at + 8] = ground.floorY(x + vx * flight, z + vz * flight, y);
        values[at + 9] = seed;
        values[at + 10] = crumbles;
        this.from = Math.min(this.from, this.next);
        this.to = Math.max(this.to, this.next);
        this.next = (this.next + 1) % room;
        this.used = Math.max(this.used, this.next || room);
        this.end = Math.max(this.end, start + LONGEST);
    }
    update(dt: number): void {
        const { clock, buffer, geometry, mesh } = this;
        clock.value += dt;
        if (this.to >= 0) {
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(this.from * FLOATS, (this.to - this.from + 1) * FLOATS);
            buffer.needsUpdate = true;
            this.from = Infinity;
            this.to = -1;
        }
        mesh.visible = clock.value < this.end;
        geometry.instanceCount = this.used;
        if (!mesh.visible) {
            this.next = this.used = 0;
            // Small numbers stay exact.
            clock.value = this.end = 0;
        }
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.geometry.dispose();
        this.material.dispose();
    }
}
