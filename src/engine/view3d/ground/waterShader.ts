import { LAND_AIR } from '@/engine/vfx/terrain/paint/LandAir';
import { WATER_PAINTER } from '@/engine/vfx/terrain/paint/waterSurface';
import { RIPPLES } from '@/engine/vfx/terrain/water/waterShader';
import { POISON_UNIFORMS } from '@/engine/vfx/terrain/paint/LandPoison';
import { POISONED_WATER } from './poisonShader';
import { BEACH, BEACH_WATER, EDGE_TIDE, LEVEL_AT, LEVEL_FROM } from './shore/beachShader';
/** How far the water lies below the level of the ground around it, in world units. */
export const WATER_DROP = 9;
export const WATER_VERTEX_SHADER = `
in vec3 position;
uniform highp sampler2D uLight;
uniform highp sampler2DArray uBeach;
uniform vec4 uField;
uniform vec4 uTide;
out vec3 vPoint;
out vec3 vLamp;
void main() {
    vPoint = position;
    // In front of a wall it rises in a long rain and falls in a drought. At a flat bank the line moves instead.
    vec2 at = (position.xz - uField.xy) / uField.zw;
    vPoint.y += ${EDGE_TIDE} * uTide.x * textureLod(uBeach, vec3(at, 1.0), 0.0).r * smoothstep(${LEVEL_AT}.0, ${LEVEL_FROM}.0, textureLod(uBeach, vec3(at, 0.0), 0.0).r);
    vLamp = textureLod(uLight, position.xz / 256.0 / vec2(textureSize(uLight, 0)), 0.0).rgb * 1.99;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPoint, 1.0);
}`;
export const WATER_FRAGMENT_SHADER = `
uniform float uTime;
uniform vec4 uWind;
uniform vec2 uPixel3;
uniform vec2 uView;
uniform highp sampler2D uNoise;
/** Shade of bridges in its third channel. How the bank runs is taken from uBeach. */
uniform highp sampler2D uShore;
uniform vec4 uField;
/** Snow, wetness, rain, snowfall. */
uniform vec4 uClimate;
in vec3 vPoint;
in vec3 vLamp;
${WATER_PAINTER}
${POISON_UNIFORMS}
${POISONED_WATER}
${RIPPLES}
${BEACH}
${BEACH_WATER}
${LAND_AIR}
void main() {
#ifndef SHADOW
    vec2 p = vPoint.xz;
    waterLine = lineAt(p);
    // Goes on below the land, so that nobody looks through under its edge.
    if (waterLine.x < -6.0 && waterLine.x < -6.0 - 34.0 * max(1.0 - waterLine.y, textureLod(uBeach, vec3((p - uField.xy) / uField.zw, 1.0), 0.0).r)) {
        discard;
    }
    Bank bank = Bank(max(waterLine.x, 1.0), vec2(0.0), waterLine.y, textureLod(uShore, (p - uField.xy) / uField.zw, 0.0).z);
#if WATER_DETAIL > 2
    vec3 ripple = ripplesAt(p);
#else
    vec3 ripple = vec3(0.0);
#endif
#if WATER_DETAIL > 1
    if (uRushCount > 0) {
        // The wash of a rotor: small waves that run outwards, and streaks of foam that it tears off them.
        vec2 rush = rushAt(p);
        ripple.xy -= rush * (0.11 * rushRipple + 0.05 * rushWave);
        ripple.z = max(ripple.z, 0.85 * rushVeil * rushVeil);
    }
#endif
    Water water = paintWater(p, bank, ripple);
    vec3 shine = uPoisoned > 0.0 ? poisonWater(p, bank, water) : vec3(0.0);
    float shines = max(shine.r, max(shine.g, shine.b));
    writeSurface(mix(water.color * vLamp, shine / max(shines, 0.001), min(1.0, shines)), water.normal, water.gloss * 0.4, min(1.0, shines), 0);
#endif
}`;
