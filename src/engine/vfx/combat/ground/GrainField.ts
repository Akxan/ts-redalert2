import * as THREE from "three";
import { GRAVITY } from "@/engine/view3d/things/proportions";
import type { Wind } from "../../core/ParticlePool";
import { viewFrame } from "../../core/ViewFrame";
import { getHeaps } from "../../core/heaps";
import { OCTAGON, OCTAGON_INDEX, SQUARE, SQUARE_INDEX } from "../../core/outlines";
import { GRAIN_FRAGMENT_SHADER, GRAIN_NUMBERS, GRAIN_VERTEX_SHADER, GrainSort, HOLES, KINDS, SEEDS, sortOf, STRETCH_STEPS, type Grain } from "./grainShader";
/** How all grains of one sort fly and land. */
export interface GrainType {
    readonly looks: Grain;
    /** Share of its speed that the air takes per second. Never 0. */
    readonly drag: number;
    /** Share of its speed with which it hops where it lands. */
    readonly hop: number;
    /** Seconds it lies there. Water has none. */
    readonly rest: number;
    /** How many times longer than wide it gets at 500 world units per second, up to 1.8. */
    readonly stretch: number;
    /** Share of the wind that it follows. */
    readonly wind: number;
}
/** Grains that share the time after which their places are free again. */
const BLOCK = 32;
/** When only so much of the places is left, everything lies there for a shorter time. */
const CROWDED = 0.5;
const SHORTEST = 0.12;
const LEAST_SHARE = 0.11;
/** Behind smoke and fire, in front of the ground and what lies on it. */
const RENDER_ORDER = 0.4;
const MAX_RANGES = 8;
/** After so many seconds the clock starts anew as soon as nothing flies, so that its numbers stay exact. */
const LONG_AGO = 600;
const viewport = new THREE.Vector4();
/** Grains of one sort: those that hide what is behind them, or those that let it through. Each sort has its places, or the graphics card would work out all of them twice. */
class GrainStore {
    readonly mesh: THREE.Mesh;
    /** Blocks of which nobody needs anything any more are free. */
    taken = 0;
    lastEnd = 0;
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private data = new Float32Array(0);
    private buffer?: THREE.InstancedInterleavedBuffer;
    /** When the last grain of a block is gone. */
    private ends = new Float64Array(0);
    /** The next free place, at the start of a block somebody has to look for a free one. */
    private next = 0;
    /** All blocks before this one are taken. */
    private lowest = 0;
    /** Places that changed since the last frame. */
    private from = Infinity;
    private to = -1;
    constructor(uniforms: Record<string, THREE.IUniform>, sort: GrainSort, isSeen: () => boolean, private readonly prepare: (renderer: THREE.WebGLRenderer, camera: THREE.Camera) => void) {
        const isRound = sort === GrainSort.Dust;
        this.geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array(isRound ? OCTAGON : SQUARE), 2));
        this.geometry.setIndex(isRound ? OCTAGON_INDEX : SQUARE_INDEX);
        const material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: GRAIN_VERTEX_SHADER, fragmentShader: GRAIN_FRAGMENT_SHADER, uniforms, defines: { SORT: sort },
            transparent: true, depthWrite: sort === GrainSort.Solid, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
            // The canvas has to stay opaque.
            blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        const mesh = this.mesh = new THREE.Mesh(this.geometry, material);
        mesh.renderOrder = RENDER_ORDER + sort * 0.05;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.raycast = () => { };
        mesh.onBeforeRender = (renderer, _scene, camera) => {
            this.prepare(renderer, camera);
            material.uniformsNeedUpdate = true;
        };
        Object.defineProperty(mesh, "visible", { get: isSeen });
    }
    get blocks(): number {
        return this.ends.length;
    }
    resize(blocks: number): void {
        this.ends = new Float64Array(blocks);
        this.data = new Float32Array(blocks * BLOCK * GRAIN_NUMBERS);
        this.next = this.lowest = this.lastEnd = this.taken = 0;
        this.from = Infinity;
        this.to = -1;
        // A buffer cannot grow, so the old one has to go.
        this.geometry.dispose();
        this.buffer = new THREE.InstancedInterleavedBuffer(this.data, GRAIN_NUMBERS, 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
        ["aStart", "aSpeed", "aLand", "aLook"].forEach((name, i) =>
            this.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer!, 4, i * 4)));
        this.geometry.instanceCount = 0;
    }
    /** @returns Where the numbers of a new grain go, nothing if there is no place */
    begin(time: number): number | undefined {
        const { ends } = this;
        if (this.next % BLOCK === 0) {
            while (this.lowest < ends.length && ends[this.lowest] > time) {
                this.lowest++;
            }
            if (this.lowest === ends.length) {
                return undefined;
            }
            this.next = this.lowest * BLOCK;
            ends[this.lowest] = 0;
        }
        return this.next++ * GRAIN_NUMBERS;
    }
    get numbers(): Float32Array {
        return this.data;
    }
    /** @param at As `begin` has said, @param end When it is gone */
    finish(at: number, end: number): void {
        const index = at / GRAIN_NUMBERS, block = Math.floor(index / BLOCK);
        this.ends[block] = Math.max(this.ends[block], end);
        this.lastEnd = Math.max(this.lastEnd, end);
        this.from = Math.min(this.from, index);
        this.to = Math.max(this.to, index);
    }
    update(time: number): void {
        this.lowest = this.taken = 0;
        if (this.lastEnd <= time) {
            return;
        }
        let last = 0;
        for (let block = 0; block < this.ends.length; block++) {
            if (this.ends[block] > time) {
                this.taken++;
                last = block;
            }
        }
        // Few grains are always at the beginning, so little has to be drawn for them.
        this.geometry.instanceCount = (last + 1) * BLOCK;
        this.upload();
    }
    /** The clock starts anew. */
    forget(): void {
        this.lastEnd = 0;
        this.ends.fill(0);
    }
    dispose(): void {
        this.mesh.removeFromParent();
        (this.mesh.material as THREE.Material).dispose();
        this.geometry.dispose();
    }
    private upload(): void {
        const { buffer, from, to } = this;
        if (!buffer || to < from) {
            return;
        }
        // Ranges pile up while nothing is drawn.
        if (buffer.updateRanges.length >= MAX_RANGES) {
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, this.data.length);
        }
        else {
            buffer.addUpdateRange(from * GRAIN_NUMBERS, (to - from + 1) * GRAIN_NUMBERS);
        }
        buffer.needsUpdate = true;
        this.from = Infinity;
        this.to = -1;
    }
}
/**
 * Earth, stones, snow and water in the air: thousands of grains that cost nothing once they fly, because the graphics card works out where
 * they are. Only for the 3D view.
 */
export class GrainField {
    /** Seconds. */
    time = 0;
    /** Share of the places that nothing needs, a moment ago. */
    room = 1;
    private readonly uniforms: Record<string, THREE.IUniform>;
    private readonly holes = Array.from({ length: HOLES }, () => new THREE.Vector4(0, 0, 0, -1));
    private readonly stores: readonly GrainStore[];
    private nextHole = 0;
    constructor(root: THREE.Object3D, private wind: Wind) {
        this.uniforms = { uTime: { value: 0 }, uPixel: { value: 1 }, uHoles: { value: this.holes }, uSunSeen: viewFrame.uniforms.uSunSeen, uHeaps: { value: getHeaps() } };
        this.stores = [GrainSort.Solid, GrainSort.Soft, GrainSort.Dust].map((sort) => new GrainStore(this.uniforms, sort, () => viewFrame.isSolid && this.stores[sort].lastEnd > this.time, this.prepare));
        root.add(...this.stores.map(({ mesh }) => mesh));
    }
    get capacity(): number {
        return this.stores[0].blocks * BLOCK;
    }
    get isAlive(): boolean {
        return this.stores.some(({ lastEnd }) => lastEnd > this.time);
    }
    /** Share of the usual number of grains that a hit gets: fewer when many fly already. */
    get share(): number {
        return LEAST_SHARE + (1 - LEAST_SHARE) * Math.min(1, this.room / CROWDED);
    }
    /** @param capacity Grains at once. What flies is gone when it changes */
    setCapacity(capacity: number): void {
        const blocks = Math.ceil(capacity / BLOCK);
        if (blocks !== this.stores[0].blocks) {
            this.stores.forEach((store) => store.resize(blocks));
        }
    }
    /**
     * @param flight Seconds in the air
     * @param delay Seconds until it leaves
     * @param size Half its width in world units
     * @param color 0xRRGGBB
     * @param seed 0 to 1
     * @param rest Share of the usual time that it lies there
     */
    add(type: GrainType, x: number, y: number, z: number, vx: number, vy: number, vz: number, flight: number, delay: number, size: number,
        color: number, seed: number, rest: number = 1): void {
        const store = this.stores[sortOf(type.looks)], i = this.room > 0 ? store.begin(this.time) : undefined;
        if (i === undefined) {
            return;
        }
        const { wind } = this, data = store.numbers;
        const lies = type.rest * rest * (this.room > CROWDED ? 1 : SHORTEST + ((1 - SHORTEST) * this.room) / CROWDED);
        data[i] = x;
        data[i + 1] = y;
        data[i + 2] = z;
        data[i + 3] = this.time + delay;
        data[i + 4] = vx;
        data[i + 5] = vy;
        data[i + 6] = vz;
        data[i + 7] = type.drag;
        data[i + 8] = flight;
        data[i + 9] = lies;
        data[i + 10] = type.hop;
        data[i + 11] = size;
        data[i + 12] = color;
        data[i + 13] = type.looks + KINDS * (Math.floor(seed * (SEEDS - 1)) + SEEDS * Math.round(type.stretch * STRETCH_STEPS));
        data[i + 14] = wind.x * type.wind;
        data[i + 15] = wind.z * type.wind;
        store.finish(i, this.time + delay + flight + lies);
    }
    /** The ground was torn up here: what lay on it is gone. */
    clear(x: number, z: number, radius: number): void {
        this.holes[this.nextHole].set(x, z, radius, this.time);
        this.nextHole = (this.nextHole + 1) % HOLES;
    }
    update(dt: number): void {
        this.time += dt;
        this.uniforms.uTime.value = this.time;
        if (!this.isAlive) {
            this.room = 1;
            if (this.time > LONG_AGO) {
                this.time = 0;
                this.stores.forEach((store) => store.forget());
                this.holes.forEach((hole) => (hole.w = -1));
            }
        }
        let taken = 0;
        for (const store of this.stores) {
            store.update(this.time);
            taken += store.taken;
        }
        this.room = Math.max(0, 1 - taken / Math.max(1, this.stores[0].blocks));
    }
    dispose(): void {
        this.stores.forEach((store) => store.dispose());
    }
    private readonly prepare = (renderer: THREE.WebGLRenderer, camera: THREE.Camera): void => {
        renderer.getCurrentViewport(viewport);
        this.uniforms.uPixel.value = 2 / Math.max(1e-6, viewport.z * camera.projectionMatrix.elements[0]);
    };
}
/** How fast something has to leave the ground to get to a height although the air slows it down, and when it is down again. */
export interface Throw {
    speed: number;
    seconds: number;
}
const HEIGHT_STEPS = 128;
/** World units, enough for the column of a bomb. */
const HIGHEST = 2400;
const PER_ROOT = (HEIGHT_STEPS - 2) / Math.sqrt(HIGHEST);
/** Speeds and seconds for all heights, by the share of its speed that the air takes per second. */
const throws = new Map<number, Float32Array>();
/** @param out Is overwritten and returned */
export function getThrow(height: number, drag: number, out: Throw): Throw {
    let table = throws.get(drag);
    if (!table) {
        table = new Float32Array(HEIGHT_STEPS * 2);
        for (let i = 1; i < HEIGHT_STEPS; i++) {
            const speed = getSpeedFor((i / PER_ROOT) ** 2, drag);
            table[i * 2] = speed;
            table[i * 2 + 1] = getFlightSeconds(speed, 0, drag, (2 * speed) / GRAVITY);
        }
        throws.set(drag, table);
    }
    const place = Math.sqrt(Math.min(HIGHEST, height)) * PER_ROOT, step = Math.floor(place), share = place - step, i = step * 2;
    out.speed = table[i] + (table[i + 2] - table[i]) * share;
    out.seconds = table[i + 1] + (table[i + 3] - table[i + 1]) * share;
    return out;
}
/**
 * Seconds until something is down again.
 * @param fall World units from where it starts down to where it lands
 * @param drag Share of its speed that the air takes per second
 * @param guess Seconds that it would need if it landed as high as it starts
 */
export function getFlightSeconds(vy: number, fall: number, drag: number, guess: number): number {
    const steady = -GRAVITY / drag;
    // What falls deep for its height gets much faster on the way.
    let t = fall > 0 ? Math.max(guess, (vy + Math.sqrt(vy * vy + 2 * GRAVITY * fall)) / GRAVITY) : guess;
    for (let i = 0; i < 5; i++) {
        const slowed = Math.exp(-drag * t), speed = steady + (vy - steady) * slowed;
        if (speed > -20) {
            break;
        }
        const step = (fall + steady * t + ((vy - steady) * (1 - slowed)) / drag) / speed;
        t = Math.max(0.01, t - step);
        if (Math.abs(step) < 0.01) {
            break;
        }
    }
    return Math.max(0.03, t);
}
/** Speed upwards with which something gets that high although the air slows it down. */
export function getSpeedFor(height: number, drag: number): number {
    let speed = Math.sqrt(2 * GRAVITY * height) * (1 + 0.5 * drag * Math.sqrt((2 * height) / GRAVITY));
    for (let i = 0; i < 3; i++) {
        const more = 1 + (speed * drag) / GRAVITY;
        speed -= ((speed / drag - (GRAVITY / (drag * drag)) * Math.log(more) - height) * GRAVITY * more) / speed;
    }
    return speed;
}
