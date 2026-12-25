import { SUN_DIRECTION } from '../../light/Sun';
/** Seconds in which a crystal grows, and in which it breaks off. */
export const GROWS = 3.5, BREAKS = 0.28;
const vec3 = (color: number): string => `vec3(${[color >> 16, color >> 8 & 255, color & 255].map((part) => (part / 255).toFixed(3)).join(', ')})`;
/** Four tones per look, from the foot in the dark rock to the edge that catches the light: sapphire, emerald, amethyst, ruby, rock. */
export const GEM_TONES: readonly number[] = [
    0x0a1c48, 0x1c54b4, 0x56a4e4, 0xd8f0fc,
    0x06332c, 0x167a54, 0x50ba86, 0xd6f4dc,
    0x26114e, 0x6432b0, 0xa278da, 0xeadcf8,
    0x4a0a20, 0xac2448, 0xdc6a7a, 0xf8d8d6,
    0x2c2a38, 0x4a4757, 0x6f6c7d, 0x9a97a6,
];
/** The same for shaders. */
export const GEM_RAMPS = `const vec3 TONES[${GEM_TONES.length}] = vec3[](${GEM_TONES.map(vec3).join(', ')});`;
/**
 * One stone: a foot of six corners in the ground, a shoulder of six, and a tip. The numbers of the stone make a crystal or a broken
 * rock of it, and the corners are moved by chance, so that no two are alike. LOOSE = the same stones when they have broken off:
 * somebody else tells where they are and how they have turned since then, see `LooseGems`.
 */
export const GEM_VERTEX = `
in vec4 aCorner;
in vec4 aAxis;
#ifdef LOOSE
in vec3 aPlace;
in vec4 aTurn;
/** Snow, dust, and the number and the look that aPlace and aShown have in the field. */
in vec4 aLoose;
out vec3 vTurned;
flat out vec2 vCover;
#else
in vec4 aPlace;
in vec4 aShown;
#endif
uniform float uTime;
uniform float uLeastShadow;
out vec3 vInside;
out float vAlong;
flat out float vFacet;
flat out vec4 vStone;
float chance(float seed, float number) {
    uint h = floatBitsToUint(seed) * 1664525u + uint(number) * 1013904223u;
    h = (h ^ (h >> 15)) * 2246822519u;
    h = (h ^ (h >> 13)) * 3266489917u;
    return float((h ^ (h >> 16)) >> 8) / 16777216.0;
}
void main() {
#ifdef LOOSE
    float shown = 1.0, seed = aLoose.z, kind = aLoose.w;
#else
    float age = uTime - aShown.z;
    // The clock starts again now and then.
    age += age < -1024.0 ? 2048.0 : 0.0;
    float shown = mix(aShown.x, aShown.y, smoothstep(0.0, aShown.y > aShown.x ? ${GROWS.toFixed(2)} : ${BREAKS.toFixed(2)}, age));
    float seed = aPlace.w, kind = aShown.w;
#endif
    float height = aAxis.z, radius = aAxis.w, ring = aCorner.z, number = aCorner.w;
    bool isRock = kind > 3.5, isTip = ring > 1.5;
#ifdef SHADOW
    if (max(height, isRock ? radius : 0.0) * shown < uLeastShadow) {
#else
    if (shown < 0.01) {
#endif
        gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        return;
    }
    vec3 axis = normalize(vec3(aAxis.x, 1.0, aAxis.y));
    vec3 side = normalize(cross(axis, vec3(cos(seed * 6.2832), 0.01, sin(seed * 6.2832)))), other = cross(axis, side);
    vec2 flatWay = isTip ? (vec2(chance(seed, 21.0), chance(seed, 22.0)) - 0.5) * (isRock ? 0.4 : 0.9) : aCorner.xy * (0.84 + 0.32 * chance(seed, number));
    float rise;
    if (isRock) {
        flatWay *= ring > 0.5 && !isTip ? 0.5 + 0.38 * chance(seed, number + 7.0) : 1.0;
        // It comes up out of the earth and goes back into it as it is.
        rise = (isTip ? 0.98 : ring > 0.5 ? 0.55 + 0.45 * chance(seed, number + 13.0) : -0.35) * height - (1.0 - shown) * height * 1.3 - (ring < 0.5 ? 3.0 : 0.0);
    }
    else {
        // What is left of a broken one is a stump, as wide as it was.
        float whole = smoothstep(0.25, 0.75, shown);
        flatWay *= smoothstep(0.0, 0.2, shown) * (ring < 0.5 ? 0.9 : 1.0);
        rise = isTip ? shown * height * mix(0.82, 1.0, whole) : ring > 0.5 ? shown * height * (mix(0.8, 0.6, whole) + 0.2 * chance(seed, number + 7.0)) : -0.12 * height - 2.0;
    }
    vec3 inside = side * flatWay.x * radius + other * flatWay.y * radius * (isRock ? 0.7 : 0.78) + axis * rise;
    vInside = inside;
    vAlong = clamp(rise / height, 0.0, 1.0);
    vFacet = chance(seed, number + 31.0);
    vStone = vec4(kind, seed, height * shown, 0.0);
#ifdef LOOSE
    vCover = aLoose.xy;
    inside += 2.0 * cross(aTurn.xyz, cross(aTurn.xyz, inside) + aTurn.w * inside);
    vTurned = inside;
#endif
    gl_Position = projectionMatrix * (viewMatrix * vec4(aPlace.xyz + inside, 1.0));
}`;
export const GEM_FRAGMENT = `
in vec3 vInside;
in float vAlong;
flat in float vFacet;
flat in vec4 vStone;
#ifdef LOOSE
in vec3 vTurned;
flat in vec2 vCover;
#endif
uniform vec4 uClimate;
uniform vec2 uFrost;
uniform vec2 uPixel3;
const vec3 SUN = vec3(${SUN_DIRECTION.toArray().map((part) => part.toFixed(4)).join(', ')});
${GEM_RAMPS}
const vec3 SNOW = ${vec3(0xe8eff9)}, SAND = ${vec3(0xc2a06c)}, ICE = ${vec3(0xbfdcec)}, DULL = ${vec3(0x6b7080)}, MILK = ${vec3(0xedf0f2)};
vec3 toneOf(int look, float share) {
    float at = clamp(share, 0.0, 0.999) * 3.0;
    int first = int(at);
    return mix(TONES[look * 4 + first], TONES[look * 4 + first + 1], at - float(first));
}
/** Grains of about 6 cm that stay where they are on the stone. */
float grain(vec3 p, float seed) {
    vec3 q = floor(p / 3.0);
    return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719)) + seed * 50.0) * 43758.5453);
}
void main() {
#ifndef SHADOW
#ifdef LOOSE
    vec3 n = normalize(cross(dFdx(vTurned), dFdy(vTurned)) + vec3(0.0, 0.000001, 0.0));
    // Nothing drifts against the foot of something that lies.
    float snow = vCover.x, dust = vCover.y, drift = -99.0;
#else
    vec3 n = normalize(cross(dFdx(vInside), dFdy(vInside)) + vec3(0.0, 0.000001, 0.0));
    float snow = uClimate.x, dust = uFrost.y, drift = snow;
#endif
    int look = int(vStone.x + 0.5);
    float seed = vStone.y, height = vStone.z, wet = uClimate.y;
    vec3 color;
    float gloss, glow = 0.0;
    if (look == 4) {
        color = toneOf(look, 0.24 + 0.34 * max(n.y, 0.0) + 0.16 * vFacet + 0.14 * seed) * (1.0 - 0.32 * wet);
        gloss = 0.12 + 0.5 * wet;
    }
    else {
        // Light goes through: the side away from the sun shines from inside, most of all near the tip.
        float away = max(0.0, -dot(n, SUN)), far = smoothstep(1.5, 6.0, uPixel3.x);
        color = toneOf(look, 0.12 + 0.42 * vAlong + 0.24 * vFacet + 0.12 * away + 0.14 * far - 0.05 * wet + 0.12 * (fract(seed * 57.31) - 0.5));
        // Some of them are milky, and at the foot all are dull and full of the rock they come out of.
        color = mix(color, mix(DULL, MILK, 0.7 * vAlong + 0.3 * vFacet), 0.5 * smoothstep(0.68, 1.0, fract(seed * 23.17)));
        color = mix(toneOf(4, 0.2 + 0.3 * vFacet), color, 0.35 + 0.65 * smoothstep(0.02, 0.34, vAlong));
        gloss = 0.8 + 0.15 * wet;
        glow = min(0.75, 0.06 + 0.3 * vAlong * vAlong + 0.36 * away + 0.12 * far);
    }
    float speck = grain(vInside, seed), top = max(n.y, 0.0);
    color = mix(color, SAND, dust * (0.25 + 0.5 * top) * step(speck, 0.35 + 0.65 * dust));
    color = mix(color, ICE, uFrost.x * 0.35);
    // Snow stays first on what is wide and level, and it drifts against the foot of everything.
    float cover = snow * (look == 4 ? 1.15 : 0.95) + (speck - 0.5) * 0.16 + (vStone.z - 24.0) * 0.004;
    if (snow > 0.02 && (n.y > mix(1.08, look == 4 ? 0.3 : 0.44, cover) || vInside.y < drift * (3.0 + 6.0 * speck))) {
        color = SNOW * (0.94 + 0.06 * speck);
        gloss = 0.1;
        glow *= 0.2;
    }
    writeSurface(color, n, gloss, glow, 0);
#endif
}`;
