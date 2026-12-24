import { LAND_TONES } from '@/engine/vfx/terrain/paint/landTones';
import { EDGE_TIDE } from './beachShader';
import { tones } from './tones';
export const EDGE_VERTEX_SHADER = `
in vec3 position;
in vec3 aNormal;
in vec4 aRun;
out vec3 vPoint;
out vec3 vFace;
out vec4 vRun;
void main() {
    vPoint = position;
    vFace = aNormal;
    vRun = aRun;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
/** Walls of a town with their kerb, drains and ladders, and edges of earth with turf, roots and stones. See `createEdgeGeometry`. */
export const EDGE_FRAGMENT_SHADER = `
uniform highp sampler2D uNoise;
uniform float uTime;
uniform vec2 uPixel3;
/** Snow, wetness, rain, snowfall. */
uniform vec4 uClimate;
/** See BEACH. */
uniform vec4 uTide;
in vec3 vPoint;
in vec3 vFace;
in vec4 vRun;
${tones('BLOCK', LAND_TONES.PAVING)}
${tones('SOILS', LAND_TONES.EARTH)}
${tones('TURF', LAND_TONES.MEADOW_SHADE)}
${tones('SLIME', LAND_TONES.MOSS)}
/** World units of a course of blocks, and the length of a block and of a kerb stone. */
const float COURSE = 11.0;
const float LONG = 34.0;
const float KERB = 62.0;
vec4 edgeDice(float n, float salt) {
    uint v = uint(int(n) + 40000) * 73856093u ^ uint(salt) * 83492791u;
    v = (v ^ (v >> 15u)) * 2246822519u;
    v = (v ^ (v >> 13u)) * 3266489917u;
    v ^= v >> 16u;
    return vec4(v & 255u, (v >> 8u) & 255u, (v >> 16u) & 255u, v >> 24u) / 255.0;
}
vec3 stepped(vec3 low, vec3 high, float share) {
    return mix(low, high, smoothstep(0.15, 0.85, share));
}
#define TONE(ramp, tone) stepped(ramp[int(clamp(tone, 0.0, 6.99))], ramp[min(7, int(clamp(tone, 0.0, 6.99)) + 1)], fract(clamp(tone, 0.0, 6.99)))
void main() {
#ifndef SHADOW
    float way = vRun.x, height = vRun.w;
    bool isFront = vRun.y > 2.0, isTop = vRun.y > 1.0 && !isFront;
    vec4 grain = textureLod(uNoise, vec2(way, height * 1.7 + vPoint.x * 0.13) / 420.0, 0.0), broad = textureLod(uNoise, vPoint.xz / 2900.0, 0.0);
    // Where the water stands at the bank, below the land.
    float level = mix(-15.0, -24.0, vRun.z) + ${EDGE_TIDE} * uTide.x, over = height - level;
    // Lines thinner than a pixel only darken it.
    float fine = min(1.0, 2.4 / uPixel3.x);
    vec3 color;
    float gloss = 0.0;
    if (vRun.z > 0.5) {
        if (isFront && height < 0.5) {
            float course = floor(-height / COURSE), along = way + mod(course, 2.0) * LONG * 0.5, block = floor(along / LONG);
            vec4 chance = edgeDice(block, course + 3.0);
            vec2 in_ = vec2(along - block * LONG, -height - course * COURSE);
            float joint = max(smoothstep(1.7, 0.4, in_.x), smoothstep(1.7, 0.4, in_.y)), light = smoothstep(3.6, 1.8, in_.y) * smoothstep(0.4, 1.8, in_.y);
            float tone = 3.3 + 1.1 * (chance.x - 0.5) + 1.3 * (grain.g - 0.5) + 0.5 * light - 1.5 * joint * fine;
            color = TONE(BLOCK, tone) * mix(vec3(1.0), vec3(1.04, 0.98, 0.9), chance.y);
            // Rust and soot run down from the top.
            float streak = smoothstep(0.6, 0.78, textureLod(uNoise, vec2(way / 330.0, 0.37), 0.0).g) * smoothstep(-30.0, -3.0, height);
            color *= 1.0 - vec3(0.32, 0.38, 0.42) * streak * (0.5 + grain.b);
            // A drain with the stain below it. In a rain it runs.
            float cell = floor(way / 780.0);
            vec4 drain = edgeDice(cell, 77.0);
            vec2 hole = vec2(way - (cell + 0.2 + 0.6 * drain.x) * 780.0, height + 10.0);
            if (drain.y < 0.62) {
                float away = length(hole);
                color *= 1.0 - 0.5 * smoothstep(6.0, 2.0, abs(hole.x) + 2.0 * (grain.g - 0.5)) * step(hole.y, 0.0);
                color = away < 6.6 ? (away < 4.6 ? vec3(0.05, 0.05, 0.06) : TONE(BLOCK, 4.6 + hole.y * 0.25)) : color;
                float runs = max(uClimate.z, 0.8 * uTide.y) * smoothstep(3.4, 1.6, abs(hole.x + 1.2 * sin(way + hole.y * 0.3))) * step(hole.y, -1.0);
                float drop = textureLod(uNoise, vec2(hole.x / 90.0, hole.y / 260.0 + uTime * 1.25), 0.0).g;
                color = mix(color, mix(vec3(0.42, 0.5, 0.5), vec3(0.8, 0.88, 0.88), smoothstep(0.4, 0.65, drop)), smoothstep(0.15, 0.5, runs));
                gloss = max(gloss, 0.5 * runs);
            }
            // An iron ladder now and then.
            float rail = floor(way / 1430.0);
            vec4 ladder = edgeDice(rail, 191.0);
            float aside = abs(way - (rail + 0.2 + 0.6 * ladder.x) * 1430.0);
            if (ladder.y < 0.55 && aside < 8.0 && (aside > 5.6 || fract(height / 6.5) < 0.3)) {
                color = mix(vec3(0.2, 0.13, 0.1), vec3(0.42, 0.27, 0.18), grain.g);
            }
        }
        else {
            // Kerb stones, worn by ropes and feet.
            float stone = floor(way / KERB);
            vec4 chance = edgeDice(stone, 11.0);
            float at = way - stone * KERB, joint = smoothstep(2.0, 0.5, min(at, KERB - at));
            float tone = 4.5 + 0.9 * (chance.x - 0.5) + 1.2 * (grain.g - 0.5) - (isFront ? 0.9 : 0.0) - 2.0 * joint * fine;
            color = TONE(BLOCK, tone);
            color = mix(color, TONE(SLIME, 1.5 + grain.b * 2.0), 0.5 * joint * fine * step(0.6, broad.g) * step(0.4, chance.z));
        }
        // Weed and slime as far as the water comes.
        float slime = smoothstep(9.0, 2.0, over + 9.0 * (grain.g - 0.5));
        color = mix(color, TONE(SLIME, 0.4 + 1.6 * grain.b), 0.75 * slime);
    }
    else if (isFront && height < -1.5 - 5.0 * grain.g) {
        // Earth in layers, with stones in it and roots that hang out of it.
        float tone = 2.6 + 1.4 * (textureLod(uNoise, vec2(way / 2600.0, height / 95.0), 0.0).g - 0.5) + 1.5 * (grain.g - 0.5) - 1.6 * smoothstep(-9.0, 0.0, height);
        color = TONE(SOILS, tone);
        float stone = smoothstep(0.7, 0.78, textureLod(uNoise, vec2(way / 210.0, height / 130.0) + 0.3, 0.0).g);
        color = mix(color, TONE(BLOCK, 3.0 + 2.0 * grain.b) * vec3(0.96, 0.92, 0.84), stone);
        float root = abs(textureLod(uNoise, vec2(way / 150.0, height / 900.0) + broad.r, 0.0).g - 0.5);
        color = mix(color, vec3(0.45, 0.35, 0.24), smoothstep(0.05, 0.015, root) * smoothstep(-26.0, -8.0, height) * 0.8);
    }
    else {
        // The turf hangs over it.
        float blade = textureLod(uNoise, vec2(way / 96.0, height / 700.0) + 0.6, 0.0).g;
        color = TONE(TURF, 1.6 + 3.4 * blade + 1.0 * (broad.g - 0.5) - (isFront ? 1.0 : 0.0));
    }
    vec3 normal = normalize(vFace);
    float damp = max(smoothstep(8.0, 1.0, over), uClimate.y);
    color *= 1.0 - 0.32 * damp;
    gloss = max(gloss, 0.45 * damp);
    float snow = uClimate.x * (isFront ? smoothstep(2.0, 6.0, height) : 1.0);
    if (snow > 0.0) {
        float lies = smoothstep(0.75, 0.35, grain.g * 0.6 + broad.g * 0.4 + 0.75 - snow);
        color = mix(color, vec3(0.84, 0.9, 0.95), lies);
        gloss *= 1.0 - lies;
    }
    writeSurface(color, normal, gloss, 0.0, 0);
#endif
}`;
