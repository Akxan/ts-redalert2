import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
/** What a mark shows. */
export enum MarkKind {
    /** Hoar frost with a burnt edge, as time travel leaves it. `amount` = how much of it is there. */
    Frost = 0,
    /** A burnt star with many arms where lightning went into the ground. `heat` = how much of it still glows. */
    Star = 1,
    /** A round spot that a beam has burnt. */
    Burn = 2
}
export const MARK_VERTEX = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec3 uRight;
uniform vec3 uUp;
in vec2 aCorner;
/** Middle and radius. */
in vec4 aPlace;
/** Kind, amount, heat, number of its own. */
in vec4 aLook;
flat out vec4 vPlace;
flat out vec4 vLook;
void main() {
    vPlace = aPlace;
    vLook = aLook;
    gl_Position = projectionMatrix * viewMatrix * vec4(aPlace.xyz + (uRight * aCorner.x + uUp * aCorner.y) * aPlace.w * 1.12, 1.0);
}`;
/**
 * Changes the colour of the ground below the light that falls on it: the picture is multiplied by the new colour divided by the old one,
 * so that sun, shadows and lamps stay where they are. FIRST and SECOND share a brightening that is more than twofold. GLOW adds what is hot.
 */
export const MARK_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2D;
${SURFACE_INPUT}
flat in vec4 vPlace;
flat in vec4 vLook;
out vec4 outColor;
float hash2(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + 1.0), f.x), f.y);
}
/** Arms that fork again and again: 0 = beside them .. 1 = in the middle of one. */
float arms(vec2 p, float seed) {
    p += (vec2(noise(p * 5.0 + seed), noise(p * 5.0 + seed + 31.0)) - 0.5) * 0.24 + (vec2(noise(p * 17.0 + seed), noise(p * 17.0 + seed + 13.0)) - 0.5) * 0.07;
    float r = length(p), angle = atan(p.y, p.x) / 6.2832 + 0.5, most = 0.0;
    float count = 5.0, from = 0.0;
    for (int i = 0; i < 3; i++) {
        float at = angle * count + seed * 0.37, own = floor(at), aside = abs(fract(at) - 0.5) / count * 6.2832 * r;
        float reach = 0.55 + 0.45 * hash2(vec2(mod(own, count), seed + float(i) * 7.0)), wide = (0.052 - 0.012 * float(i)) * (1.0 - r / reach);
        most = max(most, r > from && r < reach ? smoothstep(wide, wide * 0.35, aside) : 0.0);
        count *= 2.0;
        from = 0.2 + 0.18 * float(i);
    }
    return most;
}
void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    float depth = texelFetch(uDepth, at, 0).r;
    vec4 shape = texelFetch(uShape, at, 0);
    // Only on the ground and what lies on it.
    if (depth >= 1.0 || shape.a > 0.0) {
        discard;
    }
    vec3 place = placeAt(gl_FragCoord.xy, depth * uEye.w), way = place - vPlace.xyz;
    if (abs(way.y) > vPlace.w * 0.9 + 60.0) {
        discard;
    }
    // Hard pixels that belong to the ground.
    float grid = max(4.0, uFrame.z);
    vec2 p = (floor(way.xz / grid) + 0.5) * grid / vPlace.w;
    float r = length(p), seed = vLook.w;
    if (r > 1.1) {
        discard;
    }
    vec4 surface = texelFetch(uColor, at, 0);
    vec3 old = max(surface.rgb, vec3(0.035)), color = old, hot = vec3(0.0);
    int kind = int(vLook.x + 0.5);
    float fine = hash2(floor(way.xz / grid) + seed);
    if (kind == ${MarkKind.Frost}) {
        // Needles grow outwards and fork; the ice is thick in the middle and in some patches, and melts from its thin places on.
        float angle = atan(p.y, p.x), bend = noise(way.xz * 0.013 + seed), needle = noise(vec2(angle * 13.0 + seed + bend * 3.0, r * 3.0)) * 0.6 + noise(vec2(angle * 37.0 + seed, r * 9.0)) * 0.4;
        float lobes = noise(vec2(cos(angle), sin(angle)) * 2.3 + seed) - 0.5, reach = 0.68 + 0.3 * needle + lobes * 0.3;
        float thick = noise(way.xz * 0.011 + seed) * 0.42 + noise(way.xz * 0.04 + seed) * 0.33 + needle * 0.25;
        float cover = smoothstep(reach, reach - 0.4, r) * smoothstep(0.0, 0.42, vLook.y * 1.2 - (1.0 - thick)) + (fine - 0.5) * 0.42;
        float ribs = smoothstep(0.52, 0.78, needle) * smoothstep(0.1, 0.4, r);
        vec3 ice = mix(vec3(0.53, 0.65, 0.76), vec3(0.9, 0.96, 1.0), clamp(ribs * 0.65 + fine * 0.5 - 0.1, 0.0, 1.0));
        cover = cover > 0.78 ? 0.82 : cover > 0.52 ? 0.52 : cover > 0.27 ? 0.24 : 0.0;
        color = mix(old, ice, cover);
        // The edge of the ball has cut and burnt what it touched, here more and there less.
        float torn = noise(vec2(cos(angle), sin(angle)) * 6.0 + seed) * 0.6 + noise(way.xz * 0.05 + seed) * 0.4;
        float ring = smoothstep(0.13, 0.0, abs(r - 0.92 - lobes * 0.06 - (needle - 0.5) * 0.12) + fine * 0.07) * smoothstep(0.24, 0.62, torn) * min(vLook.z * 1.4, 1.0);
        color = mix(color, old * vec3(0.27, 0.23, 0.2), min(ring * 1.3, 0.86) * (1.0 - cover * 0.5));
        // For a moment the edge glows.
        hot = ring * max(vLook.z - 0.72, 0.0) * 3.4 * vec3(0.45, 0.75, 1.0) * step(0.5, fine);
    }
    else if (kind == ${MarkKind.Star}) {
        float arm = arms(p, seed), core = smoothstep(0.24, 0.05, r + (noise(way.xz * 0.06 + seed) - 0.5) * 0.16);
        float burnt = clamp(max(arm, core) + smoothstep(0.75, 0.1, r) * 0.28 * (0.5 + fine), 0.0, 1.0) * vLook.y;
        burnt = floor(burnt * 4.0 + fine * 0.9) / 4.0;
        color = mix(old, old * 0.16 + vec3(0.018, 0.016, 0.02), min(burnt, 1.0));
        float heat = clamp(vLook.z * 1.5 - r * 1.1 - (1.0 - max(arm, core)) * 0.9, 0.0, 1.0) * step(0.2, max(arm, core));
        hot = heat < 0.04 ? vec3(0.0) : heat < 0.22 ? vec3(0.34, 0.05, 0.02) : heat < 0.48 ? vec3(0.85, 0.24, 0.04) : heat < 0.75 ? vec3(1.0, 0.6, 0.16) : vec3(1.0, 0.93, 0.72);
    }
    else {
        float edge = r + (noise(way.xz * 0.05 + seed) - 0.5) * 0.4, burnt = clamp(smoothstep(0.95, 0.35, edge) * vLook.y + (fine - 0.5) * 0.3, 0.0, 1.0);
        color = mix(old, old * 0.2 + vec3(0.015), floor(burnt * 4.0 + 0.5) / 4.0);
        float heat = clamp(vLook.z * 1.3 - edge * 1.2, 0.0, 1.0);
        hot = heat < 0.05 ? vec3(0.0) : heat < 0.25 ? vec3(0.34, 0.05, 0.02) : heat < 0.5 ? vec3(0.85, 0.24, 0.04) : heat < 0.78 ? vec3(1.0, 0.6, 0.16) : vec3(1.0, 0.93, 0.72);
    }
#ifdef GLOW
    if (hot == vec3(0.0)) {
        discard;
    }
    outColor = vec4(hot, 1.0);
#else
    // Only so much brighter that no colour gets there before the others: blood stays red.
    float most = max(color.r / old.r, max(color.g / old.g, color.b / old.b));
    color = most > 4.0 ? mix(old, color, 3.0 / (most - 1.0)) : color;
    vec3 gain = color / old;
#ifdef SECOND
    gain = clamp(gain * 0.5, 1.0, 2.0);
#else
    gain = clamp(gain, 0.0, 2.0);
#endif
    if (all(lessThan(abs(gain - 1.0), vec3(0.01)))) {
        discard;
    }
    float all3 = min(1.0, min(gain.r, min(gain.g, gain.b)));
    outColor = vec4(gain - all3, all3);
#endif
}`;
