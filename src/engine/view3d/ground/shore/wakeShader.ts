import { SURFACE_INPUT } from '../../material/surface.glsl';
/** Seconds after which the clock of the shaders starts again: everything here goes round a whole number of times until then. */
const CLOCK = 2048;
/** What a spot is, the whole part of its last value. The rest is a random number. */
export enum Whirl {
    Stone = 0,
    /** In the shelter of a point of land, turning one way or the other. */
    Left,
    Right,
}
/** Flat pieces on the water. Behind a stone they are as long as the current is fast. */
export const WAKE_VERTEX_SHADER = `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
/** Corners from -1 to 1. */
in vec2 position;
/** Middle of the stone or of the whirl, and its radius. */
in vec4 aSpot;
/** Unit vector down the current, its pace, and what it is: see Whirl. */
in vec4 aWay;
out vec3 vPoint;
/** Down the current and across it, in radii. */
out vec2 vAt;
flat out vec4 vSpot;
void main() {
    float kind = floor(aWay.w), pace = kind > 0.5 ? 0.0 : aWay.z;
    vec2 low = vec2(-2.5, -2.6 - 1.7 * pace), high = vec2(2.5 + 7.0 * pace, 2.6 + 1.7 * pace), across = vec2(-aWay.y, aWay.x);
    vAt = kind > 0.5 ? position * 1.05 : mix(low, high, position * 0.5 + 0.5);
    vec2 place = aSpot.xz + (aWay.xy * vAt.x + across * vAt.y) * aSpot.w;
    vPoint = vec3(place.x, aSpot.y + 0.7, place.y);
    vSpot = vec4(aSpot.w, aWay.z, kind, fract(aWay.w));
    gl_Position = projectionMatrix * viewMatrix * vec4(vPoint, 1.0);
}`;
/** Foam around stones, what the current does behind them, and the whirls behind points of land. */
export const WAKE_FRAGMENT_SHADER = `
precision highp float;
precision highp int;
precision highp sampler2D;
layout(location = 0) out vec4 outPicture;
${SURFACE_INPUT}
uniform highp sampler2D uNoise;
uniform highp sampler2DArray uBeach;
uniform vec4 uField;
uniform float uTime;
uniform vec4 uTide;
uniform vec2 uPixel3;
uniform vec3 uSunLight;
uniform vec3 uShade;
uniform vec3 uTint;
uniform float uOvercast;
in vec3 vPoint;
in vec2 vAt;
flat in vec4 vSpot;
/** A whirl: threads of foam that are wound up towards its middle. arms = 1 or 2, turns = rounds until the clock starts again. */
float threads(vec2 q, float far, float arms, float turns, float seed) {
    float arm = fract(atan(q.y, q.x) / 6.2831853 * arms + 0.62 * log2(far + 0.1) + uTime * (turns / ${CLOCK}.0) + seed);
    return smoothstep(0.27, 0.05, abs(arm - 0.5)) * smoothstep(1.0, 0.5, far) * smoothstep(0.08, 0.3, far);
}
void main() {
    // Something stands in front of the water here, or it is land.
    if (abs(distanceAt(ivec2(gl_FragCoord.xy)) - dot(uEye.xyz - vPoint, uBack)) > 5.0 + 3.5 * uFrame.z || textureLod(uBeach, vec3((vPoint.xz - uField.xy) / uField.zw, 0.0), 0.0).r < 3.0 - uTide.x) {
        discard;
    }
    float radius = vSpot.x, pace = vSpot.y, seed = vSpot.w, foam = 0.0, dark = 0.0;
    vec4 grain = textureLod(uNoise, vPoint.xz / 330.0 + seed, 0.0);
    // Bubbles with holes between them.
    float lace = smoothstep(0.36, 0.56, textureLod(uNoise, vPoint.zx / 150.0 + seed, 0.0).g * 0.75 + grain.a * 0.25);
    if (vSpot.z > 0.5) {
        float far = length(vAt * vec2(0.86, 1.0)) * (1.0 + 0.24 * (grain.r - 0.5)), way = vSpot.z > 1.5 ? 1.0 : -1.0;
        foam = 0.7 * threads(vec2(vAt.x, vAt.y * way), far, 2.0, floor(300.0 * pace), seed) * smoothstep(0.34, 0.6, grain.g + 0.24 * (1.0 - far)) * (0.25 + 0.75 * lace);
        // It bends down in the middle, but the bottom stays in sight.
        dark = 0.17 * smoothstep(0.5, 0.0, far) + 0.06 * smoothstep(1.0, 0.7, far);
    }
    else {
        float far = length(vAt), breath = 0.5 + 0.5 * sin(uTime * 1.963495 + seed * 40.0), ahead = vAt.x, aside = abs(vAt.y);
        // It laps around the stone, higher on the side that the current meets.
        float rim = 1.05 + 0.2 * breath * (0.6 + uTide.z) + 0.3 * (grain.g - 0.5) + 0.2 * min(1.0, pace) * smoothstep(0.2, -1.0, ahead / far);
        foam = max(smoothstep(0.16, 0.04, abs(far - rim)), smoothstep(rim + 0.5, rim, far) * lace) * smoothstep(0.32, 0.6, 0.4 * breath + grain.r * 0.7 + 0.25 * pace);
        // Rings run away from it where the water stands.
        float ring = fract(far * 0.75 - uTime * 0.25 + seed);
        foam = max(foam, 0.42 * smoothstep(0.17, 0.05, abs(ring - 0.5)) * smoothstep(2.5, 1.3, far) * smoothstep(0.4, 0.05, pace) * smoothstep(0.35, 0.6, grain.g));
        if (pace > 0.1) {
            const float STEP = 2.7;
            float end = 1.6 + 7.0 * pace, run = floor(pace * ${(42 * CLOCK).toFixed(1)} / (radius * 2.0 * STEP)) * (uTime / ${CLOCK}.0) * 2.0 * STEP;
            float bits = textureLod(uNoise, vec2(ahead - run, vAt.y * 1.7) * radius / 420.0 + seed, 0.0).g;
            float line = smoothstep(0.26 + 0.05 * ahead, 0.06, abs(aside - 1.1 - 0.24 * ahead)) * smoothstep(-0.7, 0.5, ahead) * smoothstep(end, end * 0.3, ahead);
            foam = max(foam, line * smoothstep(0.42, 0.62, bits) * (0.4 + 0.6 * lace));
            // Whirls come off on one side and then on the other, and grow while they drift away.
            float number = floor((ahead - run) / STEP), middle = (number + 0.5) * STEP + run, side = mod(number, 2.0) * 2.0 - 1.0;
            vec2 q = vec2(ahead - middle, vAt.y - side * (0.5 + 0.07 * middle));
            float off = length(q) / (0.95 + 0.08 * middle), lives = smoothstep(0.7, 1.6, middle) * smoothstep(end, end * 0.45, middle);
            foam = max(foam, 0.7 * lives * threads(vec2(q.x, q.y * side), off, 1.0, 1100.0, seed) * smoothstep(0.3, 0.55, grain.g + 0.2 * (1.0 - off)));
            dark = max(0.3 * lives * smoothstep(0.5, 0.0, off), 0.22 * smoothstep(1.4, 0.7, aside) * smoothstep(3.4, 1.0, ahead) * step(0.6, ahead));
        }
    }
    // Finer than a pixel from afar.
    foam *= 0.8 * smoothstep(9.0, 3.5, uPixel3.x);
    vec3 light = mix(mix(uShade, uSunLight, 0.6), vec3(0.8), 0.7 * uOvercast) * uTint;
    float cover = max(foam, dark);
    if (cover < 0.02) {
        discard;
    }
    outPicture = vec4(mix(vec3(0.03, 0.11, 0.15), vec3(0.88, 0.95, 0.92) * light, foam / max(foam + dark * (1.0 - foam), 0.001)), cover);
}`;
