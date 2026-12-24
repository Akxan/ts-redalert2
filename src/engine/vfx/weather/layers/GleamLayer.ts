import * as THREE from "three";
import { Surface } from "../../core/GroundModel";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { toGroundPixels, toPlace } from "../places";
import { landCovers } from "../../terrain/paint/LandCovers";
import { GroundLayer } from "./GroundLayer";
import type { Uniforms } from "./WeatherLayer";
/** How far the picture of the sun lags behind when the classic view moves. In the 3D view it would look as if the light slid over the ground. */
const PARALLAX = 0.35;
const FRAGMENT_SHADER = `
uniform float uSun;
uniform float uWetness;
uniform float uTime;
uniform vec2 uView;
/** Where a drop or a wet stone catches the sun for a moment: a fine soft point, always at the same place on the ground. */
float glint(vec2 at, float size, float often) {
    vec2 cell = floor(at / size), within = at - cell * size;
    ivec3 number = ivec3(cell, 71);
    float chance = hash(number), other = hash(ivec3(cell, 72));
    vec2 middle = size * (0.25 + 0.5 * vec2(other, fract(other * 17.0)));
    float open = max(0.0, sin(uTime * (0.7 + 1.3 * other) + chance * 900.0)), radius = 0.32 * sqrt(uPixel * 0.25 + 0.75) / max(1.0, uPixel * 0.25);
    return step(1.0 - often, chance) * open * open * open * smoothstep(radius + 0.8 / uPixel, 0.0, length((within - middle) * vec2(1.0, 0.7)));
}
/** The 3D view: sheets of light without an edge on roads and in the hollows of wet ground, and fine points in the grass. */
void shineSoftly() {
    vec2 at = vec2(vPlace.x - vPlace.y, vPlace.x + vPlace.y) * 30.0;
    if (surface == ${Surface.Grass} && puddle < 0.6) {
        float light = glint(at, 3.6, 0.1 * uWetness) * uSun;
        fragColor = vec4(vec3(1.0, 0.98, 0.86) * light, 1.0 - light * 0.5);
        return;
    }
    float broad = textureLod(uNoise, at / vec2(900.0, 1300.0), 0.0).r, lumps = textureLod(uNoise, vPlace / 5.0, 0.0).r, fine = textureLod(uNoise, vPlace / 1.7 + 0.37, 0.0).r;
    float wet = puddle > 0.6 ? 1.0 : surface == ${Surface.Hard} ? 0.85 * uWetness : 0.6 * uWetness;
    float shine = smoothstep(0.35, 1.05, broad * 0.75 + lumps * 0.3 + fine * 0.16) * wet;
    float light = (shine * 0.2 + glint(at, 4.6, 0.12 * wet) * (0.35 + shine)) * uSun;
    fragColor = vec4(vec3(1.0, 0.95, 0.82) * vLight * light, 1.0 - light * 0.75);
}
void main() {
    locate();
    if (uSolid > 0.5) {
        shineSoftly();
        return;
    }
    float spark = hash(ivec3(pixel, 71));
    float twinkle = fract(spark * 1130.0 + uTime * 0.45);
    if (surface == ${Surface.Grass} && puddle < 0.6) {
        // Drops on the blades.
        if (spark < 1.0 - 0.006 * uSun * uWetness || twinkle > 0.4) {
            discard;
        }
        lay(vec3(1.0, 0.98, 0.84) * max(vLight, vec3(0.8)), twinkle < 0.2 ? 0.95 : 0.55);
        return;
    }
    // Large lights belong to the sky and lag behind, small ones to the lumps of the ground.
    vec2 sky = level() - uView * ${PARALLAX.toFixed(2)};
    vec4 lumps = textureLod(uNoise, tile / 5.0, 0.0);
    float shine = (lumps.r - 0.5) * 0.5 + (grain() - 0.5) * 0.09 - 0.5;
    // Water tears the edges of a mirrored cloud into short level strokes. In a puddle they move.
    int row = int(pixel.y);
    float stroke = hash(ivec3(int(floor((pixel.x + hash(ivec3(row, 74, 0)) * 9.0) / 7.0)), row, puddle > 0.6 ? int(floor(uTime * 2.5)) : 75)) - 0.5;
    if (puddle > 0.6) {
        shine = (shine + textureLod(uNoise, sky / vec2(300.0, 420.0), 0.0).r) * 2.2 + stroke * 0.7;
    }
    else {
        shine += textureLod(uNoise, sky / vec2(900.0, 1300.0), 0.0).r;
        shine = surface == ${Surface.Hard} ? shine * 1.7 + (textureLod(uNoise, sky / vec2(480.0, 520.0) + 0.37, 0.0).r - 0.5) * 1.8 + stroke * 0.34
            // Sand and soil shine where the water has gone last: in their hollows.
            : shine * 1.6 + (0.45 - hollow()) * 2.4;
        shine *= uWetness;
    }
    // A pool in a crater mirrors the sky by itself.
    shine -= shore * 3.0;
    if (shine > 0.36 && spark > 0.94 && twinkle < 0.35) {
        lay(vec3(1.0, 0.99, 0.9) * max(vLight, vec3(0.85)), uSun);
    }
    else if (uSolid > 0.5 && shine > 0.05) {
        // In the 3D view it swells and fades without steps.
        lay(mix(vec3(0.84, 0.87, 0.86), vec3(1.0, 0.95, 0.78), min(1.0, shine)) * vLight, 0.4 * uSun * smoothstep(0.05, 0.9, shine));
    }
    else if (shine > 0.72) {
        lay(vec3(1.0, 0.95, 0.78) * vLight, 0.4 * uSun);
    }
    else if (shine > 0.42) {
        lay(vec3(0.97, 0.92, 0.78) * vLight, 0.22 * uSun);
    }
    else if (shine > 0.14) {
        lay(vec3(0.84, 0.87, 0.86) * vLight, 0.1 * uSun);
    }
    else {
        discard;
    }
}`;
/** Sun on wet ground: roads and puddles shine, drops glitter in the grass. */
export class GleamLayer extends GroundLayer {
    constructor(private seen: ViewWindow, highest: number, shared: Uniforms, renderOrder: number) {
        super(seen, highest, {
            surfaces: [Surface.Soil, Surface.Grass, Surface.Hard, Surface.Rock, Surface.Sand],
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { ...shared, uSun: { value: 0 }, uWetness: { value: 0 }, uTime: { value: 0 }, uView: { value: new THREE.Vector2() } },
            renderOrder,
        });
    }
    /**
     * @param sun 0 to 1, light that comes through the clouds
     * @param wetness 0 to 1
     */
    update(time: number, sun: number, wetness: number): void {
        const { uSun, uWetness, uTime, uView } = this.uniforms;
        uSun.value = sun;
        uWetness.value = Math.min(1, wetness * 2);
        uTime.value = time % 1024;
        const { x, z } = toPlace(this.seen.centerX, this.seen.centerY);
        const center = toGroundPixels(x, z);
        uView.value.set(Math.round(center.x), Math.round(center.y)).multiplyScalar(viewFrame.isSolid ? 0 : 1);
        // In the 3D view the land shines by itself, by its slopes and in its hollows.
        landCovers.sunlight = sun;
        this.cover(sun * wetness > 0.02 && !viewFrame.isSolid);
    }
}
