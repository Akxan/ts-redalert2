import { SURFACE_INPUT } from "@/engine/view3d/material/surface.glsl";
import { AIR_NOISE } from "../glow/glowShader";
/** Places inside of a cloud that glow at the same time. */
export const GLOWS = 5;
/** World units: a deck as wide as this has clouds of natural size. */
const CLOUD_RADIUS = 1900;
/** Looks through the deck along the line of sight and gathers what the vapour there throws back. STEPS = how often it looks. */
export const CLOUD_SHADER = `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
${SURFACE_INPUT}
uniform sampler3D uNoise;
/** Middle of the deck at half its height, and its radius. */
uniform vec4 uDeck;
/** Half its height, how much of it is there, its turn in radians, seconds since it began. */
uniform vec4 uState;
/** Middle of the canvas, and pixels of the picture per pixel of it. */
uniform vec3 uGrid;
/** What glows in it: place relative to the middle, brightness. */
uniform vec4 uGlows[${GLOWS}];
/** Light of the sky above it, 1 = day. */
uniform float uDay;
layout(location = 0) out vec4 outColor;
${AIR_NOISE}
const vec3 TONES[7] = vec3[7](vec3(0.035, 0.043, 0.07), vec3(0.065, 0.08, 0.12), vec3(0.105, 0.13, 0.185), vec3(0.165, 0.2, 0.265), vec3(0.25, 0.3, 0.37), vec3(0.37, 0.43, 0.5), vec3(0.52, 0.59, 0.65));
vec2 turned(vec2 p, float angle) {
    float s = sin(angle), c = cos(angle);
    return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
}
/** @param p Relative to the middle, 1 = the radius. y: -1 = its base .. 1 = its top */
float vapour(vec3 p, float fine) {
    float r = length(p.xz);
    // It is wound up like a spring, and all of it turns.
    vec2 q = turned(p.xz, uState.z + 1.7 * (1.0 - r) * (1.0 - r));
    float time = uState.w, big = texture(uNoise, vec3(q.x * 0.66, p.y * 0.13 + time * 0.012, q.y * 0.66)).r;
    float arms = 0.5 + 0.5 * cos((atan(q.y, q.x) + 1.5 * r) * 3.0);
    // Flat below, heaped above, highest around the middle, with an eye that sinks in.
    float dome = 1.0 - 0.5 * r * r - 0.75 * exp(-r * r * 22.0), base = smoothstep(-1.0, -0.82, p.y + (big - 0.45) * 0.25);
    float top = 1.0 - smoothstep(dome - 1.0, dome + 0.1, p.y);
    float body = base * top * (1.0 - smoothstep(0.5, 1.0, r + (0.5 - arms) * 0.34 * r));
    float d = body * 1.25 - 1.3 + big * 1.5 + arms * 0.3 * r;
    if (d > -0.5) {
        d += (texture(uNoise, vec3(q.x * 2.1, p.y * 0.38 - time * 0.03, q.y * 2.1)).g - 0.5) * fine;
    }
    // It ends before the drum does in which one looks for it.
    d -= smoothstep(0.8, 1.0, r) * 1.3 + (1.0 - smoothstep(-1.0, -0.84, p.y)) * 0.9;
    // It gathers out of nothing, first where it is densest, and falls apart the other way round.
    return d - (1.0 - uState.y) * 1.3;
}
void main() {
    outColor = vec4(0.0);
    vec2 seen = (gl_FragCoord.xy - uGrid.xy) * uGrid.z * uFrame.z;
    // Far enough in front of the deck, whose middle is the origin.
    vec3 from = uRight * seen.x + uUp * seen.y + uBack * (uDeck.w * 2.0 + uState.x * 2.0), dir = -uBack;
    // The part of the line of sight that lies in the flat drum around the deck.
    float a = max(dot(dir.xz, dir.xz), 0.0001), b = dot(from.xz, dir.xz), c = dot(from.xz, from.xz) - uDeck.w * uDeck.w, root = b * b - a * c;
    if (root <= 0.0) {
        return;
    }
    float enter = (-b - sqrt(root)) / a, leave = (-b + sqrt(root)) / a, t0 = (-uState.x - from.y) / dir.y, t1 = (uState.x - from.y) / dir.y;
    enter = max(enter, min(t0, t1));
    leave = min(leave, max(t0, t1));
    if (leave <= enter) {
        return;
    }
    float grain = bayer(ivec2(gl_FragCoord.xy));
    float size = (leave - enter) / float(STEPS), at = enter + size * (0.25 + 0.5 * grain);
    float through = 1.0, bright = 0.0;
    vec3 glow = vec3(0.0);
    // A small one is a big one seen from far away.
    vec3 scale = vec3(1.0 / uDeck.w, 1.0 / uState.x, 1.0 / uDeck.w);
    float small = ${CLOUD_RADIUS.toFixed(1)} / uDeck.w;
    for (int i = 0; i < STEPS; i++, at += size) {
        vec3 place = from + dir * at, p = place * scale;
        float d = vapour(p, 1.0);
        if (d <= 0.0) {
            continue;
        }
        float thick = 1.0 - exp(-d * size * 0.021 * small);
        // Light comes from above and from the left, as everywhere.
        float open = clamp((d - vapour(p + vec3(-0.1, 0.36, 0.03), 0.55)) * 1.2 + 0.22, 0.0, 1.0);
        float light = open * (0.35 + 0.65 * smoothstep(-0.8, 0.7, p.y));
        bright += through * thick * light;
        for (int k = 0; k < ${GLOWS}; k++) {
            if (uGlows[k].w > 0.0) {
                vec3 way = (place - uGlows[k].xyz) * small;
                float near = exp(-dot(way, way) / 42000.0) + 0.2 * exp(-dot(way, way) / 360000.0);
                glow += through * thick * near * uGlows[k].w * vec3(0.62, 0.78, 1.0) * (0.3 + 1.1 * open);
            }
        }
        through *= 1.0 - thick;
        if (through < 0.03) {
            break;
        }
    }
    float cover = 1.0 - through;
    // Rags at the edge, no veil: a few steps from there to the thick of it.
    cover = floor(smoothstep(0.06, 0.8, cover) * 5.0 + grain * 0.9) / 5.0;
    if (cover <= 0.0) {
        return;
    }
    bright = bright / max(1.0 - through, 0.05) * (0.55 + 0.45 * uDay);
    int tone = int(clamp(floor(bright * 9.0 + (grain - 0.5) * 0.8), 0.0, 6.0));
    vec3 color = TONES[tone];
    float shine = max(glow.r, max(glow.g, glow.b));
    float level = floor(min(shine * 1.5, 1.25) * 7.0 + grain) / 7.0;
    color += glow / max(shine, 0.001) * level * (0.35 + 0.65 * smoothstep(0.0, 0.5, level)) + vec3(1.0, 0.98, 0.94) * smoothstep(0.75, 1.25, level) * 0.45;
    // One still sees what goes on below it.
    cover = min(cover, 0.88);
    outColor = vec4(min(color, 1.0) * cover, cover);
}`;
export const HANG_VERTEX = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec4 uDeck;
uniform vec4 uState;
in vec2 aCorner;
void main() {
    float tall = uDeck.w * length(uUp.xz) + uState.x * abs(uUp.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(uDeck.xyz + (uRight * aCorner.x * uDeck.w + uUp * aCorner.y * tall) * 1.02, 1.0);
}`;
/** Hangs the painted deck up in its place. */
export const HANG_FRAGMENT = `
precision highp float;
precision highp int;
precision highp sampler2D;
${SURFACE_INPUT}
uniform sampler2D uCanvas;
uniform vec3 uGrid;
/** Pixel on which its middle lies, and how far that is from the camera. */
uniform vec3 uMiddle;
out vec4 outColor;
void main() {
    vec2 cell = floor((gl_FragCoord.xy - uMiddle.xy) / uGrid.z + uGrid.xy);
    // What stands in front of it hides it.
    if (any(lessThan(cell, vec2(0.0))) || any(greaterThanEqual(cell, uGrid.xy * 2.0)) || distanceAt(ivec2(gl_FragCoord.xy)) < uMiddle.z) {
        discard;
    }
    outColor = texelFetch(uCanvas, ivec2(cell), 0);
    if (outColor.a <= 0.0) {
        discard;
    }
}`;
