import { LAND_AIR } from '@/engine/vfx/terrain/paint/LandAir';
import { WATER_PAINTER } from '@/engine/vfx/terrain/paint/waterSurface';
import { BANK, RIPPLES } from '@/engine/vfx/terrain/water/waterShader';
import { ICE_SNOW } from './iceSnow';
/** How far the water lies below the level of the ground around it, in world units. */
export const WATER_DROP = 9;
export const WATER_VERTEX_SHADER = `
in vec3 position;
uniform highp sampler2D uLight;
out vec3 vPoint;
out vec3 vLamp;
void main() {
    vPoint = position;
    vLamp = textureLod(uLight, position.xz / 256.0 / vec2(textureSize(uLight, 0)), 0.0).rgb * 1.99;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
export const WATER_FRAGMENT_SHADER = `
uniform float uTime;
uniform vec4 uWind;
uniform vec2 uPixel3;
uniform vec2 uView;
uniform highp sampler2D uNoise;
uniform highp sampler2D uShore;
uniform vec4 uField;
in vec3 vPoint;
in vec3 vLamp;
/** Distance to the bank, softness of the bank, shade of bridges, water in the picture of the map. */
vec4 shoreAt(vec2 p) {
    return textureLod(uShore, (p - uField.xy) / uField.zw, 0.0);
}
${WATER_PAINTER}
${BANK}
${RIPPLES}
${LAND_AIR}
#ifdef WATER_ICE
${ICE_SNOW}
#endif
void main() {
#ifndef SHADOW
    vec2 p = vPoint.xz;
    vec4 here = shoreAt(p);
    // Goes on below the land, so that nobody looks through under its edge.
    if (here.x < -6.0 - 34.0 * (1.0 - here.y)) {
        discard;
    }
    here.x = max(here.x, 1.0);
    Bank bank = Bank(here.x, vec2(0.0), here.y, here.z);
    if (here.x < WATER_SURF) {
        bank = bankAt(p, here);
    }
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
#ifdef WATER_ICE
    // Nothing but a floe shines as little as this without any foam on it.
    if (water.gloss == 0.3 && water.foam == 0.0) {
        water.color = snowOnIce(p, water.color, uRushCount > 0 ? rushAt(p) : vec2(0.0));
    }
#endif
    writeSurface(water.color * vLamp, water.normal, water.gloss * 0.4, 0.0, 0);
#endif
}`;
