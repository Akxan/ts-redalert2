import { LAND_TONES } from '../../terrain/paint/landTones';
import { StoneFace } from './splitStone';
/** The ramps that stones need, dark to light, in the colours of the land and its cliffs. */
const RAMPS = { ROCKY: LAND_TONES.ROCK, STONY: LAND_TONES.STONE, EARTHY: LAND_TONES.EARTH, GRASSY: LAND_TONES.GRASS_SUN, MOSSY: LAND_TONES.MOSS, ASPHALT: LAND_TONES.PAVING, SNOWY: LAND_TONES.SNOW };
/** What the skin of a thing that is no stone is made of. */
export enum Fabric {
    Wood = 0,
    Asphalt = 1
}
const toVector = (color: number): string => `vec3(${[16, 8, 0].map((shift) => ((color >> shift & 255) / 255).toFixed(4)).join(', ')})`;
const PAINT = `
${Object.keys(RAMPS).map((name, row) => `const int ${name} = ${row};`).join('\n')}
const vec3 TONES[${Object.keys(RAMPS).length * 8}] = vec3[](${Object.values(RAMPS).flat().map(toVector).join(', ')});
/** World units per art pixel. */
uniform vec2 uPixel3;
/** The light that the map has here. */
flat in vec3 vTint;
/** A tone of a ramp, 0 dark .. 7 light, in fields with soft borders. */
vec3 ink(int ramp, float tone) {
    float at = clamp(tone, 0.0, 7.0);
    int low = min(6, int(at));
    return mix(TONES[ramp * 8 + low], TONES[ramp * 8 + low + 1], smoothstep(0.15, 0.85, at - float(low)));
}
/** Rock that has just broken has never seen sun or rain: lighter and cleaner, like the walls that it came from. */
vec3 rockAt(float tone, float bright) {
    return mix(ink(ROCKY, tone), ink(STONY, tone - 0.35 + 0.5 * bright), bright);
}
float dice(vec2 cell) {
    return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
}
/** Soft lumps, 0..1. */
float lumps(vec2 p) {
    vec2 cell = floor(p), part = p - cell;
    part *= part * (3.0 - 2.0 * part);
    return mix(mix(dice(cell), dice(cell + vec2(1.0, 0.0)), part.x), mix(dice(cell + vec2(0.0, 1.0)), dice(cell + 1.0), part.x), part.y);
}
float lumps(vec3 p) {
    return lumps(vec2(p.x + p.y * 0.83, p.z - p.y * 0.61));
}
`;
/** The light of a cell comes from the `LightGrid` as one number. */
const TINT = `
flat out vec3 vTint;
vec3 unpackTint(float tint) {
    return mod(floor(vec3(tint, tint / 256.0, tint / 65536.0)), 256.0) * ${(1.99 / 255).toFixed(6)};
}`;
/**
 * One instance = one stone.
 * aFace   kind of the face, a number 0..1 of its own
 * aPlace  middle in the world, size
 * aTurn   rotation as a quaternion
 * aLook   a number 0..1 of its own, fresh (1) .. grey (0) .. mossy (-1), snow and ice, water and dust, both packed by packShares
 * aMore   height of the ground in the world, number for the outline, what its skin is made of, light of the map
 */
export const STONE_VERTEX_SHADER = `
${TINT}
in vec3 position;
in vec3 normal;
in vec2 aFace;
in vec4 aPlace;
in vec4 aTurn;
in vec4 aLook;
in vec4 aMore;
/** Place on the stone in world units, and height above the ground. */
out vec4 vOwn;
flat out vec3 vNormal;
flat out vec2 vFace;
flat out vec4 vLook;
/** Ice, dust, number for the outline, skin. */
flat out vec4 vMore;
vec3 turned(vec4 q, vec3 v) {
    return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
void main() {
    vec3 own = position * aPlace.w, place = turned(aTurn, own) + aPlace.xyz;
    vOwn = vec4(own, place.y - aMore.x);
    vNormal = turned(aTurn, normal);
    vFace = aFace;
    vLook = vec4(aLook.xy, floor(aLook.z) / 128.0, floor(aLook.w) / 128.0);
    vMore = vec4(fract(aLook.zw) * 64.0 / 63.0, aMore.yz);
    vTint = unpackTint(aMore.w);
    gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
}`;
export const STONE_FRAGMENT_SHADER = `
in vec4 vOwn;
flat in vec3 vNormal;
flat in vec2 vFace;
flat in vec4 vLook;
flat in vec4 vMore;
${PAINT}
void main() {
#ifndef SHADOW
    vec3 own = vOwn.xyz, normal = normalize(vNormal);
    int kind = int(vFace.x + 0.5);
    float seed = vLook.x, fresh = max(vLook.y, 0.0), old = max(-vLook.y, 0.0), snow = vLook.z, wet = vLook.w, gloss = 0.0;
    // Single grains as long as a pixel is not larger than one.
    float near = smoothstep(9.0, 4.0, uPixel3.x);
    float broad = lumps(own / 22.0 + seed * 9.0), grain = mix(0.5, lumps(own / 3.6 + seed * 31.0), 0.35 + 0.65 * near);
    vec3 color;
    if (kind == ${StoneFace.Turf}) {
        color = ink(GRASSY, 1.7 + broad * 1.5 + grain * 2.2);
    }
    else if (kind == ${StoneFace.Skin}) {
        color = vMore.w > ${Fabric.Asphalt - 0.5} ? ink(ASPHALT, 1.1 + broad * 0.9 + grain) : ink(EARTHY, 1.2 + broad * 1.5 + grain * 1.3);
    }
    else if (kind == ${StoneFace.Core}) {
        color = ink(EARTHY, 4.0 + broad + grain * 1.4);
    }
    else {
        float tone = (vFace.y - 0.5) * 0.7 + (seed - 0.5) * 0.9, bright = kind == ${StoneFace.Old} ? 0.0 : mix(0.42, 1.0, fresh) * (1.0 - old);
        if (kind == ${StoneFace.Layer}) {
            // The upper side of a layer: flat, with the prints of the one above it.
            tone += 4.1 + (broad - 0.5) * 1.8 + (grain - 0.5) * 1.1;
        }
        else {
            // Layers of different hardness, seen from the side. The soft ones have crumbled a little.
            float way = (own.y + (broad - 0.5) * 7.0) / 9.5 + seed * 9.0, layer = floor(way), inside = way - layer;
            tone += 3.75 + (dice(vec2(layer, 3.7)) - 0.5) * 2.1 + (grain - 0.5) * 1.3 - (inside < 0.16 ? 1.3 : 0.0) + (inside > 0.82 ? 0.55 : 0.0);
            // Fissures that run through all of them.
            float run = own.x * 0.8 + own.z * 0.6 + (broad - 0.5) * 16.0 + own.y * 0.25, crack = abs(fract(run / 41.0 + seed * 5.0) - 0.5) * 41.0;
            tone -= crack < 1.3 && kind == ${StoneFace.Break} ? 1.5 : 0.0;
        }
        // What was the outside of the cliff has been in the weather for ages.
        tone -= kind == ${StoneFace.Old} ? 1.35 + broad * 0.7 : 0.0;
        color = rockAt(tone, bright);
        float lichen = kind == ${StoneFace.Old} ? smoothstep(0.62, 0.74, broad * 0.7 + grain * 0.3) : 0.0;
        color = mix(color, ink(MOSSY, 2.0 + grain * 1.6), 0.55 * lichen);
        if (old > 0.0) {
            // Moss begins low on the ground and on what lies flat, in cushions.
            float damp = clamp(normal.y * 0.8 + 0.25, 0.0, 1.0) * 0.6 + smoothstep(30.0, 0.0, vOwn.w) * 0.5;
            float moss = smoothstep(0.0, 0.14, old * 0.62 + damp * 0.42 - 0.35 - broad * 0.42 - grain * 0.12);
            color = mix(color * (1.0 - 0.1 * old), ink(MOSSY, 1.4 + broad * 1.4 + grain * 1.6), moss * 0.86);
        }
    }
    // Earth clings to what has rolled through it, most of it at the bottom.
    float soiled = smoothstep(11.0 + 9.0 * broad, 1.0, vOwn.w) * 0.72 + smoothstep(0.66, 0.9, broad * 0.8 + seed * 0.25) * 0.4;
    color = mix(color, ink(EARTHY, 2.0 + grain * 1.5), min(0.8, soiled) * (1.0 - 0.5 * fresh));
    if (vMore.y > 0.0) {
        float dusty = vMore.y * (0.35 + 0.65 * clamp(normal.y * 1.6, 0.0, 1.0)) * 1.3 - broad * 0.3 - grain * 0.2;
        color = mix(color, ink(EARTHY, 5.0 + grain), 0.8 * smoothstep(0.0, 0.3, dusty));
    }
    color *= mix(vec3(1.0), vec3(0.62, 0.65, 0.72), wet);
    gloss = 0.5 * wet;
    if (vMore.x > 0.0) {
        color = mix(color, vec3(0.80, 0.89, 0.97), 0.3 * vMore.x);
        gloss = max(gloss, 0.9 * vMore.x);
    }
    if (snow > 0.0) {
        float lying = snow * 1.25 - 0.1 - (1.0 - clamp((normal.y - 0.2) * 1.6, 0.0, 1.0)) * 0.95 + smoothstep(14.0, 0.0, vOwn.w) * 0.4 * snow - broad * 0.42 - grain * 0.16;
        float white = smoothstep(0.0, 0.09, lying);
        color = mix(color, ink(SNOWY, 4.6 + 1.8 * min(1.0, lying * 3.0) + (grain - 0.5) * 0.7), white);
        gloss *= 1.0 - white;
    }
    writeSurface(color * vTint, normal, gloss, 0.0, int(vMore.z + 0.5));
#endif
}`;
/**
 * The gravel and grit between the stones: a skin of its own on the land.
 * position  in the world
 * aLie      how high it lies on the ground, below 0 where none is, the rise of its surface along x and z, light of the map
 */
export const GRIT_VERTEX_SHADER = `
${TINT}
in vec3 position;
in vec4 aLie;
out vec3 vPoint;
out vec3 vLie;
void main() {
    vPoint = position;
    vLie = aLie.xyz;
    vTint = unpackTint(aLie.w);
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
/** World units that blades of grass are bent down by the gravel that lies on them. */
const BURIED_GRASS = 11;
export const GRIT_FRAGMENT_SHADER = `
in vec3 vPoint;
in vec3 vLie;
uniform float uNearer;
uniform sampler2D uRock;
uniform vec2 uRockScale;
/** Snow, ice, water and dust on it, and moss. */
uniform vec4 uCover;
uniform float uOld;
${PAINT}
/** Way to the border of a broken stone, the way from its middle, and a number of its own. Corners instead of round shapes. */
vec4 stoneAt(vec2 p, float kind) {
    vec2 cell = floor(p);
    float first = 9.0, second = 9.0, own = 0.0;
    vec2 way = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 at = cell + vec2(float(i), float(j));
            vec2 d = p - at - 0.15 - 0.7 * vec2(dice(at + kind), dice(at + kind + 41.3));
            float far = max(abs(d.x * 1.1 + d.y * 0.4), abs(d.y * 1.15 - d.x * 0.35)) + 0.2 * length(d);
            if (far < first) {
                second = first;
                first = far;
                way = d;
                own = dice(at + kind + 17.7);
            }
            else {
                second = min(second, far);
            }
        }
    }
    return vec4(second - first, way, own);
}
void main() {
#ifndef SHADOW
    vec2 p = vPoint.xz;
    float rough = lumps(p / 19.0), thick = vLie.x, patchy = lumps(p / 88.0 + 5.0);
    // Pieces the size of a fist, larger ones where they have gathered, and earth and dust in between.
    vec4 coarse = stoneAt(p / 21.0, 1.0);
    bool isEnd = thick < (rough - 0.4) * 9.0;
    // Where it runs out single stones lie in the meadow.
    if (isEnd && (coarse.x < 0.16 || coarse.w > 0.5 + thick * 0.055)) {
        discard;
    }
    vec4 fine = stoneAt(p / 9.0, 5.0), large = patchy > 0.46 ? stoneAt(p / 44.0, 9.0) : vec4(0.0);
    float fresh = textureLod(uRock, p / 256.0 * uRockScale, 0.0).g, share = clamp(thick / 14.0, 0.0, 1.0);
    bool isLarge = !isEnd && large.x > 0.1 && large.w < (patchy - 0.46) * 2.2 * share;
    bool isCoarse = isEnd || isLarge || (coarse.x > 0.12 && coarse.w < 0.16 + 0.75 * patchy * (0.4 + 0.6 * share));
    bool isEarth = !isCoarse && fine.w > 0.3 + 0.45 * share + 0.4 * patchy;
    vec4 stone = isLarge ? large : isCoarse ? coarse : fine;
    float grain = lumps(p / 3.6), snow = uCover.x;
    vec3 normal = normalize(vec3(-vLie.y, 1.0, -vLie.z)), color;
    float lift = 0.0;
    if (isEarth) {
        color = ink(EARTHY, 1.7 + rough * 1.6 + grain * 0.8);
    }
    else {
        bool isGap = stone.x < (isLarge ? 0.13 : isCoarse ? 0.2 : 0.16);
        color = isGap ? ink(ROCKY, 1.1) : rockAt(2.7 + (isLarge ? stone.w * 3.6 : stone.w * 2.1) + (isCoarse ? 0.6 : 0.0) + (grain - 0.5) * 0.7, mix(0.42, 1.0, fresh));
        normal = normalize(normal + vec3(stone.y, 0.0, stone.z) * (isGap ? 0.0 : isCoarse ? 1.15 : 0.9));
        lift = isGap ? 0.0 : isLarge ? 8.0 : isCoarse ? 5.0 : 2.0;
        color = mix(color, ink(EARTHY, 2.2 + grain * 1.6), 0.6 * smoothstep(0.5, 0.75, lumps(p / 57.0 + 3.0)) * (1.0 - 0.6 * share));
        color = mix(color, ink(MOSSY, 1.8 + grain * 2.0), 0.75 * smoothstep(0.0, 0.2, uOld * 0.8 - 0.25 - lumps(p / 33.0 + 9.0) * 0.6));
    }
    color = mix(color, ink(EARTHY, 5.0 + grain), 0.7 * smoothstep(0.0, 0.3, uCover.w * 1.2 - rough * 0.35 - grain * 0.2));
    color *= mix(vec3(1.0), vec3(0.62, 0.65, 0.72), uCover.z);
    float gloss = max(0.35 * uCover.z, 0.8 * uCover.y);
    if (snow > 0.0) {
        float lying = snow * 1.3 - 0.12 - rough * 0.4 - lift * 0.05 * (1.0 - snow) - max(0.0, 0.94 - normal.y) * 1.2, white = smoothstep(0.0, 0.1, lying);
        color = mix(color, ink(SNOWY, 4.8 + 1.4 * min(1.0, lying * 3.0) + (grain - 0.5) * 0.6), white);
        normal = normalize(mix(normal, vec3(-vLie.y, 1.0, -vLie.z), white));
        gloss *= 1.0 - white;
    }
    gl_FragDepth = gl_FragCoord.z - (${BURIED_GRASS}.0 + lift) * uNearer;
    writeSurface(color * vTint, normal, gloss, 0.0, 0);
#endif
}`;
