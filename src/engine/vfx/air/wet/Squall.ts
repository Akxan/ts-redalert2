import { Vector4, type Texture } from "three";
import { viewFrame } from "../../core/ViewFrame";
import type { VfxContext } from "../../core/VfxContext";
import { landCovers } from "../../terrain/paint/LandCovers";
import { PACE } from "../../weather/GustFront";
/** World units per second at which wind begins to drive the water on the ground, and at which nothing holds it any more. */
const DRIVING = [420, 1350] as const;
/** The same for rain that comes in sheets. In a breeze it falls evenly. */
const TEARING = [170, 620] as const;
/** World units per second at which sheets run over the land at least. */
const SLOWEST = 1100;
/** Seconds until the ground answers to more or less wind. */
const ANSWER = 1.4;
/** World units after which all patterns that run with the wind repeat. The sizes below divide it. */
const REPEAT = 2 ** 20;
/** World units along and across the wind in which the noise repeats that the sheets are made of. */
const SHEET = [16384, 49152] as const;
const share = ([from, to]: readonly [number, number], value: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));
/** Wind that drives rain and standing water over the land: the same for the falling drops and for the ground they fall on. */
export class Squall {
    readonly uniforms = {
        /** Where the wind blows on the ground (x, z), its force on standing water, how much of the rain comes in sheets: 0 to 1. */
        uSquall: { value: new Vector4(1, 0, 0, 0) },
        /** How far the sheets have run, world units. */
        uSquallWay: { value: 0 },
        /** The noise of the ground, for layers that have another one of their own. */
        uLandNoise: { value: null as Texture | null },
    };
    private way = 0;
    update(dt: number, { wind, weather: { rain } }: VfxContext): void {
        const { uSquall: { value: squall }, uSquallWay } = this.uniforms, speed = Math.hypot(wind.x, wind.z), isShown = viewFrame.isSolid;
        const ease = 1 - Math.exp(-dt / ANSWER), { x, y } = landCovers.uniforms.uDriftWay.value;
        // The main direction of the whole match: patterns would swing around the corner of the map with one that wanders.
        squall.x = x;
        squall.y = y;
        squall.z += ((isShown ? share(DRIVING, speed) : 0) - squall.z) * ease;
        squall.w += ((isShown && this.uniforms.uLandNoise.value ? share(TEARING, speed) * Math.min(1, rain * 3) : 0) - squall.w) * ease;
        squall.z = squall.z < 0.004 ? 0 : squall.z;
        squall.w = squall.w < 0.004 ? 0 : squall.w;
        if (squall.z || squall.w) {
            this.way = (this.way + Math.max(SLOWEST, speed * PACE) * dt) % REPEAT;
            uSquallWay.value = this.way;
        }
    }
    clear(): void {
        this.uniforms.uSquall.value.set(1, 0, 0, 0);
        this.uniforms.uLandNoise.value = null;
    }
}
export const squall = new Squall();
/**
 * GLSL: `sheetAt(p)`, 1 inside of a sheet of rain that runs over the land with the wind, 0 between two of them.
 * @param noise Name of the sampler with the noise of the ground
 */
export const createSquallShader = (noise: string) => `
uniform vec4 uSquall;
uniform float uSquallWay;
float sheetAt(vec2 p) {
    vec2 q = vec2(dot(p, uSquall.xy) - uSquallWay, dot(p, vec2(-uSquall.y, uSquall.x)));
    float broad = textureLod(${noise}, q / vec2(${SHEET[0]}.0, ${SHEET[1]}.0), 0.0).r, fine = textureLod(${noise}, q / vec2(${SHEET[0] / 4}.0, ${SHEET[1] / 4}.0) + 0.37, 0.0).g;
    return smoothstep(0.34, 0.8, broad + 0.3 * (fine - 0.5));
}`;
