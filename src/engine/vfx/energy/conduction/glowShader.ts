import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
import { CHANCE_GLSL, GRAIN_GLSL } from "./arcShader";
export const GLOW_VERTEX = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec3 uRight;
uniform vec3 uUp;
/** Middle along x and z, length of a side, height of the surface. */
uniform vec4 uSpot;
in vec2 aCorner;
void main() {
    // As much of the screen as the square on the ground takes, and what stands in it.
    float reach = uSpot.z * 0.7072;
    vec2 size = vec2(reach, reach * length(uUp.xz) + 60.0) * (aCorner * 2.0 - 1.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(vec3(uSpot.x, uSpot.w, uSpot.y) + uRight * size.x + uUp * (size.y + 40.0), 1.0);
}`;
/**
 * The light of the arcs in the water, on wet ground and on whoever stands there. The picture of the solid things tells where the waves are
 * turned to: they break the light. It also shows how far the current gets: sparks all over the water that it runs through.
 */
export const GLOW_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2D;
${SURFACE_INPUT}
/** Red: light right at the arcs, green: where the current gets, and how strong it is there, blue: the same light, spread far. */
uniform sampler2D uMap;
/** World units to the bank in red, above 0 on the water, and where the map lies. */
uniform sampler2D uShore;
uniform vec4 uField;
uniform vec4 uSpot;
/** Seconds since the current went in, light of its strike, light that stays between the strikes, a number of its own from 0 to 1. */
uniform vec4 uGlow;
/** World units per second at which it spreads, and how many sparks there are. */
uniform vec2 uSpread;
out vec4 outColor;
${CHANCE_GLSL}
${GRAIN_GLSL}
const vec3 PALE = vec3(0.62, 0.84, 1.0);
const vec3 BLUE = vec3(0.16, 0.44, 1.0);
const vec3 DEEP = vec3(0.05, 0.17, 0.62);
vec3 mapAt(vec2 place) {
    return texture(uMap, (place - uSpot.xy) / uSpot.z + 0.5).rgb;
}
/** A spark that is one pixel large, somewhere in every cell of a grid on the ground. */
float sparkAt(vec2 place, float area) {
    vec2 cell = floor(place / 23.0);
    float tick = floor(uGlow.x * 19.0 + hash(vec3(cell, 1.0)));
    if (hash(vec3(cell, tick + uGlow.w * 57.0)) > uSpread.y * area) {
        return 0.0;
    }
    vec2 off = place - (cell + 0.2 + 0.6 * vec2(hash(vec3(cell.yx, tick)), hash(vec3(cell, tick + 9.0)))) * 23.0;
    vec3 way = vec3(off.x, 0.0, off.y);
    return step(max(abs(dot(way, uRight)), abs(dot(way, uUp))), uFrame.z * 0.62);
}
void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    float depth = texelFetch(uDepth, at, 0).r;
    if (depth >= 1.0) {
        discard;
    }
    vec3 place = placeAt(gl_FragCoord.xy, depth * uEye.w);
    vec2 away = abs(place.xz - uSpot.xy);
    float front = smoothstep(0.0, 110.0, uGlow.x * uSpread.x - length(away));
    if (max(away.x, away.y) > uSpot.z * 0.5 || front <= 0.0) {
        discard;
    }
    vec4 shape = texelFetch(uShape, at, 0);
    vec3 normal = unpackNormal(shape.xy), light;
    if (shape.a > 0.002) {
        // It shines from below on hulls and legs.
        float lit = mapAt(place.xz + normal.xz * 40.0).b * exp(-max(place.y - uSpot.w, 0.0) / 80.0) * clamp(0.8 - 0.8 * normal.y, 0.0, 1.0);
        light = (texelFetch(uColor, at, 0).rgb * 0.9 + 0.05) * PALE * lit * uGlow.y * 1.5;
    }
    else if (texture(uShore, (place.xz - uField.xy) / uField.zw).r > 0.0) {
        // In the water one sees the light deeper than the arcs are.
        vec3 map = mapAt(place.xz + normal.xz * 60.0), deep = mapAt(place.xz - uBack.xz * 46.0 + normal.xz * 110.0);
        float mirror = mapAt(place.xz + normal.xz * 170.0).r;
        light = (DEEP * deep.b * 1.5 + BLUE * (map.b * 0.5 + mirror * 0.8) + PALE * mirror * mirror * 0.7) * uGlow.y;
        light += DEEP * map.g * uGlow.z + PALE * sparkAt(place.xz, map.g) * min(uGlow.z * 2.2, 0.9);
    }
    else {
        vec3 map = mapAt(place.xz), mirror = mapAt(place.xz + normal.xz * 60.0);
        light = (texelFetch(uColor, at, 0).rgb * 0.9 + 0.03) * PALE * (map.b * 0.75 + map.r * 0.5) * max(normal.y, 0.0) * uGlow.y;
        // What is wet mirrors it.
        light += (BLUE * mirror.b * 0.5 + PALE * mirror.r * 0.5) * shape.b * uGlow.y;
        light += PALE * sparkAt(place.xz, map.g * min(0.35 + shape.b, 1.0)) * min(uGlow.z * 1.8, 0.8);
    }
    outColor = vec4(floor(light * front * 18.0 + grainAt(gl_FragCoord.xy)) / 18.0, 1.0);
}`;
