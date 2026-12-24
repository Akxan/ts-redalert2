import { RIPPLE_CELL } from '@/engine/vfx/terrain/water/Ripples';
import { SURFACE_INPUT } from '../../material/surface.glsl';
/** Seconds between two flights of a dragonfly and between two ways of a school: the clock of the shaders holds a whole number of them. */
const FLIGHT = 2, WAY = 8, CLOCK = 2048;
/** Places that hash into one another over time, from 0 to 1. */
const DICE = `
vec3 diceOf(float number, float seed) {
    uint n = uint(int(number)) * 73856093u ^ uint(int(seed * 65535.0)) * 19349663u;
    n = (n ^ (n >> 15u)) * 2246822519u;
    n = (n ^ (n >> 13u)) * 3266489917u;
    n ^= n >> 16u;
    return vec3(n & 1023u, (n >> 10u) & 1023u, (n >> 20u) & 1023u) / 1023.0;
}`;
/** Dragonflies above the reeds: they stand still in the air, and dart on to the next place. */
export const FLY_VERTEX_SHADER = `
/** Along the body, across it, up. */
in vec3 position;
/** 0 body, 1 wing. */
in float aPart;
/** Place among the reeds, and what is its own. */
in vec4 aSpot;
uniform float uTime;
uniform vec2 uPixel3;
/** How many of them are about, 0..1. */
uniform float uLively;
flat out vec2 vLook;
out float vAlong;
${DICE}
vec3 stopOf(float number) {
    vec3 dice = diceOf(mod(number, ${CLOCK / FLIGHT}.0), aSpot.w);
    float angle = dice.x * 6.2832, away = 24.0 + 96.0 * dice.y;
    return aSpot.xyz + vec3(cos(angle) * away, 38.0 + 60.0 * dice.z, sin(angle) * away);
}
void main() {
    float turn = uTime / ${FLIGHT}.0 + aSpot.w * 37.0, number = floor(turn), age = turn - number;
    vec3 from = stopOf(number), to = stopOf(number + 1.0), before = stopOf(number - 1.0);
    float go = smoothstep(0.7, 0.96, age), looks = smoothstep(0.62, 0.7, age);
    vec3 at = mix(from, to, go) + vec3(sin(uTime * 7.854 + aSpot.w * 60.0), sin(uTime * 10.996 + aSpot.w * 90.0), cos(uTime * 9.425)) * 1.6;
    vec2 ahead = normalize(mix(from.xz - before.xz, to.xz - from.xz, looks) + vec2(0.01, 0.0));
    vec3 corner = position;
    // The wings are too fast to be seen as more than a shimmer.
    corner.y += aPart * abs(position.z) * 0.55 * sin(uTime * 81.68 + sign(position.x) * 1.3);
    // Never smaller than what can be seen.
    float size = max(1.0, 0.16 * uPixel3.x);
    corner *= size;
    vec3 place = at + vec3(ahead.x * corner.x - ahead.y * corner.z, corner.y, ahead.y * corner.x + ahead.x * corner.z);
    vLook = vec2(aPart, aSpot.w);
    vAlong = position.x;
    gl_Position = fract(aSpot.w * 53.0) > uLively ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(place, 1.0);
}`;
export const FLY_FRAGMENT_SHADER = `
flat in vec2 vLook;
in float vAlong;
void main() {
#ifndef SHADOW
    float kind = fract(vLook.y * 17.0);
    vec3 body = kind < 0.45 ? vec3(0.13, 0.52, 0.78) : kind < 0.75 ? vec3(0.2, 0.62, 0.38) : vec3(0.78, 0.25, 0.14);
    // Rings along the tail, and large dark eyes.
    body *= vAlong > 3.0 ? 0.6 : 0.8 + 0.35 * step(0.5, fract(vAlong * 0.8));
    writeSurface(vLook.x > 0.5 ? vec3(0.8, 0.89, 0.93) : body, vec3(0.0, 1.0, 0.0), 0.0, 0.0, 0);
#endif
}`;
/** Small fish in the shallows: a school goes along the bank, stands and turns, and shoots apart when a wave comes. */
export const FISH_VERTEX_SHADER = `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
/** Along the body and across it. */
in vec2 position;
/** Middle of the ways of the school, and what is its own. */
in vec4 aSpot;
/** Direction along the bank, number of the fish and how far from the middle it keeps. */
in vec4 aFish;
uniform float uTime;
uniform vec2 uPixel3;
uniform float uLively;
uniform highp sampler2D uRipples;
uniform vec4 uRippleGrid;
out vec2 vBody;
flat out float vSeen;
out vec3 vPoint;
${DICE}
vec2 stopOf(float number) {
    vec3 dice = diceOf(mod(number, ${CLOCK / WAY}.0), aSpot.w);
    vec2 across = vec2(-aFish.y, aFish.x);
    return aSpot.xz + aFish.xy * (dice.x - 0.5) * 190.0 + across * (dice.y - 0.5) * 40.0;
}
float waveAt(vec2 p) {
    vec2 cell = vec2(p.x - p.y, -p.x - p.y) * ${(Math.SQRT1_2 / RIPPLE_CELL).toFixed(7)} - uRippleGrid.xy;
    return any(lessThan(cell, vec2(1.0))) || any(greaterThan(cell, uRippleGrid.zw - 2.0)) ? 0.0 : textureLod(uRipples, cell / uRippleGrid.zw, 0.0).x;
}
void main() {
    float turn = uTime / ${WAY}.0 + aSpot.w * 19.0, number = floor(turn), age = turn - number;
    vec2 from = stopOf(number), to = stopOf(number + 1.0), before = stopOf(number - 1.0);
    // Each one follows a little later than the one in front of it.
    vec3 own = diceOf(aFish.z, aSpot.w);
    float share = smoothstep(0.1 + 0.12 * own.x, 0.72 + 0.12 * own.x, age), pace = 6.0 * share * (1.0 - share);
    vec2 middle = mix(from, to, share), ahead = normalize(mix(from - before, to - from, smoothstep(0.02, 0.2, age)) + vec2(0.01));
    float flee = min(1.0, 0.3 * abs(waveAt(middle)));
    float angle = own.y * 6.2832 + 0.5 * sin(uTime * 0.3927 + own.z * 6.0), away = aFish.w * (1.0 + 2.6 * flee);
    vec2 at = middle + vec2(cos(angle), sin(angle)) * away;
    ahead = normalize(mix(ahead, vec2(cos(angle), sin(angle)), flee) + 0.3 * vec2(sin(uTime * 0.7854 + own.x * 40.0), cos(uTime * 0.589 + own.z * 40.0)));
    float size = max(1.0, 0.2 * uPixel3.x) * (0.75 + 0.5 * own.z), beat = sin(uTime * (6.283 + 4.0 * floor(3.0 * pace)) + own.x * 50.0 - position.x * 0.5);
    vec2 corner = position * size + vec2(0.0, beat * smoothstep(2.0, -6.0, position.x) * 1.5 * size);
    vPoint = vec3(at.x + ahead.x * corner.x - ahead.y * corner.y, aSpot.y + 0.7, at.y + ahead.y * corner.x + ahead.x * corner.y);
    vBody = position;
    vSeen = (1.0 - flee) * smoothstep(0.0, 0.3, uLively);
    gl_Position = vSeen <= 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vPoint, 1.0);
}`;
export const FISH_FRAGMENT_SHADER = `
precision highp float;
precision highp int;
precision highp sampler2D;
layout(location = 0) out vec4 outPicture;
${SURFACE_INPUT}
uniform vec3 uTint;
in vec2 vBody;
flat in float vSeen;
in vec3 vPoint;
void main() {
    // A slender body with a tail, dark above. Nothing may stand in front of the water here.
    float thick = vBody.x > -4.0 ? 1.45 * sqrt(max(0.0, 1.0 - vBody.x * vBody.x / 26.0)) : 0.3 + 0.5 * (-4.0 - vBody.x);
    if (abs(vBody.y) > thick || distanceAt(ivec2(gl_FragCoord.xy)) < dot(uEye.xyz - vPoint, uBack) - 5.0 - 3.5 * uFrame.z) {
        discard;
    }
    outPicture = vec4(mix(vec3(0.07, 0.12, 0.1), vec3(0.32, 0.4, 0.33), smoothstep(0.2, 1.2, abs(vBody.y))) * uTint, 0.6 * vSeen);
}`;
