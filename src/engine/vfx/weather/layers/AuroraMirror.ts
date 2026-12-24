import * as THREE from "three";
import { Surface } from "../../core/GroundModel";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { CURTAINS } from "./auroraCurtains";
import { GroundLayer } from "./GroundLayer";
import type { Uniforms } from "./WeatherLayer";
/** The stars are so far away that they hardly move on the water when the classic view does. */
const PARALLAX = 0.82;
const FRAGMENT_SHADER = `
uniform float uTime;
uniform float uStrength;
uniform float uIce;
uniform vec2 uView;
${CURTAINS}
vec3 color(vec2 glow) {
    return glow.x * vec3(0.08, 0.95, 0.42) + glow.y * vec3(0.5, 0.16, 0.95);
}
/** One star in some cells of the sky, a few of them with rays. */
vec3 star(vec2 sky) {
    vec2 cell = floor(sky / vec2(17.0, 13.0));
    ivec3 number = ivec3(cell, 81);
    float chance = hash(number);
    if (chance > 0.46) {
        return vec3(0.0);
    }
    vec2 away = abs(sky - cell * vec2(17.0, 13.0) - 2.0 - floor(vec2(hash(ivec3(cell, 82)), hash(ivec3(cell, 83))) * vec2(13.0, 9.0)));
    float twinkle = 0.62 + 0.38 * sin(uTime * (1.2 + chance * 5.0) + chance * 90.0);
    float light = away.x + away.y < 0.5 ? 0.35 + 1.5 * (0.46 - chance) : chance < 0.05 && away.x + away.y < 1.5 ? 0.3 : 0.0;
    return mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.92, 0.76), step(0.7, fract(chance * 37.0))) * light * twinkle;
}
/** A fine soft point in some cells, larger ones are rare. @param size Pixels of a cell */
float point(vec2 at, vec2 size, float often, float radius) {
    vec2 cell = floor(at / size);
    float chance = hash(ivec3(cell, 81)), other = hash(ivec3(cell, 82));
    vec2 away = at - (cell + 0.2 + 0.6 * vec2(other, fract(other * 23.0))) * size;
    float twinkle = 0.65 + 0.35 * sin(uTime * (0.8 + other * 2.6) + chance * 90.0), wide = radius * (0.7 + 0.8 * other * other);
    return step(1.0 - often, chance) * smoothstep(wide + 0.7 / uPixel, 0.0, length(away)) * twinkle * (0.35 + 0.65 * other);
}
/** The 3D view: the sky in dark water, a faint glow on wet and dark ground, and crystals in the snow. All of it stays where it is on the map. */
void mirrorSoftly(float depth) {
    vec2 at = vec2(vPlace.x - vPlace.y, vPlace.x + vPlace.y) * 30.0;
    vec3 light = vec3(0.0);
    if (surface == ${Surface.Snow} && depth < 0.8) {
        light = (vec3(0.34, 0.4, 0.44) + color(glowBelow(vPlace))) * point(at, vec2(5.0), 0.07, 0.4) * 1.5;
    }
    else {
        float share = smoothstep(0.4, 1.6, depth), dark = surface == ${Surface.Grass} ? 0.1 : 0.1 + 0.16 * uIce;
        if (share < 1.0) {
            light = color(min(glowBelow(vPlace), 1.25)) * dark * (1.0 - share);
        }
        if (share > 0.0) {
            vec2 swell = vec2(sin(at.y * 0.17 + uTime * 0.7 + at.x * 0.02) + 1.5 * sin(at.y * 0.071 - uTime * 0.43 + at.x * 0.013), 0.6 * sin(at.x * 0.09 + uTime * 0.5));
            vec3 sky = color(mix(curtains(vPlace + 9.0 + swell * 0.07, 0.7), glowBelow(vPlace + 9.0 + swell * 0.07), 0.62)) * 0.46;
            float stars = point(at + swell * 0.8, vec2(26.0, 34.0), 0.5, 0.55);
            light += (sky + vec3(0.78, 0.88, 1.0) * stars * (1.0 - min(0.8, dot(sky, vec3(0.9))))) * share;
        }
    }
    fragColor = vec4(light * uStrength, 1.0);
}
void main() {
    locate();
    if (uSolid > 0.5) {
        mirrorSoftly(surface == ${Surface.Water} ? 20.0 : puddle);
        return;
    }
    float depth = surface == ${Surface.Water} ? 20.0 : puddle;
    if (depth < 0.8) {
        float spark = hash(ivec3(pixel, 91));
        if (surface == ${Surface.Snow} && spark > 0.9972) {
            // Crystals in the snow.
            float twinkle = fract(spark * 1571.0 + uTime * 0.21);
            if (twinkle < 0.3) {
                fragColor = vec4((vec3(0.3, 0.36, 0.4) + color(curtains(tile, 0.0))) * uStrength * (twinkle < 0.15 ? 1.0 : 0.5), 1.0);
                return;
            }
        }
        if (surface == ${Surface.Snow}) {
            discard;
        }
        // Dark ground would swallow the light. Ice mirrors it.
        float share = surface == ${Surface.Grass} ? 0.16 : 0.16 + 0.16 * uIce;
        fragColor = vec4(floor(color(min(curtains(tile, 1.0), 1.25)) * uStrength * share * 24.0 + 0.5) / 24.0, 1.0);
        return;
    }
    // Calm water: a mirror whose rows shift a little against each other.
    float row = pixel.y;
    float swell = sin(row * 0.31 + uTime * 0.7) + sin(row * 0.13 - uTime * 0.43 + pixel.x * 0.011) * 1.6;
    vec2 seen = vec2(pixel.x + floor(swell + 0.5), row);
    vec2 place = vec2(seen.y + seen.x * 0.5, seen.y - seen.x * 0.5) / 30.0 / fineness();
    vec3 light = color(curtains(place + vec2(9.0), 1.0)) * 0.4;
    light = floor(light * 22.0 + 0.5) / 22.0;
    vec2 sky = vec2(seen.x, row) - floor(uView * ${PARALLAX.toFixed(2)} + 0.5);
    light += star(sky) * (1.0 - min(0.8, dot(light, vec3(0.9))));
    fragColor = vec4(light * uStrength, 1.0);
}`;
/** The aurora and the stars once more, in lakes, puddles and ice, as a glow on dark ground and as glitter in the snow. */
export class AuroraMirror extends GroundLayer {
    constructor(private seen: ViewWindow, highest: number, shared: Uniforms, renderOrder: number) {
        super(seen, highest, {
            surfaces: [Surface.Soil, Surface.Grass, Surface.Hard, Surface.Rock, Surface.Sand, Surface.Snow, Surface.Water],
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { ...shared, uTime: { value: 0 }, uStrength: { value: 0 }, uIce: { value: 0 }, uView: { value: new THREE.Vector2() } },
            renderOrder,
        });
    }
    /**
     * @param strength 0 to 1
     * @param ice 0 to 1, ice on the ground
     */
    update(time: number, strength: number, ice: number): void {
        const { uTime, uStrength, uIce, uView } = this.uniforms;
        uTime.value = time;
        uStrength.value = strength;
        uIce.value = ice;
        uView.value.set(this.seen.centerX, this.seen.centerY).multiplyScalar(viewFrame.isSolid ? 0 : 1);
        this.cover(strength > 0.03);
    }
}
