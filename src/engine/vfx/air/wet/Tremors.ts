import { Vector4 } from "three";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
/** Places from which the ground trembles at the same time. */
const PLACES = 4;
/** World units up to which a tank of the heft 1 is felt at full speed, and an explosion of the power 1. Its pressure reaches the water much later. */
const ROLLING = 620;
const BURST = 1500;
/** World units per second of a vehicle that shakes the ground as much as it can, and heft below which it does not. */
const FULL_SPEED = 450;
const LIGHT = 0.6;
/** Seconds in which it calms down: behind a tank, and after an explosion. */
const ROLL_SECONDS = 0.3;
const BURST_SECONDS = 0.75;
/** Two reports from within this distance are the same thing. */
const SAME = 260;
const FAINT = 0.02;
interface Tremor {
    x: number;
    z: number;
    reach: number;
    strength: number;
    seconds: number;
}
/** The ground trembles below heavy tracks and with explosions far away. One sees it first in the puddles: rings run from their banks to the middle. */
export class Tremors {
    readonly uniforms = {
        /** Place, reach and strength. */
        uTremors: { value: Array.from({ length: PLACES }, () => new Vector4()) },
        uTremorCount: { value: 0 },
    };
    private readonly places: Tremor[] = Array.from({ length: PLACES }, () => ({ x: 0, z: 0, reach: 1, strength: 0, seconds: 1 }));
    listen({ signals }: VfxContext): void {
        signals.roll.on(({ x, z, way, heft, speed }) => {
            if (way === "tracks" && heft > LIGHT) {
                this.shake(x, z, ROLLING * heft, Math.min(1, heft * 0.8) * Math.min(1, speed / FULL_SPEED), ROLL_SECONDS);
            }
        });
        signals.blast.on(({ x, z, power, kind }) => {
            if (kind !== "electric" && kind !== "toxic") {
                this.shake(x, z, BURST * Math.sqrt(power), Math.min(1, 0.5 + 0.5 * power), BURST_SECONDS * Math.min(3, Math.sqrt(Math.max(1, power))));
            }
        });
        signals.shock.on(({ x, z, strength }) => this.shake(x, z, BURST * 0.6 * strength, Math.min(1, strength), ROLL_SECONDS));
    }
    update(dt: number): void {
        const { places, uniforms: { uTremors, uTremorCount } } = this;
        let count = 0;
        for (const place of places) {
            if (place.strength > 0) {
                place.strength *= Math.exp(-dt / place.seconds);
                place.strength = place.strength < FAINT ? 0 : place.strength;
                uTremors.value[count++].set(place.x, place.z, place.reach, place.strength);
            }
        }
        uTremorCount.value = viewFrame.isSolid ? count : 0;
    }
    clear(): void {
        this.uniforms.uTremorCount.value = 0;
        for (const place of this.places) {
            place.strength = 0;
        }
    }
    private shake(x: number, z: number, reach: number, strength: number, seconds: number): void {
        let weakest = this.places[0];
        for (const place of this.places) {
            if (place.strength > 0 && Math.abs(place.x - x) + Math.abs(place.z - z) < SAME) {
                weakest = place;
                break;
            }
            weakest = place.strength < weakest.strength ? place : weakest;
        }
        if (weakest.strength <= strength) {
            weakest.x = x;
            weakest.z = z;
            weakest.reach = reach;
            weakest.strength = strength;
            weakest.seconds = seconds;
        }
    }
}
/** One battlefield at a time, so one ground. */
export const tremors = new Tremors();
/** GLSL: `tremorAt(p, depth)`, rings that run from the bank of a puddle to its middle as long as the ground trembles, -1..1. Expects `uTime`. */
export const TREMORS = `
uniform vec4 uTremors[${PLACES}];
uniform int uTremorCount;
float tremorAt(vec2 p, float depth) {
    float force = 0.0;
    for (int i = 0; i < uTremorCount && i < ${PLACES}; i++) {
        force += uTremors[i].w * smoothstep(uTremors[i].z, 0.0, distance(p, uTremors[i].xy));
    }
    return min(1.0, force) * smoothstep(0.0, 0.8, depth) * sin(sqrt(max(depth, 0.0)) * 9.0 - uTime * 56.5486678);
}`;
