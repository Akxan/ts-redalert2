import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
/** Shared by everything that glows in the air. */
export const AIR_NOISE = `
float hash1(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
    vec3 i = floor(p), f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash1(i), hash1(i + vec3(1, 0, 0)), f.x), mix(hash1(i + vec3(0, 1, 0)), hash1(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(hash1(i + vec3(0, 0, 1)), hash1(i + vec3(1, 0, 1)), f.x), mix(hash1(i + vec3(0, 1, 1)), hash1(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float bayer(ivec2 p) {
    ivec2 q = p & 3;
    int v = ((q.x ^ q.y) & 1) * 8 + (q.y & 1) * 4 + (((q.x ^ q.y) >> 1) & 1) * 2 + ((q.y >> 1) & 1);
    return (float(v) + 0.5) / 16.0;
}
/** A pattern of the screen that goes with the world when the camera moves. */
float grainAt(vec2 pixel) {
    return bayer(ivec2(floor(pixel)) + ivec2(floor(vec2(dot(uEye.xyz, uRight), dot(uEye.xyz, uUp)) / uFrame.z)));
}
`;
export const GLOW_VERTEX = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec4 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
uniform vec3 uFrame;
/** x: 0 = where it begins, 1 = where it ends, y: its two sides. */
in vec2 aCorner;
/** Where it begins, and half the width of its white core. */
in vec4 aFrom;
/** Where it ends, and how far the air around it glows. */
in vec4 aTo;
/** Colour of that glow, and how much the dust in the air shows in it. */
in vec4 aLight;
/** Brightness at both ends, units that it lies nearer to the viewer, not used. */
in vec4 aPower;
out vec2 vAt;
flat out float vLength;
flat out vec2 vWidth;
flat out vec4 vLight;
flat out vec2 vPower;
flat out vec2 vDeep;
void main() {
    vec3 way = aTo.xyz - aFrom.xyz;
    vec2 along = vec2(dot(way, uRight), dot(way, uUp));
    float size = length(along), reach = aTo.w + uFrame.z * 1.5;
    vec2 dir = size > 0.001 ? along / size : vec2(1.0, 0.0);
    vAt = vec2(aCorner.x * size + (aCorner.x * 2.0 - 1.0) * reach, aCorner.y * reach);
    vec2 off = dir * vAt.x + vec2(-dir.y, dir.x) * vAt.y;
    vLength = size;
    vWidth = vec2(aFrom.w, aTo.w);
    vLight = aLight;
    vPower = aPower.xy;
    float deep = -dot(aFrom.xyz - uEye.xyz, uBack) - aPower.z;
    vDeep = vec2(deep, deep - dot(way, uBack));
    gl_Position = projectionMatrix * viewMatrix * vec4(aFrom.xyz + uRight * off.x + uUp * off.y, 1.0);
}`;
/**
 * A line of light in the air. What one sees of its glow is the sum of the light of every bit of it, so that many short lines in a row
 * look like one. Solid things that are nearer hide it.
 */
export const GLOW_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2D;
${SURFACE_INPUT}
uniform float uTime;
/** How thick the air is with rain, fog and dust, 0..1, and the wind in units per second. */
uniform vec3 uAir;
in vec2 vAt;
flat in float vLength;
flat in vec2 vWidth;
flat in vec4 vLight;
flat in vec2 vPower;
flat in vec2 vDeep;
out vec4 outColor;
${AIR_NOISE}
/** Light of the whole line at a distance, 1 = in the middle of an endless one. */
float gathered(float aside, float soft) {
    float s = sqrt(aside * aside + soft * soft);
    return vLength < 1.0 ? soft * soft / (vAt.x * vAt.x + s * s) : (atan((vLength - vAt.x) / s) + atan(vAt.x / s)) * 0.31831 * soft / s;
}
void main() {
    float t = vLength > 0.001 ? clamp(vAt.x / vLength, 0.0, 1.0) : 0.0, aside = abs(vAt.y);
    float beyond = max(max(-vAt.x, vAt.x - vLength), 0.0), away = length(vec2(beyond, aside)), reach = vWidth.y;
    if (away > reach + uFrame.z) {
        discard;
    }
    float deep = mix(vDeep.x, vDeep.y, t), behind = distanceAt(ivec2(gl_FragCoord.xy));
    float seen = smoothstep(-46.0, 6.0, behind - deep);
    if (seen <= 0.0) {
        discard;
    }
    float power = mix(vPower.x, vPower.y, t), pixel = uFrame.z;
    // Whole pixels: a thin line takes one of them, and where two lines meet none is lit twice.
    float core = max(vWidth.x, pixel * 0.5), isWide = step(pixel * 1.4, vWidth.x);
    float channel = vWidth.x > 0.0 && aside <= core && beyond <= core * isWide ? 1.0 : 0.0;
    float tight = gathered(aside, max(vWidth.x * 1.3, pixel * 0.9)), wide = gathered(aside, max(reach * 0.16, pixel * 1.5));
    float edge = 1.0 - smoothstep(0.45, 1.0, away / max(reach, 0.001)), air = 0.34 + 0.5 * uAir.x;
    if (vLight.a > 0.0) {
        // Dust and vapour drift through the light.
        vec2 seenAt = gl_FragCoord.xy * pixel + vec2(dot(uEye.xyz, uRight), dot(uEye.xyz, uUp));
        vec3 drift = vec3(uAir.y * uRight.x + uAir.z * uRight.z, uAir.y * uUp.x + uAir.z * uUp.z, 0.0) * uTime;
        float dust = noise((vec3(seenAt, deep) - drift) * 0.017) * 0.65 + noise((vec3(seenAt, deep) - drift * 1.3) * 0.049 + 7.0) * 0.35;
        air *= mix(1.0, 0.25 + 1.6 * dust, vLight.a);
    }
    // The farther from the core the deeper its colour.
    vec3 light = vLight.rgb * (tight * 0.62 + vLight.rgb * wide * air * 1.2) * edge * power;
    // The nearer to the core the whiter.
    light += (vec3(1.0) - vLight.rgb) * tight * tight * 0.5 * edge * power * step(0.001, vWidth.x);
    light = max(light, channel * mix(vLight.rgb, vec3(1.0), clamp(power * 1.5 - 0.25, 0.0, 1.0)) * min(power * 1.6, 1.0));
    float grain = grainAt(gl_FragCoord.xy);
    outColor = vec4(floor(light * seen * 18.0 + grain) / 18.0, 1.0);
}`;
