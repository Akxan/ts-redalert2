import { LAND_TONES } from '../../terrain/paint/landTones';
import { StoneFace } from './splitStone';
import { KEPT_LAND } from '@/engine/view3d/pipeline/LandPicture';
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
        // Blades in tufts, bruised and full of dust, and bare earth where it has been torn.
        float tuft = lumps(vec3(own.x / 2.6, 0.0, own.z / 6.5) + seed * 13.0), bare = smoothstep(0.5, 0.62, lumps(own / 13.0 + seed * 21.0) + (grain - 0.5) * 0.3);
        color = mix(ink(MOSSY, 1.2 + broad * 1.6 + tuft * 2.4), ink(GRASSY, 0.6 + broad * 1.8 + tuft * 2.6), 0.55);
        color = mix(color, ink(EARTHY, 1.6 + grain * 2.2), 0.25 + 0.65 * bare);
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
/** DETAIL 0: only the larger pieces, 1: small ones as well, 2: the smallest ones and the shadows of the larger ones, too. */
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
/** Way to the sun, along the ground and in the world. The light of the view leaves the ground flat, so its stones are painted with their own. */
const vec2 SUN_WAY = vec2(-0.4068, 0.9135);
const vec3 SUN = vec3(-0.2696, 0.7489, 0.6054);
/** A broken piece: its height at a place, which way its surface leans there, a number of its own, the way to its nearest edge. */
struct Piece { float high; vec2 lean; float own; float edge; };
/** Lays pieces on what is there already, one or none for every cell of a grid. Each has five sides and a flat top that leans some way. */
void strew(vec2 p, float size, float share, float kind, inout Piece piece) {
    vec2 q = vec2(p.x * 0.83 + p.y * 0.56, p.y * 0.83 - p.x * 0.56) / size + kind * 7.3, first = floor(q - 0.5);
    for (int i = 0; i < 4; i++) {
        vec2 cell = first + vec2(float(i % 2), float(i / 2));
        if (dice(cell + kind) >= share) {
            continue;
        }
        vec4 r = vec4(dice(cell + 11.3), dice(cell + 23.9), dice(cell + 37.1), dice(cell + 53.7));
        vec2 way = q - cell - 0.27 - 0.46 * r.xy, side = vec2(cos(r.z * 6.283), sin(r.z * 6.283)), face = side;
        float radius = 0.31 + 0.2 * r.w, inside = 9.0;
        for (int k = 0; k < 5; k++) {
            float gap = radius * (0.68 + 0.5 * fract(r.y * 17.0 + r.x * float(k * 5 + 3))) - dot(way, side);
            face = gap < inside ? side : face;
            inside = min(inside, gap);
            side = vec2(side.x * 0.309 - side.y * 0.951, side.x * 0.951 + side.y * 0.309);
        }
        if (inside <= 0.0) {
            continue;
        }
        vec2 tilt = (fract(r.yz * 31.0) - 0.5) * 1.1;
        float steep = 1.1 + 1.3 * r.y, lid = radius * (0.5 + 0.5 * r.x) + dot(way, tilt), high = min(lid, inside * steep) * size;
        if (high > piece.high) {
            vec2 lean = lid < inside * steep ? -tilt : face * steep;
            piece = Piece(high, vec2(lean.x * 0.83 - lean.y * 0.56, lean.y * 0.83 + lean.x * 0.56), fract(r.w * 57.0 + r.x), abs(lid - inside * steep) * size);
        }
    }
}
float gathered(float patchy) {
    return clamp((patchy - 0.3) * 1.9, 0.0, 0.85);
}
/** @param share How thick it lies 0..1 @param patchy Where the larger ones have gathered */
Piece gravelAt(vec2 p, float share, float patchy) {
    Piece piece = Piece(0.0, vec2(0.0), 0.0, 9.0);
    strew(p, 56.0, gathered(patchy) * share, 9.0, piece);
    strew(p, 34.0, 0.18 + 0.62 * share, 3.0, piece);
#if DETAIL > 0
    strew(p, 21.0, 0.3 + 0.55 * share, 1.0, piece);
#endif
#if DETAIL > 1
    // From far away the smallest ones would only be noise.
    float near = smoothstep(5.2, 2.4, uPixel3.x);
    if (near > 0.0) {
        strew(p, 12.0, (0.4 + 0.45 * share) * near, 5.0, piece);
    }
#endif
    return piece;
}
${KEPT_LAND}
void main() {
#ifndef SHADOW
    if (isKept()) {
        discard;
    }
    vec2 p = vPoint.xz;
    float rough = lumps(p / 19.0), thick = vLie.x, patchy = lumps(p / 88.0 + 5.0);
    float share = clamp(thick / 14.0, 0.0, 1.0);
    // Pieces the size of a fist and of a head, larger ones where they have gathered, earth and grit in between.
    Piece piece = gravelAt(p, share, patchy);
    // Where it runs out single stones lie in the meadow.
    if (thick < (rough - 0.4) * 9.0 && (piece.high < 2.4 || piece.own > 0.5 + thick * 0.055)) {
        discard;
    }
    float fresh = textureLod(uRock, p / 256.0 * uRockScale, 0.0).g, bright = mix(0.42, 1.0, fresh), sunk = mix(3.2, 0.9, share);
    float grain = lumps(p / 3.6), snow = uCover.x, slope = clamp(-dot(vLie.yz, SUN_WAY) * 3.2, -1.7, 1.5), lift = clamp(piece.high * 0.5, 0.0, 8.0);
    vec3 normal = normalize(vec3(-vLie.y, 1.0, -vLie.z));
    vec3 color = mix(ink(EARTHY, 1.9 + rough * 1.5 + grain * 1.1 + slope), rockAt(1.7 + rough + grain * 1.2 + slope, bright), 0.52 + 0.33 * share);
    if (piece.high > sunk) {
        normal = normalize(vec3(piece.lean.x - vLie.y, 1.0, piece.lean.y - vLie.z));
        // Fresh faces are light. Some pieces come from the old outside of the rock and are dark, others are full of earth.
        float own = piece.own < 0.2 ? -1.4 : (piece.own - 0.6) * 1.5, tone = 2.5 + 3.2 * smoothstep(0.05, 0.95, dot(normal, SUN)) + own + (grain - 0.5) * 0.8 + slope * 0.4 + (piece.edge < 2.2 ? 0.6 : 0.0);
        vec3 stone = rockAt(tone, bright);
        stone = mix(stone, ink(EARTHY, tone + 0.3), piece.own > 0.86 ? 0.45 : 0.3 * smoothstep(0.55, 0.8, lumps(p / 57.0 + 3.0)) * (1.0 - 0.6 * share));
        color = mix(color, stone, smoothstep(0.0, 2.4, piece.high - sunk));
    }
    color = mix(color, ink(MOSSY, 1.8 + grain * 2.0), 0.75 * smoothstep(0.0, 0.2, uOld * 0.8 - 0.25 - lumps(p / 33.0 + 9.0) * 0.6));
#if DETAIL > 1
    if (uPixel3.x < 5.0) {
        // They throw a short shadow on what lies lower.
        Piece before = Piece(0.0, vec2(0.0), 0.0, 9.0);
        strew(p + SUN_WAY * 9.0, 56.0, gathered(patchy) * share, 9.0, before);
        strew(p + SUN_WAY * 9.0, 34.0, 0.18 + 0.62 * share, 3.0, before);
        color *= 1.0 - 0.4 * smoothstep(0.0, 5.0, before.high - max(piece.high, sunk) - 6.0) * vec3(1.0, 0.96, 0.8);
    }
#endif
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
