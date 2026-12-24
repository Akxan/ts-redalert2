import * as THREE from "three";
import type { ViewWindow } from "../../core/ViewWindow";
import { FIELD_SIZE } from "../FogField";
import { BlanketLayer } from "./BlanketLayer";
import { MAP_PLANE, toGlsl, type Tone, type Uniforms } from "./WeatherLayer";
/** How much less the fog covers where something stirs it. */
const THINNER = 0.7;
/** The cover changes in steps of this size: small enough for soft edges, even enough for pixel art. The 3D view has no steps. */
const COVER_STEP = 0.025;
/** What each of several slices has to cover so that all of them together cover `cover`. */
function divide(cover: number, slices: number): number {
    return 1 - Math.pow(1 - cover, 1 / slices);
}
const FRAGMENT_SHADER = `
uniform sampler2D uNoise;
uniform sampler2D uHoles;
uniform vec2 uHoleShift;
uniform vec3 uLight;
uniform vec4 uDrift;
uniform vec2 uScale;
uniform float uAmount;
uniform float uHaze;
uniform float uCover;
uniform float uStep;
in vec2 vMap;
in vec2 vTile;
in float vGather;
out vec4 fragColor;
const vec3 TONES[4] = vec3[4](TONE_LIST);
${MAP_PLANE}
void main() {
    bool isSmooth = uSolid > 0.5;
    vec2 at = toPlaneOf(floor(vMap * 0.5) * 2.0, vTile);
    vec4 lumps = texture(uNoise, at / uScale.x + uDrift.xy);
    float wide = texture(uNoise, at / uScale.y + uDrift.zw).r;
    float hole = texture(uHoles, (vTile - uHoleShift) / ${FIELD_SIZE}.0).r;
    // Lakes and valleys gather it, but one must still see what goes on there.
    float share = uAmount * (0.55 + 0.75 * (isSmooth ? min(vGather, 0.72) : vGather)) + (wide - 0.5) * 0.7 - hole * 1.7;
    float density = smoothstep(-0.05, 0.75, lumps.g - 0.9 + share);
    float cover = max(uHaze * clamp(share * 2.0, 0.0, 1.0), uCover * density);
    // Nothing that moves may get lost in it, not even in the thickest bank.
    cover *= 1.0 - min(1.0, hole * 4.0) * ${THINNER.toFixed(2)};
    cover = isSmooth ? cover : floor(cover / uStep + 0.5) * uStep;
    // Lit from the upper left, bright on top of the heaps.
    float tone = clamp(1.6 + (lumps.b - 0.5) * 1.6 + density * 1.2, 0.0, 3.0);
    vec3 color = mix(TONES[int(tone)], TONES[min(3, int(tone) + 1)], isSmooth ? fract(tone) : floor(fract(tone) * 5.0 + 0.5) * 0.2);
    fragColor = vec4(color * uLight * cover, 1.0 - cover);
}`;
export interface FogStyle {
    /** Pixels above the ground, bottom and top. What sticks out of it stays clear. */
    rise: readonly [from: number, to: number];
    /** Dark to light. */
    tones: readonly [Tone, Tone, Tone, Tone];
    /** Pixels until the heaps and the big shapes repeat. */
    scale: readonly [number, number];
    /** How much the thickest place covers. */
    cover: number;
    /** How much the thin air between the banks covers. */
    haze: number;
}
/** One bank of fog or dust. */
export class FogLayer extends BlanketLayer {
    constructor(view: ViewWindow, highest: number, private style: FogStyle, shared: Uniforms, renderOrder: number) {
        super(view, highest, style.rise, {
            fragmentShader: FRAGMENT_SHADER,
            defines: { TONE_LIST: toGlsl(style.tones) },
            uniforms: {
                ...shared,
                uDrift: { value: new THREE.Vector4() },
                uScale: { value: new THREE.Vector2(...style.scale) },
                uAmount: { value: 0 },
                uHaze: { value: style.haze },
                uCover: { value: style.cover },
                uStep: { value: COVER_STEP },
            },
            renderOrder,
        });
    }
    /**
     * @param amount Share of the ground that is covered, more in low places
     * @param driftX How far the bank has moved, in pixels seen from straight above
     * @param slices How finely its height is divided
     */
    update(amount: number, driftX: number, driftY: number, slices: number): void {
        const { uniforms, style: { scale: [heaps, shapes], cover, haze } } = this;
        uniforms.uAmount.value = amount;
        uniforms.uCover.value = divide(cover, slices);
        uniforms.uHaze.value = divide(haze, slices);
        uniforms.uStep.value = COVER_STEP / slices;
        uniforms.uDrift.value.set((-driftX / heaps) % 1, (-driftY / heaps) % 1, (-driftX * 0.6 / shapes) % 1, (-driftY * 0.6 / shapes) % 1);
        this.cover(amount > 0.01, slices);
    }
}
