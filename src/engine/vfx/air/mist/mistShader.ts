import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
import { VEIL_INPUT } from "@/engine/view3d/pipeline/Veil";
import { CLOUD_LIGHT } from "../scene";
import { FLOW_RANGE, FULLEST } from "./MistField";
/** Seconds in which the heaps run along with the air before they take their old places again. Two patterns take turns, so nobody sees it. */
export const STREAM_SECONDS = 1.5;
/** So much finer than the heaps are the shreds in them, and so much wider the banks. */
export const SHREDS = 2.63;
export const BANKS = 0.21;
export const MIST_VERTEX = `
precision highp float;
in vec3 position;
void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
/**
 * Looks from what is seen at a pixel towards the viewer through all the fog or sand above it. Its amount comes from `MistField`: every step
 * looks there on its own, so that a hole has walls and heaps stand in front of each other, whichever way one looks.
 */
export const createMistFragment = (): string => `
precision highp float;
precision highp int;
precision highp sampler3D;
${SURFACE_INPUT}
${VEIL_INPUT}
${CLOUD_LIGHT}
uniform vec3 uSunDirection;
uniform sampler3D uBillows;
uniform sampler2D uField;
/** One divided by the size of the map in world units, height of the highest floor */
uniform vec3 uFieldScale;
/** How much there is, 0..1, its depth in world units, the most of the background that it hides, and how torn it is */
uniform vec4 uMist;
uniform vec3 uAlbedo;
/** The way in which its shreds are drawn out, how far, and one divided by the size of the noise */
uniform vec4 uGrain;
/** How far the wind has carried the heaps, the shreds in them and the banks, each in its own noise, and the time of the streams */
uniform vec4 uDrift;
/** Heights of the steps above the ground in depths of the fog: each of them stands for as much of it as the others */
uniform float uLevels[STEPS];
layout(location = 0) out vec4 fragColor;
const float SHREDS = ${SHREDS.toFixed(2)};
/** How full it is at a place in the space of the noise, around 0. */
float heapsAt(vec3 q) {
    vec2 broad = textureLod(uBillows, vec3(q.x - uDrift.x, q.yz), 0.0).rg;
#if STEPS > 3
    float fine = textureLod(uBillows, q * SHREDS + vec3(0.37 - uDrift.y, 0.37, 0.37), 0.0).r;
    return mix(broad.r, fine, 0.32) * 0.85 + broad.g * 0.45 - 0.76;
#else
    return broad.r * 0.85 + broad.g * 0.45 - 0.76;
#endif
}
void main() {
    ivec2 at = seenAt();
    float depth = texelFetch(uDepth, at, 0).r;
    if (depth >= 1.0) {
        discard;
    }
    vec3 foot = placeAt(vec2(at) + 0.5, depth * uEye.w);
    float rise = max(uBack.y, 0.2), floorY = textureLod(uField, foot.xz * uFieldScale.xy, 0.0).a * uFieldScale.z;
    // Below its floor it is thicker still: hollows are full of it. What stands high looks out.
    float above = max(foot.y - floorY, -1.1 * uMist.y) / uMist.y, whole = uMist.y / rise * exp(-above) * ${(1 / 560).toFixed(5)};
    float sum = 0.0, sunny = 0.0, high = 0.0, heaped = 0.0;
    vec3 way = vec3(uGrain.x, 0.0, uGrain.y);
    vec2 across = vec2(-uGrain.y, uGrain.x);
    for (int i = 0; i < STEPS; i++) {
        vec3 p = foot + uBack * (uLevels[i] * uMist.y / rise);
        vec4 here = textureLod(uField, p.xz * uFieldScale.xy, 0.0);
        float share = here.r * ${FULLEST.toFixed(1)};
        if (share < 0.01) {
            continue;
        }
        heaped += max(0.0, share - 1.0);
        // The edge of a hole is clear air already.
        share *= min(1.0, sqrt(share));
        vec3 q = vec3(dot(p.xz, uGrain.xy) / uGrain.z, p.y * 1.25, dot(p.xz, across)) * uGrain.w;
        vec2 flow = (here.gb * 255.0 - 128.0) * ${(FLOW_RANGE / 127).toFixed(5)};
        float heaps;
        if (dot(flow, flow) > 90.0) {
            // It streams there: the heaps go along with the air for a while, then others take over.
            vec3 stream = vec3(dot(flow, uGrain.xy) / uGrain.z, 0.0, dot(flow, across)) * uGrain.w * ${STREAM_SECONDS.toFixed(2)};
            float turn = fract(uDrift.w), other = fract(uDrift.w + 0.5);
            heaps = mix(heapsAt(q - stream * (turn - 0.5)), heapsAt(q - stream * (other - 0.5) + vec3(0.0, 0.31, 0.0) * min(1.0, dot(flow, flow) / 20000.0)), abs(turn * 2.0 - 1.0));
        }
        else {
            heaps = heapsAt(q);
        }
        // Whole banks of it with thin air between them.
        float bank = textureLod(uBillows, vec3(q.x * ${BANKS} - uDrift.z, 0.4, q.z * ${BANKS}), 0.0).g - 0.5;
        float full = clamp(uMist.x + heaps * uMist.w + bank * 1.1, 0.0, 1.5) * share * exp(above + uLevels[i] - (p.y - here.a * uFieldScale.z) / uMist.y);
#ifdef LIT
        // Light from above reaches the tops of the heaps, and the hollows between them less.
        float over = clamp(uMist.x + heapsAt(q + uSunDirection.xyz * vec3(1.0, 1.25, 1.0) * 130.0 * uGrain.w) * uMist.w + bank * 1.1, 0.0, 1.5);
        float lit = exp(-1.1 * over);
#else
        float lit = 0.45;
#endif
        sum += full;
        sunny += full * lit;
        high += full * (uLevels[i] - 0.7);
    }
    sum = max(sum, 1e-4);
    // What has been pushed together hides more than fog that lies still ever does: it is the rim around a hole.
    float most = mix(uMist.z, 0.86, min(1.0, 1.3 * heaped / float(STEPS))), cover = most * (1.0 - exp(-sum / float(STEPS) * whole / most));
    if (cover < 0.004) {
        discard;
    }
    vec3 color = softWhite(uAlbedo * cloudLight(clamp(sunny / sum, 0.0, 1.0), clamp(high / sum, -1.0, 1.0)));
    fragColor = vec4(color * cover, cover);
}`;
