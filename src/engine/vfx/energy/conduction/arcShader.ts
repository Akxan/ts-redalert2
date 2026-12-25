import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
/** World units that something has to be nearer to hide the light by itself. Only the clouds of a storm are that high, and they are no solid things. */
export const HEADROOM = "700.0";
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
/** World units that something may be nearer and still not hide it completely. */
flat out float vVeil;
/** Three places on the way at which the channel bends aside, in world units, and the same for the thin one that runs beside it. */
flat out vec3 vBend;
flat out vec4 vTwin;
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
    vWidth = vec4(uChannel.y * share * share, uChannel.z * (0.34 + 0.66 * share));
    // On land there is less of it, one shall still see it between the blades of the grass.
    vPower = uStrike.y * flicker * (0.42 + 0.8 * share) * (1.0 + 0.9 * fresh) * (aLook.w > 0.0 ? 1.0 : 1.3);
    vVeil = aLook.w > 0.0 ? -30.0 : -72.0;
    vec3 turn = vec3(aTo.xz, 11.0 + uStrike.w * 53.0), beside = turn.yxz;
    vBend = size * 0.26 * (vec3(hash(turn), hash(turn + vec3(0.0, 0.0, 1.0)), hash(turn + vec3(0.0, 0.0, 2.0))) - 0.5);
    // Only a main channel has one beside it, and only where there is room to see it.
    vTwin = vec4(size * 0.42 * (vec3(hash(beside), hash(beside + vec3(0.0, 0.0, 1.0)), hash(beside + vec3(0.0, 0.0, 2.0))) - 0.5),
        size > uFrame.z * 5.0 ? clamp(max(share.x, share.y) * 1.6 - 0.62, 0.0, 0.7) : 0.0);
    vHeat = aLook.w < 0.0 ? 1.0 : 0.0;
    float reach = max(vWidth.z, vWidth.w) + uFrame.z * 1.5;
    vec2 dir = size > 0.001 ? along / size : vec2(1.0, 0.0);
    vAt = vec2(aCorner.x * size + (aCorner.x * 2.0 - 1.0) * reach, aCorner.y * reach);
    vec2 off = dir * vAt.x + vec2(-dir.y, dir.x) * vAt.y;
    vLength = size;
    float deep = -dot(from - uEye.xyz, uBack);
    vDeep = vec2(deep, deep - dot(way, uBack));
    gl_Position = projectionMatrix * viewMatrix * vec4(from + uRight * off.x + uUp * off.y + uBack * ${HEADROOM}, 1.0);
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
flat in float vVeil;
flat in vec3 vBend;
flat in vec4 vTwin;
out vec4 outColor;
${GRAIN_GLSL}
const vec3 WHITE = vec3(0.94, 0.98, 1.0);
const vec3 BLUE = vec3(0.34, 0.58, 1.0);
const vec3 VIOLET = vec3(0.46, 0.26, 1.0);
const vec3 EMBER = vec3(1.0, 0.50, 0.16);
float gathered(float aside, float soft) {
    float s = sqrt(aside * aside + soft * soft);
    return vLength < 1.0 ? soft * soft / (vAt.x * vAt.x + s * s) : (atan((vLength - vAt.x) / s) + atan(vAt.x / s)) * 0.31831 * soft / s;
}
/** How far it is aside at a share of the way: from bend to bend, and back in line at both ends. */
float bentAt(float t, vec3 bend) {
    float p = t * 4.0;
    return p < 1.0 ? bend.x * p : p < 2.0 ? mix(bend.x, bend.y, p - 1.0) : p < 3.0 ? mix(bend.y, bend.z, p - 2.0) : bend.z * (4.0 - p);
}
void main() {
    float t = vLength > 0.001 ? clamp(vAt.x / vLength, 0.0, 1.0) : 0.0, aside = abs(vAt.y - bentAt(t, vBend)), pixel = uFrame.z;
    float beyond = max(max(-vAt.x, vAt.x - vLength), 0.0), away = length(vec2(beyond, aside));
    float width = mix(vWidth.x, vWidth.y, t), reach = mix(vWidth.z, vWidth.w, t);
    if (away > reach + pixel) {
        discard;
    }
    float deep = mix(vDeep.x, vDeep.y, t), seen = smoothstep(vVeil, 4.0 + 0.4 * (vVeil + 30.0), distanceAt(ivec2(gl_FragCoord.xy)) - deep);
    if (seen <= 0.0) {
        discard;
    }
    // Whole pixels: a thin arc takes one of them, and where two pieces meet none is lit twice.
    float power = mix(vPower.x, vPower.y, t), core = max(width, pixel * 0.5), isWide = step(pixel * 1.4, width);
    float channel = aside <= core && beyond <= core * isWide ? 1.0 : 0.0;
    channel = max(channel, beyond <= 0.0 && abs(vAt.y - bentAt(t, vTwin.xyz)) <= pixel * 0.5 ? vTwin.w : 0.0);
    float tight = gathered(aside, max(width * 1.1, pixel * 0.7)), wide = gathered(aside, max(reach * 0.2, pixel * 1.3));
    float edge = 1.0 - smoothstep(0.35, 1.0, away / max(reach, 0.001));
    vec3 outer = mix(mix(BLUE, VIOLET, clamp(0.5 + uStrike.z + 0.4 * (1.0 - power), 0.0, 1.0)), EMBER, vHeat * 0.8), inner = mix(BLUE, EMBER, vHeat * 0.6);
    vec3 light = (mix(inner, WHITE, tight * tight) * tight * 0.5 + outer * wide * 0.34) * edge * min(power, 1.5);
    vec3 hot = mix(mix(outer, WHITE, clamp(power * 1.7 + 0.05, 0.0, 1.0)), EMBER * 1.2, vHeat * 0.35);
    light = max(light, channel * hot * min(power * 1.6, 1.15));
    outColor = vec4(floor(light * seen * 18.0 + grainAt(gl_FragCoord.xy)) / 18.0, 1.0);
}`;
