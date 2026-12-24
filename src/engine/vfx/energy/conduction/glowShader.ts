import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
import { CHANCE_GLSL, GRAIN_GLSL, HEADROOM } from "./arcShader";
export const GLOW_VERTEX = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
/** Middle along x and z, length of a side, height of the surface. */
uniform vec4 uSpot;
in vec2 aCorner;
void main() {
    // As much of the screen as the square on the ground takes, and what stands in it.
    float reach = uSpot.z * 0.7072;
    vec2 size = vec2(reach, reach * length(uUp.xz) + 60.0) * (aCorner * 2.0 - 1.0);
    vec3 corner = vec3(uSpot.x, uSpot.w, uSpot.y) + uRight * size.x + uUp * (size.y + 40.0);
    // As deep in the picture as the water is there, for the clouds above it.
    gl_Position = projectionMatrix * viewMatrix * vec4(corner + uBack * (${HEADROOM} + (uSpot.w - corner.y) / max(uBack.y, 0.2)), 1.0);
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
/** Red: light right at the arcs, green: where the current gets, and how strong it is there. Its small copies are the same light, spread far. */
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
const vec3 PALE = vec3(0.66, 0.84, 1.0);
const vec3 BLUE = vec3(0.20, 0.42, 1.0);
const vec3 DEEP = vec3(0.10, 0.13, 0.58);
vec2 spotAt(vec2 place) {
    return (place - uSpot.xy) / uSpot.z + 0.5;
}
float nearAt(vec2 place, float level) {
    return textureLod(uMap, spotAt(place), level).r;
}
float wideAt(vec2 place) {
    vec2 at = spotAt(place);
    return textureLod(uMap, at, 2.0).r * 0.9 + textureLod(uMap, at, 3.0).r * 1.1 + textureLod(uMap, at, 4.0).r * 0.6;
}
float noise(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(vec3(i, 4.0)), hash(vec3(i + vec2(1.0, 0.0), 4.0)), f.x), mix(hash(vec3(i + vec2(0.0, 1.0), 4.0)), hash(vec3(i + 1.0, 4.0)), f.x), f.y);
}
/** How strong it is there. The cells of the match are squares, water knows no corners: the edge frays, by less than a third of a cell to either side. */
float reachedAt(vec2 place) {
    vec2 p = place / 62.0 + uGlow.w * 19.0;
    return textureLod(uMap, spotAt(place + (vec2(noise(p), noise(p.yx + 41.0)) - 0.5) * 160.0), 0.0).g;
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
    vec2 toSpot = uSpot.xy - place.xz, away = abs(toSpot);
    if (max(away.x, away.y) > uSpot.z * 0.5) {
        discard;
    }
    // It does not spread as an even circle: in some directions it is ahead, but nowhere there is light before it has got there.
    float apart = length(away), travel = uGlow.x * uSpread.x - apart;
    float front = travel > 390.0 ? 1.0 : smoothstep(-60.0, 260.0, travel + 260.0 * (noise(toSpot / (apart + 60.0) * 2.6 + uGlow.w * 31.0) - 0.5));
    if (front <= 0.0) {
        discard;
    }
    vec4 shape = texelFetch(uShape, at, 0);
    vec3 normal = unpackNormal(shape.xy), light;
    if (shape.a > 0.002) {
        // It shines from below on hulls and legs.
        float lit = wideAt(place.xz + normal.xz * 40.0) * exp(-max(place.y - uSpot.w, 0.0) / 80.0) * clamp(0.8 - 0.8 * normal.y, 0.0, 1.0);
        light = (texelFetch(uColor, at, 0).rgb * 0.9 + 0.05) * PALE * lit * uGlow.y * 1.5;
    }
    else if (texture(uShore, (place.xz - uField.xy) / uField.zw).r > 0.0) {
        // In the water one sees the light deeper than the arcs are. Waves that lean towards it are brighter, and some mirror an arc far away.
        float reached = reachedAt(place.xz), facing = clamp(1.0 + 3.2 * dot(normal.xz, toSpot / (apart + 60.0)), 0.25, 2.0);
        float close = 0.5 * nearAt(place.xz + normal.xz * 40.0, 0.0) + 0.5 * nearAt(place.xz + normal.xz * 60.0, 1.0);
        float deep = wideAt(place.xz - uBack.xz * 46.0 + normal.xz * 110.0), glint = smoothstep(0.42, 0.95, nearAt(place.xz + normal.xz * 520.0, 0.0));
        light = (DEEP * deep * 1.5 + BLUE * (close * 0.62 + deep * 0.2)) * uGlow.y * facing + PALE * glint * 0.55 * uGlow.y;
        light += DEEP * reached * uGlow.z * 0.75 * facing + PALE * sparkAt(place.xz, reached) * min(uGlow.z * 2.2, 0.9);
    }
    else {
        float reached = reachedAt(place.xz), close = nearAt(place.xz + normal.xz * 60.0, 0.0), wide = wideAt(place.xz);
        // So bright a light takes some of the colour away.
        vec3 own = texelFetch(uColor, at, 0).rgb;
        light = (mix(own, vec3(dot(own, vec3(0.3, 0.5, 0.2))), 0.62) * 0.85 + 0.03) * PALE * (wide * 0.62 + close * 0.6) * max(normal.y, 0.0) * uGlow.y;
        // What is wet mirrors it.
        light += (BLUE * wide * 0.35 + PALE * close * close * 0.7) * shape.b * uGlow.y;
        // A thin blue sheen shows how far it gets, stronger on what is wet.
        light += BLUE * reached * uGlow.z * (0.16 + 0.3 * shape.b);
        light += PALE * sparkAt(place.xz, reached * min(0.45 + shape.b, 1.0)) * min(uGlow.z * 1.8, 0.8);
    }
    // Fine steps with a grain of its own for every current: on dark water one would see a grid of dots, all the more where two of them add up.
    outColor = vec4(floor(light * front * 30.0 + grainAt(gl_FragCoord.xy + floor(uGlow.w * 53.0) * vec2(1.0, 3.0))) / 30.0, 1.0);
}`;
