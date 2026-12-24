import { LAND_TONES } from '@/engine/vfx/terrain/paint/landTones';
import { RIPPLE_CELL } from '@/engine/vfx/terrain/water/Ripples';
import { Find } from './growthPlan';
import { BANK_GROUND } from './plantShader';
import { tones } from './tones';
/** Wood that has lain in the water and in the sun for long. */
const DRIFTWOOD = [0x2e2822, 0x494037, 0x65594c, 0x827463, 0x9f907c, 0xb9ab95, 0xd1c5b0, 0xe6ddcb];
/** What lies at the bank and floats in front of it, see `createFindGeometry`. */
export const FIND_VERTEX_SHADER = `
in vec3 position;
in vec3 aNormal;
in vec4 aRoot;
in vec4 aLook;
in vec2 aPart;
uniform float uTime;
uniform highp sampler2D uRipples;
uniform vec4 uRippleGrid;
/** See BEACH. */
uniform vec4 uTide;
${BANK_GROUND}
out vec3 vPoint;
out vec3 vFace;
out vec2 vPart;
out float vAbove;
flat out vec4 vLook;
/** Height of the waves that ships and shells make, at the middle of the thing and to both sides. */
float waveAt(vec2 p) {
    vec2 cell = vec2(p.x - p.y, -p.x - p.y) * ${(Math.SQRT1_2 / RIPPLE_CELL).toFixed(7)} - uRippleGrid.xy;
    return any(lessThan(cell, vec2(1.0))) || any(greaterThan(cell, uRippleGrid.zw - 2.0)) ? 0.0 : textureLod(uRipples, cell / uRippleGrid.zw, 0.0).x;
}
void main() {
    vec3 place = position, face = aNormal;
    float kind = aLook.x;
    vec4 g = groundNear(aRoot.xz);
    bool isGone = isBuilt(aRoot.xz) > 0.5;
    if (kind >= ${Find.Pad}.0) {
        // It floats: up and down with the waves, and a little to and fro.
        float turn = aLook.y * 6.2832, here = waveAt(aRoot.xz), swell = (0.35 + 1.3 * uTide.z) * sin(uTime * 1.1781 + turn);
        vec2 slope = vec2(waveAt(aRoot.xz + vec2(28.0, 0.0)) - here, waveAt(aRoot.xz + vec2(0.0, 28.0)) - here) / 28.0;
        slope += (0.012 + 0.05 * uTide.z) * vec2(sin(uTime * 0.8836 + turn * 3.0), cos(uTime * 0.9817 + turn * 5.0));
        place.y += clamp(here, -8.0, 8.0) + swell + dot(position.xz - aRoot.xz, clamp(slope, -0.35, 0.35));
        place.xz += (1.2 + 3.0 * uTide.z) * vec2(sin(uTime * 0.2945 + turn), cos(uTime * 0.3927 + turn));
        face = normalize(face - vec3(slope.x, 0.0, slope.y) * face.y);
    }
    else {
        // Lies in the hole that a shell has dug, or is thrown away by it.
        place.y += clamp(g.r, -60.0, 0.0);
        isGone = isGone || g.r < -26.0;
    }
    vPoint = position;
    vFace = face;
    vPart = aPart;
    vAbove = position.y - aRoot.y;
    vLook = aLook;
    gl_Position = isGone ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(place, 1.0);
}`;
export const FIND_FRAGMENT_SHADER = `
uniform highp sampler2D uNoise;
uniform vec2 uPixel3;
/** Snow, wetness, rain, snowfall. */
uniform vec4 uClimate;
in vec3 vPoint;
in vec3 vFace;
in vec2 vPart;
in float vAbove;
flat in vec4 vLook;
${tones('GRIT', LAND_TONES.ROCK)}
${tones('MOSS_', LAND_TONES.MOSS)}
${tones('GREY', DRIFTWOOD)}
vec3 toneOf(vec3 low, vec3 high, float share) {
    return mix(low, high, smoothstep(0.15, 0.85, share));
}
#define PICK(ramp, tone) toneOf(ramp[int(clamp(tone, 0.0, 6.99))], ramp[min(7, int(clamp(tone, 0.0, 6.99)) + 1)], fract(clamp(tone, 0.0, 6.99)))
void main() {
    int kind = int(vLook.x + 0.5);
    float edge = length(vPart), around = atan(vPart.y, vPart.x);
    if (kind == ${Find.Pad}) {
        // A round leaf with a cut to its middle.
        float cut = abs(mod(around - vLook.y * 6.2832 + 3.1416, 6.2832) - 3.1416);
        if (edge > 0.96 - 0.05 * sin(around * 5.0 + vLook.z * 9.0) || (cut < 0.3 && edge > 0.12)) {
            discard;
        }
    }
    else if (kind == ${Find.Flower} && edge > 0.62 + 0.36 * abs(cos(around * 3.5))) {
        discard;
    }
#ifndef SHADOW
    vec4 grain = textureLod(uNoise, (vPoint.xz + vPoint.y * vec2(0.7, -1.1)) / 340.0, 0.0), broad = textureLod(uNoise, (vPoint.xz + vPoint.y) / 1500.0, 0.0);
    vec3 normal = normalize(vFace), color;
    float gloss = 0.05;
    int id = int(vLook.w + 0.5);
    if (kind == ${Find.Stone}) {
        color = PICK(GRIT, 3.9 + 1.8 * (vLook.z - 0.5) + 1.7 * (grain.g - 0.5) + 1.2 * (broad.g - 0.5));
        color = mix(color, color * vec3(0.92, 0.98, 1.08), vLook.y);
        // Moss in cushions on top, on every second one, and the bare stone looks out between them.
        float moss = smoothstep(0.62, 0.72, normal.y * 0.34 + grain.g * 0.55 + 0.25 * broad.g + 0.24 * (vLook.y - 0.5)) * step(0.45, vLook.z);
        color = mix(color, PICK(MOSS_, 0.3 + 2.4 * grain.b + 0.9 * normal.y), 0.85 * moss);
        float damp = smoothstep(4.5, 0.5, vAbove - vLook.z * 2.0);
        color *= 1.0 - 0.4 * damp;
        gloss = 0.5 * damp;
    }
    else if (kind == ${Find.Wood}) {
        float fibre = textureLod(uNoise, vec2(vPart.x / 620.0, vPart.y * 0.37 + vLook.y), 0.0).g;
        color = PICK(GREY, 3.7 + 2.6 * (fibre - 0.5) + 1.0 * (grain.g - 0.5) - 1.6 * smoothstep(0.8, 0.95, fibre));
    }
    else if (kind == ${Find.Pad}) {
        float rib = abs(fract(around * 1.75 + vLook.z) - 0.5);
        color = mix(vec3(0.17, 0.36, 0.17), vec3(0.42, 0.58, 0.24), clamp(0.35 + 0.5 * vLook.z + 0.35 * (grain.g - 0.5) + 0.2 * smoothstep(0.1, 0.4, rib), 0.0, 1.0));
        color = mix(color, vec3(0.5, 0.33, 0.2), smoothstep(0.84, 0.97, edge) * step(0.45, vLook.y));
        gloss = 0.35;
        id = 0;
    }
    else if (kind == ${Find.Flower}) {
        color = edge < 0.3 ? vec3(0.95, 0.76, 0.25) : mix(vec3(0.98, 0.96, 0.95), vec3(0.95, 0.66, 0.78), step(0.5, vLook.y) * (0.35 + 0.65 * edge));
        id = 0;
    }
    else {
        // Snow on top, blue ice at the edges.
        bool isSide = normal.y < 0.5;
        float lies = smoothstep(0.98, 0.6, vPart.x + 0.35 * (grain.g - 0.5));
        color = isSide ? mix(vec3(0.36, 0.58, 0.68), vec3(0.62, 0.8, 0.86), grain.g) : mix(vec3(0.68, 0.82, 0.88), vec3(0.9, 0.95, 0.98), lies) * (0.93 + 0.1 * broad.g);
        gloss = isSide ? 0.45 : 0.3 * (1.0 - lies);
        id = 0;
    }
    color *= 1.0 - 0.22 * uClimate.y;
    gloss = max(gloss, 0.4 * uClimate.y);
    if (kind <= ${Find.Wood} && uClimate.x > 0.0) {
        float lies = smoothstep(1.02 - uClimate.x, 1.22 - uClimate.x, normal.y * 0.8 + 0.3 * grain.g);
        color = mix(color, vec3(0.88, 0.93, 0.97), lies);
        gloss *= 1.0 - lies;
    }
    writeSurface(color, normal, gloss, 0.0, id);
#endif
}`;
