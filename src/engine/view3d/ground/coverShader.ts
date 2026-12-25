import { Surface } from '@/engine/vfx/core/GroundModel';
import { SUN_DIRECTION } from '../light/Sun';
import { PLACE } from './ore/OreField';
import { MARK_PLACE } from '@/engine/vfx/terrain/paint/LandSheet';
import { SNOW_FIELD } from './movedSnow';
const horizontal = Math.hypot(SUN_DIRECTION.x, SUN_DIRECTION.z);
/** GLSL: what the weather leaves on the ground, as uniforms. See `LandCovers`. */
export const COVER_UNIFORMS = `
/** Hailstones, ice, drought, drifts: 0 to 1. */
uniform vec4 uCovers;
/** Where the wind blows that piles up the snow. */
uniform vec2 uDriftWay;
/** Broken ice, what a tornado has swept, the way it took, and on the other half the snow that has moved. See LandSheet. */
uniform highp sampler2D uSheet;
uniform float uTrailed;
/** Size of the map in tiles. */
uniform vec2 uSheetTiles;
/** Sun that comes through the clouds while the ground may be wet. */
uniform float uSunny;
/** Where buildings stand, gold, gems, worn earth. See LotPicture. */
uniform highp sampler2D uLots;
/** On the ground towards the sun, and the length of the shadow of something as high as 1. */
const vec2 SUNWARD = vec2(${(SUN_DIRECTION.x / horizontal).toFixed(5)}, ${(SUN_DIRECTION.z / horizontal).toFixed(5)});
const float CAST = ${(horizontal / SUN_DIRECTION.y).toFixed(4)};
const int HARD_KIND = ${Surface.Hard};
const int ROCK_KIND = ${Surface.Rock};
const int GRASS_KIND = ${Surface.Grass};
${MARK_PLACE}
vec4 trailAt(vec2 p) {
    return textureLod(uSheet, markPlace(p / 256.0, uSheetTiles), 0.0);
}
vec4 lotAt(vec2 p) {
    return textureLod(uLots, p / ${PLACE}.0 / vec2(textureSize(uLots, 0)), 0.0);
}
/** 1 where a building stands, falls off over the cell around it. */
float builtAt(vec2 p) {
    return turfAt(p).r;
}
${SNOW_FIELD}`;
/** GLSL: hailstones, ice, cracked clay and swept ground. Expects the painter of the land, COVER_UNIFORMS and SITE_GROUND. */
export const COVER_PAINTER = `
/** What is seen of the hailstones at a place. */
struct Stone {
    /** Height above the ground, or -1 where there is none. */
    float lift;
    /** What stones take from the light on the ground. */
    float shade;
    vec3 normal;
    /** 0 in the middle of the stone to 1 at its edge. */
    float edge;
};
/**
 * One stone at most per cell. It stays in the middle of its cell, so that two looks are enough: for the stone that can cover p
 * and for the one whose shadow can fall there.
 * @param floorAt Height above the ground on which they rest, in grass
 */
void hailIn(vec2 p, mat2 askew, float size, int seed, float share, float floorAt, inout Stone stone) {
    float seen = 1.0 / sqrt(1.0 + uReach * uReach);
    ivec2 cell = ivec2(floor(askew * (p - uView * uReach * (floorAt + 0.14 * size)) / size));
    vec4 r = dice(cell + seed);
    float room = share - r.w;
    if (room > 0.0) {
        float radius = size * (0.14 + 0.09 * r.z) * smoothstep(-0.02, 0.14, room);
        vec2 way = p - (vec2(cell) + 0.5 + (r.xy - 0.5) * 0.3) * size * askew - uView * uReach * (floorAt + 0.7 * radius);
        vec2 at = vec2(dot(way, landRight), dot(way, uView) * seen) / radius;
        float edge = dot(at, at);
        float front = sqrt(max(0.0, 1.0 - edge));
        float up = (at.y * uReach + front) * seen;
        float lift = floorAt + radius * (0.7 + up);
        if (edge < 1.0 && lift > stone.lift) {
            vec2 aside = landRight * at.x + uView * (at.y - front * uReach) * seen;
            stone.lift = lift;
            stone.normal = vec3(aside.x, up, aside.y);
            stone.edge = edge;
        }
    }
    // The shade lies on whatever they rest on.
    p -= uView * uReach * floorAt;
    cell = ivec2(floor(askew * (p + SUNWARD * 0.13 * size) / size));
    r = dice(cell + seed);
    room = share - r.w;
    if (room > 0.0) {
        float radius = size * (0.14 + 0.09 * r.z) * smoothstep(-0.02, 0.14, room);
        vec2 way = p - (vec2(cell) + 0.5 + (r.xy - 0.5) * 0.3) * size * askew + SUNWARD * 0.7 * CAST * radius;
        float far = length(vec2(dot(way, SUNWARD) / 1.4, dot(way, vec2(-SUNWARD.y, SUNWARD.x)))) / radius;
        stone.shade = max(stone.shade, 1.0 - smoothstep(0.62, 1.12, far));
    }
}
/** @param share 0..1, how close they lie */
Stone hailAt(vec2 p, float share, float floorAt) {
    Stone stone = Stone(-1.0, 0.0, vec3(0.0, 1.0, 0.0), 0.0);
    // Each size on its own rows, askew to all others: no order is seen in them.
    hailIn(p, mat2(0.891, 0.454, -0.454, 0.891), 19.0, 4211, share * 0.7 - 0.12, floorAt, stone);
    hailIn(p, mat2(0.545, 0.839, -0.839, 0.545), 13.0, 7043, share * 0.9, floorAt, stone);
    hailIn(p, mat2(0.985, 0.174, -0.174, 0.985), 10.0, 1009, share, floorAt, stone);
#if DETAIL > 1
    hailIn(p, mat2(0.707, 0.707, -0.707, 0.707), 7.5, 2683, share * 1.15, floorAt, stone);
    hailIn(p, mat2(0.259, 0.966, -0.966, 0.259), 8.7, 5521, share * 1.15 - 0.25, floorAt, stone);
#endif
    return stone;
}
/** How close they lie: they roll together in the hollows, in front of walls and at the bottom of craters. */
float hailShare(vec2 p, int kind, float low, float water) {
    const float KEEPS[7] = float[7](0.85, 1.0, 0.5, 0.45, 0.85, 0.75, 0.0);
    float share = 0.08 + 0.42 * smoothstep(0.3, 0.62, 1.0 - hollow(p)) + 0.75 * smoothstep(0.55, 0.8, 1.0 - hollow(p));
    float walls = standsAt(p + (landFine.rg - 0.5) * 60.0);
    share += 0.75 * smoothstep(0.03, 0.3, walls) * (1.0 - smoothstep(0.4, 0.65, walls)) + 0.5 * smoothstep(8.0, 40.0, low);
    return uCovers.x * min(1.25, share * KEEPS[min(kind, 6)]) * (water > 0.6 ? 0.15 : 1.0);
}
/**
 * Clear ice: the ground shows through where it is thin, deeper it is dark, with cracks, caught air and the lines at which
 * the water froze from its edge.
 * @param depth World units
 * @param below What lies under it
 */
vec3 iceAt(vec2 p, float depth, float broken, vec3 below, out float glazed, out vec2 tilt) {
    vec4 broad = noiseAt(p, 2700.0), fine = noiseAt(p + 61.0, 700.0);
    vec3 color = mix(below * vec3(0.66, 0.8, 0.88) + vec3(0.03, 0.06, 0.08), vec3(0.2, 0.33, 0.4), 1.0 - exp(-0.1 * depth));
    const vec3 WHITE = vec3(0.9, 0.97, 1.0);
    float line = abs(fract(depth * 0.27 + (fine.r - 0.5) * 0.7) - 0.5);
    color = mix(color, WHITE, 0.5 * exp(-0.09 * depth) * (1.0 - smoothstep(0.03, 0.16, line)));
    // Air: pockets with a clear edge, and bubbles that froze on their way up.
    float air = fine.g * 0.62 + broad.g * 0.38;
    color = mix(color, WHITE, 0.2 * smoothstep(0.6, 0.63, air) + 0.24 * smoothstep(0.6, 0.625, air) * smoothstep(0.66, 0.62, air));
    vec4 r = dice(ivec2(floor(p / 31.0)) + 6007);
    float bubble = length(p - (floor(p / 31.0) + 0.3 + 0.4 * r.xy) * 31.0) / (1.4 + 2.8 * r.z);
    color += r.w < 0.35 ? 0.22 * smoothstep(1.0, 0.7, bubble) * smoothstep(0.0, 0.7, bubble) : 0.0;
    vec2 plate = plateAt(p + (fine.rg - 0.5) * 70.0, 290.0);
    color = mix(color, WHITE, 0.75 * (1.0 - smoothstep(0.2, 0.6, plate.x)) * smoothstep(0.35, 0.6, broad.b));
    glazed = 0.95;
    // The sun flashes on its bumps.
    tilt = (fine.rg - 0.5) * 0.08;
    color += vec3(0.4, 0.42, 0.42) * smoothstep(0.88, 0.99, fine.b);
    if (broken > 0.1) {
        // Floes, each of them tips another way. Between them stands the water.
        vec2 floe = plateAt(p + (fine.gb - 0.5) * 30.0, 46.0);
        float open = 2.6 * broken - 0.4;
        color = mix(color * (0.82 + 0.4 * floe.y), WHITE, 0.75 * (1.0 - smoothstep(0.5, 1.4, floe.x - open)));
        float gap = 1.0 - smoothstep(-0.3, 0.25, floe.x - open);
        color = mix(color, vec3(0.1, 0.17, 0.21), gap);
        tilt += (fract(floe.y * vec2(7.13, 13.7)) - 0.5) * 0.5 * broken * (1.0 - gap);
        glazed *= 1.0 - 0.5 * broken * (1.0 - gap);
    }
    return color;
}
/** Freezing rain has sealed the ground: a mirror on roads, full hollows elsewhere, crumbs and wet ground where it was broken. */
void glaze(vec2 p, int kind, float grown, float broken, inout vec3 color, inout vec3 normal, inout float gloss) {
    vec4 lumps = noiseAt(p + 210.0, 1700.0);
    bool isHard = kind == HARD_KIND;
    // The film: dark like wet ground, only clearer and smoother.
    color = mix(color, color * vec3(0.7, 0.77, 0.83) + vec3(0.015, 0.03, 0.045), grown);
    gloss = mix(gloss, isHard ? 0.95 : 0.7, grown);
    normal = normalize(mix(normal, vec3((lumps.r - 0.5) * 0.1, 1.0, (lumps.g - 0.5) * 0.1), 0.75 * grown));
    // Every bump shines on the side of the light, and the film has frozen in ripples.
    vec4 fine = noiseAt(p + 61.0, 700.0);
    float ripple = abs(fract(fine.r * 3.0 + lumps.g * 5.0) - 0.5);
    color += grown * (vec3(0.26, 0.29, 0.3) * smoothstep(0.72, 0.97, fine.b) + vec3(0.09, 0.11, 0.12) * (1.0 - smoothstep(0.02, 0.14, ripple)));
    // Water that ran together before it froze.
    float depth = kind == GRASS_KIND ? 0.0 : (isHard ? 0.34 * grown + lumps.g * 0.75 - 0.76 : 0.72 * grown + (lumps.r - 0.5) * 0.3 - 1.7 * hollow(p)) * 34.0;
    if (depth > 0.0 && broken < 0.95) {
        float glazed;
        vec2 tilt;
        vec3 ice = iceAt(p, depth, broken, color, glazed, tilt);
        float cover = smoothstep(0.0, 0.5, depth);
        color = mix(color, ice, cover);
        gloss = mix(gloss, glazed, cover);
        normal = normalize(normal + vec3(tilt.x, 0.0, tilt.y) * cover);
    }
    // Frost flowers glitter on it.
    vec4 star = dice(ivec2(floor(p / 6.0)) + 811);
    float flash = star.x > 0.97 ? smoothstep(0.5, 0.95, sin(uTime * 1.7 + star.y * 40.0)) * smoothstep(1.8, 0.6, length(p - (floor(p / 6.0) + 0.3 + 0.4 * star.zw) * 6.0)) : 0.0;
    color += 0.7 * flash * grown;
    if (broken > 0.06) {
        // Crushed: white crumbs, thick beside the ruts.
        vec4 r = dice(ivec2(floor(p / 5.5)) + 3307);
        float crumb = length(p - (floor(p / 5.5) + 0.3 + 0.4 * r.xy) * 5.5) / (1.0 + 1.9 * r.z);
        color = mix(color, vec3(0.86, 0.93, 0.97) * (0.8 + 0.25 * r.y), r.w < 0.75 * broken * grown ? smoothstep(1.0, 0.6, crumb) : 0.0);
        gloss *= 1.0 - 0.5 * smoothstep(0.08, 0.4, broken);
    }
}
/** Where a puddle has dried up the clay breaks into plates that curl up at their edges. @param deep 0..1, how dry it is */
void crackClay(vec2 p, float deep, float wet, inout vec3 color, inout vec3 normal) {
    vec4 lumps = noiseAt(p + 333.0, 1900.0);
    vec2 bent = p + (lumps.rg - 0.5) * 44.0;
    vec2 plate = plateAt(bent, 86.0);
    float wide = 0.35 + 1.15 * deep;
    float inside = smoothstep(wide - 0.35, wide + 0.35, plate.x);
    vec3 clay = blend(CRUST, 3.5 + (plate.y - 0.5) * 1.5 + (lumps.b - 0.5) * 1.2 + (landGrain - 0.5) * 0.5 + 1.1 * smoothstep(wide + 3.4, wide + 0.5, plate.x) - 2.0 * wet);
    // Fine cracks that do not go through yet.
    float hair = plateAt(bent + 700.0, 34.0).x;
    clay *= 1.0 - 0.3 * deep * (1.0 - smoothstep(0.15, 0.5, hair)) * smoothstep(0.4, 0.7, lumps.g);
    color = mix(color, mix(vec3(0.17, 0.11, 0.08), clay, inside), smoothstep(0.0, 0.3, deep));
    // Each plate lies a little askew.
    normal = normalize(normal + vec3(fract(plate.y * 5.7) - 0.5, 0.0, fract(plate.y * 11.3) - 0.5) * 0.3 * deep * inside);
}
/**
 * Wet ground: it is darker, and a film of water stays longest in its low places. That mirrors the sky, brightest where the
 * ground leans towards the light, and here and there a wet grain flashes.
 * @param film 0..1, how wet the ground is
 */
void shineWet(vec2 p, vec3 normal, float film, bool isSmooth, inout vec3 color, inout float gloss) {
    vec4 bumps = noiseAt(p + 61.0, 460.0), lumps = noiseAt(p + 333.0, 2300.0);
    // What is high has dried first.
    film *= smoothstep(-0.3, 0.4, film * 1.25 - 0.5 * hollow(p) - 0.35 * lumps.r);
    if (film <= 0.0) {
        return;
    }
    color *= 1.0 - (isSmooth ? 0.3 : 0.2) * film;
    // Its skin is uneven: the lit side of every small bump, steeper where the ground itself leans that way.
    float rise = noiseAt(p + 61.0 - SUNWARD * 6.0, 460.0).g - bumps.g;
    float facing = 0.6 * dot(normal.xz, SUNWARD) + rise;
    float pooled = smoothstep(0.35, 0.9, 0.55 * noiseAt(p + 500.0, 4100.0).g + 0.45 * lumps.b);
    float shine = isSmooth ? 0.16 * pooled + 0.1 * smoothstep(0.02, 0.2, facing) * pooled : 0.26 * smoothstep(0.16, 0.55, facing) * (0.25 + 0.75 * pooled);
    color = mix(color, mix(vec3(0.7, 0.77, 0.83), vec3(1.0, 0.95, 0.84), uSunny), film * shine * (0.55 + 0.45 * uSunny));
    gloss = max(gloss, film * (isSmooth ? 0.45 : 0.16 + 0.24 * bumps.g));
#if DETAIL > 0
    vec2 cell = floor(p / 15.0);
    vec4 r = dice(ivec2(cell) + 6421);
    if (uSunny > 0.0 && r.w < 0.03 + 0.3 * smoothstep(0.04, 0.35, facing)) {
        float far = length(p - (cell + 0.2 + 0.6 * r.xy) * 15.0) / (0.6 + 1.1 * r.z);
        float turned = 0.55 + 0.45 * sin(uTime * (0.4 + r.x) + r.y * 40.0);
        color += vec3(1.0, 0.97, 0.88) * uSunny * film * r.z * r.z * turned * smoothstep(1.0, 0.3, far);
    }
#endif
}
/** The turning wind of a tornado has combed the ground: the same grains, smeared along its way. */
vec3 combed(vec2 p, vec2 way, float strength, vec3 color) {
    float smear = 0.0;
    for (int i = -3; i <= 3; i++) {
        smear += noiseAt(p + way * float(i) * 13.0, 420.0).b;
    }
    float tone = clamp((smear / 7.0 - 0.5) * 3.0, -1.0, 1.0);
    return color * (1.0 + 0.34 * tone * strength) + 0.05 * strength;
}`;
