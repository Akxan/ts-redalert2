import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
/** Numbers without a pattern, and a grain that goes with the world when the camera moves. */
export const CHANCE_GLSL = `
float hash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
}
`;
export const GRAIN_GLSL = `
float bayer(ivec2 p) {
    ivec2 q = p & 3;
    int v = ((q.x ^ q.y) & 1) * 8 + (q.y & 1) * 4 + (((q.x ^ q.y) >> 1) & 1) * 2 + ((q.y >> 1) & 1);
    return (float(v) + 0.5) / 16.0;
}
float grainAt(vec2 pixel) {
    return bayer(ivec2(floor(pixel)) + ivec2(floor(vec2(dot(uEye.xyz, uRight), dot(uEye.xyz, uUp)) / uFrame.z)));
}
`;
/** Lifts what lies on the water with its waves, as the water itself draws them. */
export const SWELL_GLSL = `
float swellAt(vec2 p, float time) {
    return 3.5 * sin(p.x * 0.017635 + p.y * 0.007594 - time * 0.7) + 1.5 * sin(p.x * 0.031 - p.y * 0.043 + time * 1.9);
}
`;
export const ARC_VERTEX = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec4 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
uniform vec3 uFrame;
/** Seconds since the strike began, its light, how much of it has broken up, and a number of its own from 0 to 1. */
uniform vec4 uStrike;
/** How many times faster than the first strike it spreads, half the width of the main channel, reach of its glow, seconds for the waves. */
uniform vec4 uChannel;
in vec2 aCorner;
/** Where it begins, and the seconds until the current gets there. */
in vec4 aFrom;
/** Where it ends, the same. */
in vec4 aTo;
/** Share of the current at both ends, number of the branch from 0 to 1, and what is below it: 1 = water, 0 = land or air, -1 = it burns something. */
in vec4 aLook;
out vec2 vAt;
flat out float vLength;
flat out vec4 vWidth;
flat out vec2 vPower;
flat out vec2 vDeep;
flat out float vHeat;
${CHANCE_GLSL}
${SWELL_GLSL}
/** Hot air carries the channel along, and waves lift it. It all depends on the place alone, so that neighbours stay joined. */
vec3 carried(vec3 p, float wet) {
    float turn = hash(vec3(p.xz, 3.0)) * 6.2832, way = min(uStrike.x, 0.3) * (25.0 + 65.0 * hash(vec3(p.zx, 7.0)));
    return p + vec3(cos(turn) * way, way * 0.3 + max(wet, 0.0) * swellAt(p.xz, uChannel.w), sin(turn) * way);
}
void main() {
    float age = uStrike.x * uChannel.x, grown = clamp((age - aFrom.w) / max(aTo.w - aFrom.w, 0.0001), 0.0, 1.0);
    // It breaks up at its thin ends first.
    float torn = uStrike.z * 1.5 - 0.5 * min(aLook.y * 1.4, 1.0);
    if (grown <= 0.0 || hash(vec3(aTo.xz, uStrike.w * 91.0)) < torn) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    vec3 from = carried(aFrom.xyz, aLook.w), to = mix(from, carried(aTo.xyz, aLook.w), grown), way = to - from;
    vec2 along = vec2(dot(way, uRight), dot(way, uUp)), share = vec2(aLook.x, mix(aLook.x, aLook.y, grown));
    float size = length(along);
    // The tip of what still grows is the brightest.
    vec2 fresh = exp(-max(vec2(age) - vec2(aFrom.w, aTo.w), 0.0) * 32.0);
    float flicker = 0.62 + 0.5 * hash(vec3(aLook.z * 253.0, floor(uStrike.x * 40.0), uStrike.w * 97.0));
    vWidth = vec4(uChannel.y * share * share, uChannel.z * (0.3 + 0.7 * share));
    vPower = uStrike.y * flicker * (0.3 + 0.9 * share) * (1.0 + 0.9 * fresh);
    vHeat = aLook.w < 0.0 ? 1.0 : 0.0;
    float reach = max(vWidth.z, vWidth.w) + uFrame.z * 1.5;
    vec2 dir = size > 0.001 ? along / size : vec2(1.0, 0.0);
    vAt = vec2(aCorner.x * size + (aCorner.x * 2.0 - 1.0) * reach, aCorner.y * reach);
    vec2 off = dir * vAt.x + vec2(-dir.y, dir.x) * vAt.y;
    vLength = size;
    float deep = -dot(from - uEye.xyz, uBack);
    vDeep = vec2(deep, deep - dot(way, uBack));
    gl_Position = projectionMatrix * viewMatrix * vec4(from + uRight * off.x + uUp * off.y, 1.0);
}`;
/**
 * A piece of an arc: a white channel of whole pixels in a blue glow with a violet edge. The glow is the sum of the light of every bit of
 * the channel, so that many short pieces in a row look like one. Solid things that are nearer hide it.
 */
export const ARC_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2D;
${SURFACE_INPUT}
uniform vec4 uStrike;
in vec2 vAt;
flat in float vLength;
flat in vec4 vWidth;
flat in vec2 vPower;
flat in vec2 vDeep;
flat in float vHeat;
out vec4 outColor;
${GRAIN_GLSL}
const vec3 WHITE = vec3(0.94, 0.98, 1.0);
const vec3 BLUE = vec3(0.30, 0.56, 1.0);
const vec3 VIOLET = vec3(0.42, 0.24, 1.0);
const vec3 EMBER = vec3(1.0, 0.50, 0.16);
float gathered(float aside, float soft) {
    float s = sqrt(aside * aside + soft * soft);
    return vLength < 1.0 ? soft * soft / (vAt.x * vAt.x + s * s) : (atan((vLength - vAt.x) / s) + atan(vAt.x / s)) * 0.31831 * soft / s;
}
void main() {
    float t = vLength > 0.001 ? clamp(vAt.x / vLength, 0.0, 1.0) : 0.0, aside = abs(vAt.y), pixel = uFrame.z;
    float beyond = max(max(-vAt.x, vAt.x - vLength), 0.0), away = length(vec2(beyond, aside));
    float width = mix(vWidth.x, vWidth.y, t), reach = mix(vWidth.z, vWidth.w, t);
    if (away > reach + pixel) {
        discard;
    }
    float deep = mix(vDeep.x, vDeep.y, t), seen = smoothstep(-30.0, 4.0, distanceAt(ivec2(gl_FragCoord.xy)) - deep);
    if (seen <= 0.0) {
        discard;
    }
    // Whole pixels: a thin arc takes one of them, and where two pieces meet none is lit twice.
    float power = mix(vPower.x, vPower.y, t), core = max(width, pixel * 0.5), isWide = step(pixel * 1.4, width);
    float channel = aside <= core && beyond <= core * isWide ? 1.0 : 0.0;
    float tight = gathered(aside, max(width * 1.2, pixel * 0.8)), wide = gathered(aside, max(reach * 0.22, pixel * 1.4));
    float edge = 1.0 - smoothstep(0.4, 1.0, away / max(reach, 0.001));
    vec3 glow = mix(mix(BLUE, VIOLET, clamp(0.25 + uStrike.z + 0.4 * (1.0 - power), 0.0, 1.0)), EMBER, vHeat * 0.75);
    vec3 light = (mix(BLUE, WHITE, tight * tight) * tight * 0.55 + glow * wide * 0.42) * edge * min(power, 1.5);
    vec3 hot = mix(mix(glow, WHITE, clamp(power * 1.6 - 0.15, 0.0, 1.0)), EMBER * 1.2, vHeat * 0.35);
    light = max(light, channel * hot * min(power * 1.5, 1.15));
    outColor = vec4(floor(light * seen * 18.0 + grainAt(gl_FragCoord.xy)) / 18.0, 1.0);
}`;
