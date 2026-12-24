import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
import { CHANCE_GLSL, GRAIN_GLSL, HEADROOM } from "./arcShader";
export const SKIN_VERTEX = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
in vec2 aCorner;
/** Foot of the thing, and how far it reaches to the sides. */
in vec4 aPlace;
/** Its height, light, how far up the current has got (0 to 1 of the height), a number of its own from 0 to 1. */
in vec4 aLook;
flat out vec4 vPlace;
flat out vec4 vLook;
void main() {
    vec2 size = vec2(aPlace.w, aPlace.w * length(uUp.xz) + aLook.x * uUp.y * 0.5) * 1.1 + 6.0;
    vPlace = aPlace;
    vLook = aLook;
    vec3 middle = aPlace.xyz + vec3(0.0, aLook.x * 0.5, 0.0) + uRight * (aCorner.x * 2.0 - 1.0) * size.x + uUp * (aCorner.y * 2.0 - 1.0) * size.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(middle + uBack * ${HEADROOM}, 1.0);
}`;
/**
 * Arcs that crawl over a hull, a coil or a body, right on what one sees of it: the picture of the solid things tells where that is.
 * They are the lines along which a cloud of numbers has the same value, and only pieces of them.
 */
export const SKIN_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2D;
${SURFACE_INPUT}
/** Seconds. */
uniform float uClock;
flat in vec4 vPlace;
flat in vec4 vLook;
out vec4 outColor;
${CHANCE_GLSL}
${GRAIN_GLSL}
float noise(vec3 p) {
    vec3 i = floor(p), f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
/** Placed anew many times a second, between that it only creeps. */
float field(vec3 p, vec3 jump) {
    return noise(p + jump) + 0.45 * noise(p * 2.7 + jump.zxy) - 0.725;
}
void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    float depth = texelFetch(uDepth, at, 0).r;
    vec4 shape = texelFetch(uShape, at, 0);
    if (depth >= 1.0 || shape.a < 0.002) {
        discard;
    }
    vec3 p = placeAt(gl_FragCoord.xy, depth * uEye.w) - vPlace.xyz;
    float height = vLook.x, up = p.y / height;
    if (length(p.xz) > vPlace.w * 1.08 || up > 1.12 || p.y < -14.0) {
        discard;
    }
    // Small on people, long on ships.
    // From afar a line is as wide as a hatch: there are fewer of them and thinner ones, or the whole hull turns white.
    float far = smoothstep(2.6, 6.2, uFrame.z);
    float grain = 1.0 / ((15.0 + 0.055 * max(vPlace.w * 2.0, height)) * (1.0 + 0.7 * far)), beat = uClock * 17.0 + vLook.w * 7.0, tick = floor(beat);
    vec3 jump = vec3(hash(vec3(tick, vLook.w, 1.0)), hash(vec3(vLook.w, tick, 2.0)), hash(vec3(1.7, vLook.w, tick))) * 60.0 + vec3(0.0, -fract(beat) * 0.35, 0.0);
    vec3 q = p * grain;
    float value = field(q, jump), step1 = grain * uFrame.z;
    // How far it is to the line, in pixels: measured on the thing itself, so that edges in the picture do not matter.
    vec3 n = unpackNormal(shape.xy), t = normalize(cross(n, vec3(0.31, 0.83, 0.46))), b = cross(n, t);
    vec2 slope = vec2(field(q + t * 0.12, jump) - value, field(q + b * 0.12, jump) - value) / 0.12;
    float away = abs(value) / max(length(slope) * step1, 0.0001);
    float piece = smoothstep(0.43 + 0.07 * far, 0.57 + 0.07 * far, noise(q * 0.8 - jump.yzx)), climbed = 1.0 - smoothstep(vLook.z - 0.12, vLook.z + 0.02, up);
    float power = vLook.y * piece * climbed;
    vec3 light = mix(vec3(0.42, 0.62, 1.0), vec3(0.95, 0.98, 1.0), min(power, 1.0)) * step(away, 0.95 - 0.35 * far) * min(power * 1.7, 1.15);
    light += vec3(0.26, 0.36, 1.0) * exp(-away * (0.55 + 0.35 * far)) * 0.55 * power;
    // The whole thing shimmers a little.
    light += (texelFetch(uColor, at, 0).rgb * 0.8 + 0.06) * vec3(0.34, 0.52, 1.0) * vLook.y * climbed * (0.2 + 0.25 * hash(vec3(tick, vLook.w, 5.0)));
    outColor = vec4(floor(light * 18.0 + grainAt(gl_FragCoord.xy)) / 18.0, 1.0);
}`;
