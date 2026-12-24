import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
import { AIR_NOISE } from "../glow/glowShader";
/** What runs out over the land. */
export enum WaveKind {
    /** A foreign mind listens: a front that trembles, and nerves that light up behind it. */
    Psychic = 0,
    /** Darkness that a gap generator breathes out. */
    Gap = 1,
    /** A satellite looks down: a line that measures, and the points that it has measured. */
    Scan = 2,
    /** Sound under water and in the air: ridges of pressure, no light of its own. */
    Sound = 3,
    /** A line that runs up or down on everything that stands in a circle, and not on the ground. */
    Level = 4
}
export const WAVE_VERTEX = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec3 uRight;
uniform vec3 uUp;
in vec2 aCorner;
/** Middle, and radius of the front. */
in vec4 aPlace;
/** Kind, strength, how far its tail reaches back, number of its own. */
in vec4 aLook;
/** Colour, and half the angle in radians in which it runs, 4 = to all sides. */
in vec4 aColor;
/** Direction in which it runs then. For a level its height above the middle. */
in vec2 aHeading;
flat out vec4 vPlace;
flat out vec4 vLook;
flat out vec4 vColor;
flat out vec2 vHeading;
void main() {
    vPlace = aPlace;
    vLook = aLook;
    vColor = aColor;
    vHeading = aHeading;
    gl_Position = projectionMatrix * viewMatrix * vec4(aPlace.xyz + (uRight * aCorner.x + uUp * aCorner.y) * (aPlace.w + 40.0), 1.0);
}`;
/** Draws on whatever is there: ground, walls, hulls and trees. The picture is multiplied by alpha, then the colour is added. */
export const WAVE_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2D;
${SURFACE_INPUT}
flat in vec4 vPlace;
flat in vec4 vLook;
flat in vec4 vColor;
flat in vec2 vHeading;
out vec4 outColor;
${AIR_NOISE}
void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    float depth = texelFetch(uDepth, at, 0).r;
    if (depth >= 1.0) {
        discard;
    }
    vec3 place = placeAt(gl_FragCoord.xy, depth * uEye.w);
    // Sound runs over the water, and not over its bed.
    place += vLook.x > 2.5 && place.y < vPlace.y ? uBack * (vPlace.y - place.y) / uBack.y : vec3(0.0);
    vec3 way = place - vPlace.xyz;
    // Hard pixels that belong to the place.
    float grid = max(5.0, uFrame.z);
    way = (floor(way / grid) + 0.5) * grid;
    int kind = int(vLook.x + 0.5);
    float tail = vLook.z, seed = vLook.w, grain = hash1(vec3(floor(place / grid)) + seed);
    if (kind == ${WaveKind.Level}) {
        float up = abs(way.y - vHeading.x);
        if (up > tail || length(way.xz) > vPlace.w || texelFetch(uShape, at, 0).a < 0.002) {
            discard;
        }
        float amount = floor(max(smoothstep(2.4 * grid, 0.4 * grid, up), (1.0 - up / tail) * 0.34) * vLook.y * 5.0 + grain * 0.8) / 5.0;
        outColor = vec4(vColor.rgb * amount, 1.0 - 0.3 * amount);
        return;
    }
    float r = length(way), back = vPlace.w - r;
    if (back < -12.0 || back > tail) {
        discard;
    }
    float side = 1.0;
    if (vColor.w < 3.5) {
        float angle = acos(clamp(dot(way.xz, vHeading) / max(length(way.xz), 1.0), -1.0, 1.0));
        side = 1.0 - smoothstep(vColor.w * 0.6, vColor.w, angle);
        if (side <= 0.0) {
            discard;
        }
    }
    float power = vLook.y * side, left = 1.0 - max(back, 0.0) / tail;
    vec3 light = vec3(0.0);
    float keep = 1.0;
    if (kind == ${WaveKind.Psychic}) {
        // Nerves: threads between the high and the low places of a noise. The front trembles with them.
        vec3 q = place * 0.0085 + seed;
        float n = noise(q) * 0.66 + noise(q * 2.3 + 7.0) * 0.34, front = back - 14.0 + (n - 0.5) * min(tail, 160.0) * 0.55;
        float line = smoothstep(4.4 * grid, 0.4 * grid, abs(front)) * 0.8, veil = left * left * smoothstep(-6.0, 6.0, front) * 0.3, nerve = smoothstep(0.93, 1.0, 1.0 - abs(n - 0.5) * 2.0) * smoothstep(0.35, 0.75, noise(q * 0.7 + 3.0));
        float amount = max(line, max(veil, nerve * left * 0.85)) * power;
        amount = floor(amount * 5.0 + grain * 0.8) / 5.0;
        light = mix(vColor.rgb * amount, vec3(1.0), max(0.0, amount - 0.75) * 1.6 * step(0.4, line));
        // It takes away much of what lies below, else its violet would be white on bright grass.
        keep = 1.0 - 0.7 * amount;
    }
    else if (kind == ${WaveKind.Gap}) {
        float front = smoothstep(tail, 0.0, back) * smoothstep(-12.0, 30.0, back), ragged = noise(vec3(place.xz * 0.012, seed)) * 0.6 + noise(vec3(place.xz * 0.05, seed)) * 0.4;
        float dark = floor(clamp(front * (0.4 + 0.6 * front) * (0.6 + 0.75 * ragged), 0.0, 1.0) * power * 5.0 + grain * 0.85) / 5.0;
        // A thin edge of light runs ahead of it, so that one sees where the hidden land begins.
        float edge = floor(smoothstep(3.0 * grid, 0.6 * grid, abs(back - 4.0)) * (0.5 + 0.6 * ragged) * sqrt(power) * 4.0 + grain * 0.6) / 4.0;
        keep = 1.0 - 0.72 * dark;
        light = vColor.rgb * (dark * 0.2 + edge * 0.5);
    }
    else if (kind == ${WaveKind.Scan}) {
        float line = smoothstep(2.6 * grid, 0.5 * grid, abs(back)), points = 0.0;
        vec2 cell = abs(fract(place.xz / 128.0) - 0.5) * 128.0;
        points = step(max(cell.x, cell.y), 1.2 * grid) * left;
        float mesh = max(step(63.0 - grid, cell.x), step(63.0 - grid, cell.y)) * left * left * 0.28;
        float amount = floor(max(line, max(points, mesh)) * power * 5.0 + grain * 0.7) / 5.0;
        light = vColor.rgb * amount;
        keep = 1.0 - 0.2 * amount;
    }
    else {
        float ridge = 0.5 + 0.5 * cos(back * 0.0785), front = smoothstep(-12.0, 24.0, back) * left;
        float dark = floor(smoothstep(0.55, 0.95, ridge) * front * power * 4.0 + grain * 0.7) / 4.0, bright = floor(smoothstep(0.6, 0.98, 1.0 - ridge) * front * power * 4.0 + grain * 0.7) / 4.0;
        keep = 1.0 - 0.4 * dark;
        light = vColor.rgb * bright * 0.34;
    }
    if (keep > 0.99 && light.r + light.g + light.b < 0.02) {
        discard;
    }
    outColor = vec4(light, keep);
}`;
