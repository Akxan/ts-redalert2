import { nameRamps } from '@/engine/vfx/terrain/paint/landTones';
import { CELL, PAGE, PAGE_SIZE, STRIDE } from '@/engine/vfx/terrain/TerrainPage';
import { RELIEF_ZERO } from '@/engine/vfx/terrain/terrainShader';
import { PRESS_REACH, PRESS_ZERO } from '../PressField';
import { PLACE } from './OreField';
import { FRAY } from './oreNoise';
import { PILE } from './stoneLayout';
/** Art pixels from the middle of a stone to its end from which on it gets a line around it. Of a smaller one nothing else would be left. */
const LINED = 1.9;
/** Share of its radius by which a belt or a wheel presses a stone into the earth, and how flat it lays the grass where it does that. */
export const PRESSED = 0.78, PRESSED_FROM = 0.3, PRESSED_TO = 0.9;
/** Random numbers of the painter of the land. */
const DICE = `
vec4 dice(ivec2 c) {
    uint n = uint(c.x) * 73856093u ^ uint(c.y) * 19349663u;
    n = (n ^ (n >> 15u)) * 2246822519u;
    n = (n ^ (n >> 13u)) * 3266489917u;
    n = n ^ (n >> 16u);
    return vec4(n & 255u, (n >> 8u) & 255u, (n >> 16u) & 255u, n >> 24u) / 255.0;
}`;
/**
 * Stones of a field of ore. Each one looks up how rich the field is where it lies: with less than it needs it is not there, and
 * around that it stands half in the earth, so that it comes up out of it and sinks into it without anybody counting stones.
 * BOULDER = rocks of a metre and more. LOOSE = the same stones when they have left their place: somebody else tells where they are
 * and how they are turned, see `LooseStones`.
 */
export const STONE_VERTEX_SHADER = `
in vec3 position;
in vec3 aPlace;
/** Three random numbers, share of metal. */
in vec4 aDice;
#ifdef LOOSE
in vec4 aTurn;
/** Radius, how high its origin was above the ground when it lay in the field, snow and dust on it. */
in vec4 aLoose;
flat out vec2 vCover;
#else
/** Radius, need, fray. */
in vec4 aLook;
/** How high others lift it. */
in vec4 aMore;
#endif
uniform highp sampler2D uLots;
/** Where belts, wheels and feet press everything down, see PressField. */
uniform highp sampler2D uPress;
uniform highp sampler2D uPages;
uniform highp sampler2DArray uGround;
/** Radius of the smallest and of the largest one. */
uniform vec2 uSizes;
/** World units per art pixel. */
uniform vec2 uPixel3;
out vec3 vPlace;
/** Place on the stone, in its own directions. */
out vec3 vShape;
flat out vec4 vDice;
/** Height of the ground below it (LOOSE: above its origin, along the stone), its radius, and whether it is large enough on the screen for a line around it. */
flat out vec3 vFoot;
${DICE}
float reliefAt(vec2 p) {
    vec2 at = floor(p / ${PAGE_SIZE}.0);
    float slot = floor(texelFetch(uPages, ivec2(at.x * 2.0, at.y), 0).r * 255.0 + 0.5);
    return slot < 0.5 ? 0.0 : textureLod(uGround, vec3((p / ${CELL}.0 - at * ${PAGE}.0 + 1.0) / ${STRIDE}.0, slot - 1.0), 0.0).r * 255.0 - ${RELIEF_ZERO}.0;
}
void main() {
#ifdef LOOSE
    float radius = aLoose.x;
#else
    vec2 from = aPlace.xz + (aLook.zw - 0.5) * ${FRAY}.0;
    vec2 lot = textureLod(uLots, from / ${PLACE}.0 / vec2(textureSize(uLots, 0)), 0.0).rg;
    // None lies below a building or a bridge.
    float lies = lot.g, room = lies - aLook.y - smoothstep(0.35, 0.6, lot.r);
    float relief = reliefAt(aPlace.xz);
    // Whatever has dug a hole there has thrown most of them out.
    room -= 0.7 * smoothstep(-7.0, -26.0, relief);
    float grown = smoothstep(0.0, 0.07, room);
    float radius = mix(uSizes.x, uSizes.y, aLook.x) * (0.55 + 0.45 * grown);
#endif
    // No corner lies where the shape has it, and no stone has the corners of another one.
    vec4 corner = dice(ivec2(gl_VertexID + int(aDice.x * 255.0) * 64, int(aDice.y * 255.0)));
    vec3 shape = position;
    shape.xz *= 0.74 + 0.5 * corner.x;
    shape.y += position.y > 0.0 ? (corner.y - 0.5) * 0.42 : 0.0;
    shape.xz += (corner.zw - 0.5) * 0.24;
    shape *= vec3(0.86 + 0.42 * aDice.z, 0.62 + 0.5 * aDice.y, 0.9);
    // It leans to some side.
    shape.x += shape.y * (aDice.y - 0.5) * 0.7;
    shape.y += shape.x * (aDice.z - 0.5) * 0.7;
    vShape = shape;
    vDice = aDice;
#ifdef LOOSE
    vPlace = aPlace + (shape + 2.0 * cross(aTurn.xyz, cross(aTurn.xyz, shape) + aTurn.w * shape)) * radius;
    vFoot = vec3(-aLoose.y, radius, step(${LINED.toFixed(2)} * uPixel3.x, radius));
    vCover = aLoose.zw;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
#else
    float turn = aDice.x * 6.2832;
    shape.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * shape.xz;
    float foot = aPlace.y + relief;
    vPlace = vec3(aPlace.x, foot, aPlace.z) + shape * radius;
    vec2 pressed = (textureLod(uPress, aPlace.xz / ${PRESS_REACH}.0, 0.0).rg - ${PRESS_ZERO}.0 / 255.0) * ${(255 / 127).toFixed(4)};
    // Where little is left there are no others below it.
    vPlace.y += aMore.x * lies * ${PILE.toFixed(1)} * grown - ((1.0 - grown) * 1.1 + ${PRESSED.toFixed(2)} * smoothstep(${PRESSED_FROM.toFixed(2)}, ${PRESSED_TO.toFixed(2)}, length(pressed))) * radius;
    vFoot = vec3(foot, radius, step(${LINED.toFixed(2)} * uPixel3.x, radius));
    gl_Position = room > 0.0 ? projectionMatrix * viewMatrix * vec4(vPlace, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
#endif
}`;
export const STONE_FRAGMENT_SHADER = `
in vec3 vPlace;
in vec3 vShape;
flat in vec4 vDice;
flat in vec3 vFoot;
#ifdef LOOSE
flat in vec2 vCover;
#endif
uniform highp sampler2D uNoise;
uniform highp sampler2D uLandTones;
/** Snow, wetness, rain, snowfall. */
uniform vec4 uClimate;
/** Ice, dust. */
uniform vec2 uFrost;
${nameRamps()}
vec3 blend(int ramp, float tone) {
    float at = clamp(tone, 0.0, 7.0);
    int low = int(at);
    return mix(texelFetch(uLandTones, ivec2(low, ramp), 0).rgb, texelFetch(uLandTones, ivec2(min(7, low + 1), ramp), 0).rgb, at - float(low));
}
void main() {
#ifndef SHADOW
    vec3 normal = normalize(cross(dFdx(vPlace), dFdy(vPlace)));
    // Two looks at the same noise from different sides: the pattern goes through the stone.
    vec3 inside = vShape * vFoot.y + vDice.xyz * 700.0;
    vec4 grain = textureLod(uNoise, (inside.xy + inside.z * vec2(0.7, -0.45)) / PATTERN, 0.0), fine = textureLod(uNoise, (inside.zx + inside.y * vec2(0.6, 0.35)) / 190.0, 0.0);
    // Every side has a tone of its own, and keeps it when the stone rolls.
    vec3 facet = normalize(cross(dFdx(vShape), dFdy(vShape)));
    float side = fract(dot(floor(facet * 5.0 + 0.5), vec3(0.37, 0.71, 0.53)) + vDice.x * 3.0) - 0.5;
    bool isRock = vDice.z > 0.55;
    float tone = 4.0 + 1.1 * side + 1.3 * (fine.g - 0.5) + 0.8 * (vDice.y - 0.5);
    vec3 color = isRock ? blend(ROCK, tone - 0.3) * vec3(1.04, 0.93, 0.8) : blend(ORE_EARTH, tone + 0.5);
    float gloss = 0.0;
#ifdef BOULDER
    // Dark rock with bright veins that run through it.
    color = mix(blend(ROCK, tone - 1.2) * vec3(1.06, 0.9, 0.76), blend(ORE_EARTH, tone - 0.4), smoothstep(0.35, 0.75, grain.g));
    float vein = abs(grain.r - 0.5) + 0.05 * (fine.g - 0.5);
    color *= 1.0 - 0.4 * smoothstep(0.17, 0.1, vein);
    float metal = smoothstep(0.1, 0.075, vein);
#else
    float metal = smoothstep(0.0, 0.08, grain.g - 1.0 + 0.95 * vDice.w + 0.25 * side);
#endif
    color = mix(color, blend(GOLD, 4.0 + 2.0 * side + 1.4 * (fine.g - 0.5)), metal);
    gloss = metal * (0.34 + 0.5 * max(0.0, side + 0.2));
    // Earth sticks to its foot.
#ifdef LOOSE
    float above = vShape.y * vFoot.y - vFoot.x, dust = vCover.y, white = vCover.x;
#else
    float above = vPlace.y - vFoot.x, dust = uFrost.y, white = uClimate.x;
#endif
    color = mix(blend(ORE_EARTH, 2.5 + (fine.b - 0.5) * 1.5), color, 0.25 + 0.75 * smoothstep(0.0, 0.32 * vFoot.y, above + (fine.g - 0.5) * 5.0));
    float wet = uClimate.y;
    color *= 1.0 - 0.34 * wet;
    gloss = max(gloss, 0.5 * wet);
    if (dust > 0.0) {
        color = mix(color, blend(SAND, 5.0 + side), 0.6 * dust * smoothstep(0.2, 0.8, normal.y));
        gloss *= 1.0 - 0.7 * dust;
    }
    if (uFrost.x > 0.0) {
        color = mix(color, vec3(0.8, 0.88, 0.94), 0.35 * uFrost.x);
        gloss = max(gloss, 0.75 * uFrost.x);
    }
    // Snow first lies on top of the large ones.
    float snow = smoothstep(0.0, 0.14, white * 1.25 - 0.22 - 0.3 * fine.g - (1.0 - smoothstep(6.0, 20.0, vFoot.y)) * 0.25) * smoothstep(0.48, 0.8, normal.y + (fine.r - 0.5) * 0.3);
    color = mix(color, blend(SNOW, 5.6 + side), snow);
    gloss *= 1.0 - snow;
    // Metal lights itself a little from side to side: in blue shade it would be olive otherwise.
    writeSurface(color, normal, gloss, 0.16 * metal * (1.0 - snow), vFoot.z > 0.5 ? 1 + int(vDice.x * 253.0) : 0);
#endif
}`;
