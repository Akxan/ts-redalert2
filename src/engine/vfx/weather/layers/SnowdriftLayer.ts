import * as THREE from "three";
import { Surface } from "../../core/GroundModel";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { landCovers } from "../../terrain/paint/LandCovers";
import { toGroundAxis } from "../places";
import { GroundLayer } from "./GroundLayer";
import type { Uniforms } from "./WeatherLayer";
/** Pixels from one wave of snow to the next. */
const WAVE = 118;
const FRAGMENT_SHADER = `
uniform float uDrift;
uniform float uSnow;
uniform vec2 uAxis;
void main() {
    locate();
    if (isPit) {
        discard;
    }
    // Seen from straight above, x along the wind.
    vec2 plane = vec2(tile.x - tile.y, tile.x + tile.y) * 30.0;
    vec2 at = vec2(dot(plane, uAxis), dot(plane, vec2(-uAxis.y, uAxis.x)));
    float rough = grain() - 0.5;
    vec4 broad = textureLod(uNoise, at / vec2(1500.0, 1150.0), 0.0);
    if (surface == ${Surface.Hard}) {
        // The wind keeps parts of the road clean, their ends are drawn out along its way.
        float swept = textureLod(uNoise, at / vec2(620.0, 260.0), 0.0).r * 0.62 + textureLod(uNoise, at / vec2(520.0, 120.0) + 0.3, 0.0).a * 0.3 + rough * 0.08;
        float bare = (swept - 0.92 + uDrift * 0.42) * 9.0;
        if (bare < 0.0 || uSnow < 0.3) {
            discard;
        }
        lay(vec3(0.17, 0.18, 0.2) * vLight, bare > 1.2 ? 0.72 : bare > 0.5 ? 0.5 : 0.24);
        return;
    }
    if (surface != ${Surface.Snow} && uSnow < 0.45) {
        discard;
    }
    // The wind finds waves to build only where one cover lies.
    float closed = surface == ${Surface.Snow} ? 1.0 : smoothstep(0.6, 0.95, uSnow);
    float bend = textureLod(uNoise, at / vec2(1900.0, 780.0), 0.0).r + textureLod(uNoise, at / vec2(900.0, 330.0) + 0.4, 0.0).r * 0.35;
    float phase = fract(at.x / ${WAVE}.0 + bend * 4.6);
    float number = floor(at.x / ${WAVE}.0 + bend * 4.6);
    // Every wave is higher in some places and runs out in others.
    float height = textureLod(uNoise, vec2(at.y / 330.0 + number * 0.37, number * 0.17), 0.0).r * 1.9 - 1.0 + uDrift * 0.74 + rough * 0.05;
    if (height < 0.16) {
        discard;
    }
    height = min(1.0, height);
    float crest = 0.7 + rough * 0.03;
    if (phase > crest) {
        // It falls off softly behind the crest, blue in its own shadow.
        float fall = (phase - crest) / (0.09 + 0.2 * height) + rough * 0.24;
        if (fall > 1.0) {
            discard;
        }
        float dark = uSolid > 0.5 ? 0.32 * (1.0 - fall) * closed : fall < 0.42 ? 0.34 : fall < 0.72 ? 0.22 : 0.1;
        lay(vec3(0.52, 0.64, 0.79) * vLight, dark * min(1.0, height * 1.5));
    }
    else {
        float rise = (phase - 0.2) / (crest - 0.2) + rough * 0.2;
        // Small ripples on the slope that looks into the wind.
        float ripple = fract(at.x / 10.0 + bend * 20.0 + textureLod(uNoise, at / 260.0, 0.0).r * 2.0);
        float light = step(0.45, rise) * 0.16 + step(0.72, rise) * 0.18 + step(0.93, rise) * 0.3 + step(0.8, ripple) * step(0.35, height) * 0.13;
        if (uSolid > 0.5) {
            light = closed * (0.5 * smoothstep(0.25, 1.0, rise) + 0.1 * smoothstep(0.6, 0.95, ripple) * smoothstep(0.25, 0.5, height));
        }
        if (light < 0.01) {
            discard;
        }
        lay(vec3(0.98, 0.995, 1.0) * vLight, light * height);
    }
}`;
/** Snow that the wind has piled up: waves over open ground, and roads that it sweeps bare. The land of the 3D view shapes it itself. */
export class SnowdriftLayer extends GroundLayer {
    /** @param direction Radians, where the wind blows */
    constructor(view: ViewWindow, highest: number, direction: number, shared: Uniforms, renderOrder: number) {
        const { x, y } = toGroundAxis(direction);
        super(view, highest, {
            surfaces: [Surface.Soil, Surface.Grass, Surface.Hard, Surface.Sand, Surface.Snow],
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { ...shared, uDrift: { value: 0 }, uSnow: { value: 0 }, uAxis: { value: new THREE.Vector2(x, y) } },
            renderOrder,
        });
        landCovers.turn(direction);
    }
    /**
     * @param drift 0 to 1, how much the wind has piled up
     * @param snow 0 to 1, how much lies outside the winter theaters
     */
    update(drift: number, snow: number): void {
        landCovers.drifts = this.uniforms.uDrift.value = drift;
        this.uniforms.uSnow.value = snow;
        this.cover(drift > 0.03 && !viewFrame.isSolid);
    }
}
