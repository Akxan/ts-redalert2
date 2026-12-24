import { LAND_AIR } from '@/engine/vfx/terrain/paint/LandAir';
import { WATER_AIR, WATER_FETCH } from '@/engine/vfx/terrain/paint/waterAir';
import { WATER_PAINTER } from '@/engine/vfx/terrain/paint/waterSurface';
import { BANK, RIPPLES } from '@/engine/vfx/terrain/water/waterShader';
/** How far the water lies below the level of the ground around it, in world units. */
export const WATER_DROP = 9;
export const WATER_VERTEX_SHADER = `
in vec3 position;
uniform highp sampler2D uLight;
uniform highp sampler2D uShore;
uniform vec4 uField;
uniform vec4 uWind;
out vec3 vPoint;
out vec3 vLamp;
out float vOpen;
${WATER_FETCH}
void main() {
    vPoint = position;
    vOpen = fetchAt(position.xz);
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
in float vOpen;
/** Distance to the bank, softness of the bank, shade of bridges, water in the picture of the map. */
vec4 shoreAt(vec2 p) {
    return textureLod(uShore, (p - uField.xy) / uField.zw, 0.0);
}
${WATER_PAINTER}
${BANK}
${RIPPLES}
${LAND_AIR}
${WATER_AIR}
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
    blowWater(p, vOpen, ripple);
    Water water = paintWater(p, bank, ripple);
    coverWater(water);
    writeSurface(water.color * vLamp, water.normal, water.gloss * 0.4, 0.0, 0);
#endif
}`;
