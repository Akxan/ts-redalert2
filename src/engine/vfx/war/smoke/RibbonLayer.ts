import * as THREE from "three";
import { MAP_PIXELS, WeatherLayer, type LayerOptions } from "../../weather/layers/WeatherLayer";
/** One end of a piece of ribbon. Give the same object again and again. */
export interface Knot {
    /** World position. */
    x: number;
    y: number;
    z: number;
    /** Half the width as a vector in world units. */
    sideX: number;
    sideY: number;
    sideZ: number;
    /** 0 to 1, how much smoke there is. */
    density: number;
    /** 0 at the bottom, 1 where it ends. */
    lift: number;
    /** 0 to 1, light of the fire below. */
    glow: number;
    /** 0 to 1, how dark the smoke is. */
    soot: number;
    /** Movement on the screen in map pixels per second. */
    driftX: number;
    driftY: number;
}
/** What all knots of a ribbon have in common. */
export interface Strip {
    /** Its shapes stick to this place. */
    x: number;
    y: number;
    z: number;
    seed: number;
    /** 0 to 1, less while units are behind it. */
    opacity: number;
    /** Light of the map, 1 is neutral. */
    red: number;
    green: number;
    blue: number;
}
const FLOATS = 18;
/**
 * Bands that follow a path through the air or over the ground. The fragment shader gets `vMap`, `vBase` (place, seed),
 * `vFlow` (-1 to 1 across, density, lift, glow), `vDrift` (movement, soot, opacity) and `vLight`.
 */
export class RibbonLayer extends WeatherLayer {
    private data: Float32Array;
    private buffer: THREE.InterleavedBuffer;
    private index: THREE.BufferAttribute;
    private vertices = 0;
    private indices = 0;
    private hasStart = false;
    constructor(private capacity: number, options: Omit<LayerOptions, "vertexShader">) {
        super({
            ...options,
            vertexShader: `
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
in vec3 aPlace;
in vec4 aFlow;
in vec4 aDrift;
in vec3 aBase;
in vec4 aLight;
out vec2 vMap;
out vec4 vFlow;
out vec4 vDrift;
flat out vec3 vBase;
flat out vec3 vLight;
${MAP_PIXELS}
void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(aPlace, 1.0);
    vec4 base = projectionMatrix * modelViewMatrix * vec4(aBase, 1.0);
    vMap = toMapPixels(gl_Position.xy / gl_Position.w);
    vBase = vec3(toGrid(toMapPixels(base.xy / base.w)), aDrift.w);
    vFlow = aFlow;
    vDrift = vec4(aDrift.xyz, aLight.w);
    vLight = aLight.rgb;
}`,
        });
        this.data = new Float32Array(capacity * 2 * FLOATS);
        this.buffer = new THREE.InterleavedBuffer(this.data, FLOATS);
        this.buffer.setUsage(THREE.DynamicDrawUsage);
        const { geometry } = this;
        geometry.setAttribute("aPlace", new THREE.InterleavedBufferAttribute(this.buffer, 3, 0));
        geometry.setAttribute("aFlow", new THREE.InterleavedBufferAttribute(this.buffer, 4, 3));
        geometry.setAttribute("aDrift", new THREE.InterleavedBufferAttribute(this.buffer, 4, 7));
        geometry.setAttribute("aBase", new THREE.InterleavedBufferAttribute(this.buffer, 3, 11));
        geometry.setAttribute("aLight", new THREE.InterleavedBufferAttribute(this.buffer, 4, 14));
        this.index = new THREE.BufferAttribute(new Uint16Array(capacity * 6), 1);
        this.index.setUsage(THREE.DynamicDrawUsage);
        geometry.setIndex(this.index);
    }
    begin(): void {
        this.vertices = this.indices = 0;
        this.hasStart = false;
    }
    /** The next knot starts a new ribbon. */
    cut(): void {
        this.hasStart = false;
    }
    add(knot: Knot, strip: Strip): void {
        if (this.vertices >= this.capacity * 2) {
            return;
        }
        const first = this.vertices;
        for (let across = -1; across <= 1; across += 2) {
            const at = this.vertices++ * FLOATS;
            const { data } = this;
            data[at] = knot.x + knot.sideX * across;
            data[at + 1] = knot.y + knot.sideY * across;
            data[at + 2] = knot.z + knot.sideZ * across;
            data[at + 3] = across;
            data[at + 4] = knot.density;
            data[at + 5] = knot.lift;
            data[at + 6] = knot.glow;
            data[at + 7] = knot.driftX;
            data[at + 8] = knot.driftY;
            data[at + 9] = knot.soot;
            data[at + 10] = strip.seed;
            data[at + 11] = strip.x;
            data[at + 12] = strip.y;
            data[at + 13] = strip.z;
            data[at + 14] = strip.red;
            data[at + 15] = strip.green;
            data[at + 16] = strip.blue;
            data[at + 17] = strip.opacity;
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
