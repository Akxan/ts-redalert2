import * as THREE from "three";
import { Coords } from "@/game/Coords";
import type { GroundModel } from "../core/GroundModel";
import type { Uniforms } from "./layers/WeatherLayer";
import { readNoise } from "./weatherNoise";
const TILE = Coords.LEPTONS_PER_TILE;
/** What the wind carries is drawn faster than it is, or nobody would see it move on a map of this size. */
export const PACE = 3;
/** World units per second a gust travels at least, a breeze would need minutes to cross the map. */
const SLOWEST = 1000;
/** Tiles of gusts that are remembered, longer than the way across the largest map. All lengths below divide it. */
const REACH = 512;
const SAMPLES = 1024;
const SAMPLES_PER_TILE = SAMPLES / REACH;
/**
 * Tiles until the line of a front repeats, along the wind and across it, and how far it bends to both sides.
 * Much shorter ones would fold it, and a place would feel the same gust several times.
 */
const BEND = [512, 320] as const;
const BEND_DEPTH = 9;
/** Tiles until the stronger and the weaker places of a front repeat. */
const PATCH = [256, 160] as const;
const PATCH_RANGE = [0.45, 1.25] as const;
/** Free way between the edge of the map and the place where gusts come in. */
const MARGIN = BEND_DEPTH + 2;
/**
 * `gustAt(tile)`, 0 to 1: the same fronts for the graphics card. Needs `uNoise`.
 * `uGustWay` is the direction of the fronts, the place where they come in and how far they have come, in tiles.
 */
export const GUST_FRONTS = `
uniform sampler2D uGusts;
uniform vec4 uGustWay;
float gustAt(vec2 tile) {
    float across = dot(tile, vec2(-uGustWay.y, uGustWay.x));
    float way = uGustWay.w - dot(tile, uGustWay.xy) + uGustWay.z;
    float bend = textureLod(uNoise, vec2(way / ${BEND[0]}.0, across / ${BEND[1]}.0), 0.0).r;
    float patch2 = textureLod(uNoise, vec2(way / ${PATCH[0]}.0, across / ${PATCH[1]}.0 + 0.5), 0.0).r;
    float gust = textureLod(uGusts, vec2((way - (bend - 0.5) * ${(BEND_DEPTH * 2).toFixed(1)}) / ${REACH}.0, 0.5), 0.0).r;
    return min(1.0, gust * mix(${PATCH_RANGE[0].toFixed(2)}, ${PATCH_RANGE[1].toFixed(2)}, patch2));
}`;
/**
 * Gusts travel over the map with the wind, so that one sees them coming: grass, water
 * and dust answer one after the other along their way.
 */
export class GustFront {
    readonly uniforms: Uniforms;
    /** Strength of the gusts in the order in which they came in, a ring. */
    private samples = new Uint8Array(SAMPLES);
    private texture: THREE.DataTexture;
    private way = new THREE.Vector4();
    private written = 0;
    /** @param direction Radians, where the wind blows during the whole match */
    constructor(ground: GroundModel, private noise: Uint8Array, readonly direction: number) {
        const { way } = this;
        way.x = Math.cos(direction);
        way.y = Math.sin(direction);
        way.z = Math.min(0, ground.width * way.x) + Math.min(0, ground.height * way.y) - MARGIN;
        this.texture = new THREE.DataTexture(this.samples, SAMPLES, 1, THREE.RedFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        this.texture.wrapS = THREE.RepeatWrapping;
        this.texture.colorSpace = THREE.NoColorSpace;
        this.uniforms = { uGusts: { value: this.texture }, uGustWay: { value: way } };
    }
    /**
     * @param gust 0 to 1, how strong it blows right now where the wind comes from
     * @param speed World units per second
     */
    update(seconds: number, gust: number, speed: number): void {
        if (seconds <= 0) {
            return;
        }
        const { way, samples } = this;
        way.w += (Math.max(SLOWEST, speed * PACE) * seconds) / TILE;
        const last = Math.floor(way.w * SAMPLES_PER_TILE) + 1;
        for (let i = Math.max(this.written, last - SAMPLES); i <= last; i++) {
            samples[i % SAMPLES] = Math.round(gust * 255);
        }
        this.written = last;
        if (way.w >= REACH) {
            way.w -= REACH;
            this.written -= SAMPLES;
        }
        this.texture.needsUpdate = true;
    }
    /** 0 to 1, how far a gust has built up at this place. */
    at(x: number, z: number): number {
        const { way, noise, samples } = this;
        const across = (z * way.x - x * way.y) / TILE;
        const far = way.w - (x * way.x + z * way.y) / TILE + way.z;
        const bend = readNoise(noise, far / BEND[0], across / BEND[1]);
        const patch = readNoise(noise, far / PATCH[0], across / PATCH[1] + 0.5);
        const at = (far - (bend - 0.5) * BEND_DEPTH * 2) * SAMPLES_PER_TILE - 0.5;
        const index = Math.floor(at);
        const gust = samples[index & (SAMPLES - 1)] + (samples[(index + 1) & (SAMPLES - 1)] - samples[index & (SAMPLES - 1)]) * (at - index);
        return Math.min(1, (gust / 255) * (PATCH_RANGE[0] + (PATCH_RANGE[1] - PATCH_RANGE[0]) * patch));
    }
    dispose(): void {
        this.texture.dispose();
    }
}
