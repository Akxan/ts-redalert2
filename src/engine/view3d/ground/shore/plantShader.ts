import { LAND_TONES } from '@/engine/vfx/terrain/paint/landTones';
import { WIND_WRAP } from '@/engine/vfx/terrain/paint/LandWind';
import { CELL, PAGE, PAGE_SIZE, STRIDE } from '@/engine/vfx/terrain/TerrainPage';
import { RELIEF_ZERO } from '@/engine/vfx/terrain/terrainShader';
import { PRESS_REACH, PRESS_ZERO } from '../PressField';
import { SITE_GROUND } from '../SiteGround';
import { Blade } from './growthPlan';
import { tones } from './tones';
/** Fresh reed, dark near the water to light at the tips, and what is left of it in winter and in a drought. */
const REED = [0x24361f, 0x375028, 0x4f6c30, 0x6b873a, 0x89a249, 0xa7ba5f, 0xc4cd82, 0xe0e2ae];
/** GLSL for the vertex shaders of everything that stands at the bank: what the match has done to the ground there. */
export const BANK_GROUND = `
uniform highp sampler2D uPages;
uniform highp sampler2DArray uGround;
uniform highp sampler2D uTurf;
uniform highp sampler2D uTiles;
/** Relief in world units, water, bare soil, soot. */
vec4 groundNear(vec2 p) {
    vec2 page = floor(p / ${PAGE_SIZE}.0);
    ivec2 texel = ivec2(page.x * 2.0, page.y), size = textureSize(uPages, 0);
    float slot = texel.x < 0 || texel.y < 0 || texel.x >= size.x || texel.y >= size.y ? 0.0 : floor(texelFetch(uPages, texel, 0).r * 255.0 + 0.5);
    if (slot < 0.5) {
        return vec4(0.0);
    }
    vec4 g = textureLod(uGround, vec3((p / ${CELL}.0 - page * ${PAGE}.0 + 1.0) / ${STRIDE}.0, slot - 1.0), 0.0);
    return vec4(g.r * 255.0 - ${RELIEF_ZERO}.0, g.gba);
}
/** 1 where a building stands or a low bridge begins, falls off over the cell around it. */
float builtAt(vec2 p) {
    return textureLod(uTurf, p / 256.0 / vec2(textureSize(uTiles, 0)), 0.0).r;
}
${SITE_GROUND}
/** 1 where there is a floor. */
float isBuilt(vec2 p) {
    return step(0.25, standsAt(p));
}`;
/** One blade per instance, see `BLADE_VALUES`: it bends with the gusts that run over the meadow, and below everything that goes over it. */
export const PLANT_VERTEX_SHADER = `
/** Across the blade from -1 to 1, along it from 0 to 1. */
in vec2 position;
in vec4 aRoot;
in vec4 aBlade;
uniform float uTime;
/** Direction on the ground (x, z), strength and gust. */
uniform vec4 uWind;
uniform vec2 uWindWay;
uniform vec2 uPixel3;
uniform vec2 uView;
uniform float uReach;
uniform highp sampler2D uNoise;
uniform sampler2D uPress;
${BANK_GROUND}
out vec2 vBlade;
out float vShine;
flat out vec4 vLook;
void main() {
    float kind = floor(aBlade.w), tone = fract(aBlade.w), high = aRoot.w, along = position.y;
    vec2 at = aRoot.xz;
    vec4 g = groundNear(at);
    // Shells tear them out. From afar fewer of them are drawn, each one wider.
    bool isGone = isBuilt(at) > 0.5 || g.r < -7.0 || fract(tone * 61.7) > max(0.34, 7.0 / uPixel3.x);
    float burnt = smoothstep(0.06, 0.4, g.a);
    if (kind == ${Blade.Head}.0) {
        isGone = isGone || burnt > 0.5;
        along = mix(0.76, 0.96, along);
    }
    high *= 1.0 - 0.66 * burnt * (0.7 + 0.5 * tone);
    // The gusts of the meadow, see \`gustAt\`.
    vec4 air = textureLod(uNoise, at * (46.0 / ${WIND_WRAP}.0) - uWindWay * (46.0 / ${WIND_WRAP}.0), 0.0);
    float gust = smoothstep(0.25, 0.85, air.r), stiff = kind == ${Blade.Head}.0 || kind == ${Blade.Reed}.0 ? 0.75 : 1.0;
    float swing = sin(uTime * (1.5033 + 0.6013 * step(0.5, tone)) + tone * 40.0 + dot(at, uWind.xy) * 0.011);
    vec2 lean = aBlade.xy * (1.0 - 0.4 * uWind.z) + uWind.xy * stiff * (uWind.z * (0.16 + 0.75 * gust + 0.3 * uWind.w * gust) + (0.035 + 0.1 * uWind.z) * swing);
    vec2 lie = (textureLod(uPress, at / ${PRESS_REACH}.0, 0.0).rg - ${PRESS_ZERO}.0 / 255.0) * ${(255 / 127).toFixed(4)};
    float flat_ = min(1.0, length(lie));
    lean = mix(lean, lie / max(flat_, 0.01) * 1.7, flat_);
    // As long as before however much it leans.
    float rise = 1.0 / sqrt(1.0 + dot(lean, lean));
    vec3 tip = vec3(lean.x, 1.0, lean.y) * rise * high;
    vec3 place = aRoot.xyz + vec3(tip.x * along * along, tip.y * along * (1.0 + 0.3 * (1.0 - rise) * (1.0 - along)), tip.z * along * along);
    vec3 way = normalize(vec3(tip.x * 2.0 * along, tip.y, tip.z * 2.0 * along) + vec3(0.0, 0.01, 0.0));
    if (kind == ${Blade.Fringe}.0) {
        // Too long to stand: it hangs over the edge.
        place = aRoot.xyz + vec3(tip.x * along, tip.y * along * (1.3 - 1.9 * along), tip.z * along);
        way = normalize(vec3(tip.x, tip.y * (1.3 - 3.8 * along), tip.z) + vec3(0.0, 0.01, 0.0));
    }
    vec3 back = normalize(vec3(-uView.x * uReach, 1.0, -uView.y * uReach)), side = cross(way, back);
    float half_ = 0.5 * aBlade.z * (kind == ${Blade.Head}.0 ? 1.0 : kind == ${Blade.Reed}.0 ? 1.0 - 0.8 * along * along : 1.0 - 0.9 * along);
    // Never thinner than a pixel, or it would break up into dots.
    place += side / max(0.2, length(side)) * position.x * max(half_, 0.56 * uPixel3.x);
    vBlade = vec2(position.x, along);
    vShine = 0.5 + 0.8 * (gust - 0.4) * uWind.z;
    vLook = vec4(kind, tone, burnt, flat_);
    gl_Position = isGone ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(place, 1.0);
}`;
export const PLANT_FRAGMENT_SHADER = `
/** Snow, wetness, rain, snowfall. */
uniform vec4 uClimate;
/** Hailstones, ice, drought, drifts. */
uniform vec4 uCovers;
in vec2 vBlade;
in float vShine;
flat in vec4 vLook;
${tones('REED', REED)}
${tones('LUSH', LAND_TONES.MEADOW_SUN)}
${tones('DIM', LAND_TONES.MEADOW_SHADE)}
${tones('DEAD', LAND_TONES.STRAW)}
vec3 toneOf(vec3 low, vec3 high, float share) {
    return mix(low, high, smoothstep(0.15, 0.85, share));
}
#define PICK(ramp, tone) toneOf(ramp[int(tone)], ramp[min(7, int(tone) + 1)], fract(tone))
void main() {
#ifndef SHADOW
    float kind = vLook.x, chance = vLook.y, up = vBlade.y;
    float tone = clamp(0.6 + 4.6 * up + 1.7 * (chance - 0.5) + vShine - 0.7 * vLook.w, 0.0, 6.99);
    // One side of a blade lies in the light.
    tone = clamp(tone + 0.55 * vBlade.x, 0.0, 6.99);
    vec3 color = kind == ${Blade.Reed}.0 ? PICK(REED, tone) : mix(PICK(DIM, tone), PICK(LUSH, tone), 0.25 + 0.6 * chance);
#ifdef BED_FROST
    float dead = 0.86;
#else
    float dead = max(uCovers.z, kind == ${Blade.Reed}.0 ? 0.55 * step(0.8, fract(chance * 7.3)) : 0.0);
#endif
    color = mix(color, PICK(DEAD, max(0.0, tone - 0.7)), clamp(dead * 1.3 - 0.3 * fract(chance * 13.7), 0.0, 1.0));
    if (kind == ${Blade.Head}.0) {
        color = mix(vec3(0.17, 0.095, 0.06), vec3(0.46, 0.29, 0.16), 0.5 + 0.5 * vBlade.x);
    }
    color = mix(color, vec3(0.06, 0.05, 0.045) + 0.1 * up, vLook.z * 0.92);
    color *= 1.0 - 0.2 * uClimate.y;
    // Snow stays on the tips, and on everything as soon as there is enough of it.
    color = mix(color, vec3(0.86, 0.91, 0.96), smoothstep(0.5, 0.95, uClimate.x * (0.35 + up) + 0.5 * (fract(chance * 5.1) - 0.5)) * step(0.02, uClimate.x));
    writeSurface(color, vec3(0.0, 1.0, 0.0), 0.12 * uClimate.y, 0.0, 0);
#endif
}`;
