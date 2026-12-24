import { PIT_FACTS } from '@/engine/vfx/terrain/crater/pitShader';
import { PACKED_SCALE, WAVE_SCALE, WAVE_ZERO } from '@/engine/vfx/terrain/crater/PitLayer';
import { Layer, MAX_DEPTH } from '@/engine/vfx/terrain/crater/strata';
import { Tone } from '@/engine/vfx/terrain/terrainTones';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { SUN_DIRECTION } from '../light/Sun';
/**
 * GLSL: dug ground of the 3D view. Its patterns fill the space, so that a wall shows them whatever way it faces, and
 * they stay where they are when the camera turns. Stones and clods have a shape of their own that the light falls on.
 * Uses the painter of the land, and `ground`, `heightOf` and `pick` of its shader.
 */
export const PIT_PAINTER = `
uniform float uParched;
${PIT_FACTS}
/** From the ground to the sun. */
const vec3 SUN = vec3(${SUN_DIRECTION.toArray().map((part) => part.toFixed(4)).join(', ')});
struct Lump {
    /** 1 on it, -1 in the gap beside it, 0 where there is none. */
    float part;
    float chance;
    vec3 normal;
};
/**
 * A stone or clod that a wall cuts through here. Space is full of cells, and each holds one or none.
 * @param at Place: x, height above the untouched ground, z @param wall Direction of the wall @param size Of a cell
 */
Lump lumpAt(vec3 at, vec3 wall, float size, float share, int seed) {
    // The cells stand askew to the map, or one would see rows of them.
    vec3 q = vec3(at.x * 0.88 + at.z * 0.47 + at.y * 0.21, at.y * 1.2, at.z * 0.88 - at.x * 0.47 + at.y * 0.34) / size;
    ivec3 cell = ivec3(floor(q));
    vec4 r = dice(ivec2(cell.x + cell.y * 157 + seed * 4999, cell.z - cell.y * 263));
    Lump lump = Lump(0.0, r.y, wall);
    if (r.w > share) {
        return lump;
    }
    vec3 radius = 0.23 + 0.21 * r.xyz;
    vec3 way = (q - vec3(cell) - radius - (1.0 - 2.0 * radius) * r.zxy) / radius;
    float far = dot(way, way);
    if (far > 1.0) {
        lump.part = far < 1.8 ? -1.0 : 0.0;
        return lump;
    }
    way = vec3(way.x * 0.88 - way.z * 0.47, way.y, way.x * 0.47 + way.z * 0.88);
    way -= wall * dot(way, wall);
    lump.part = 1.0;
    lump.normal = normalize(way * 1.1 + wall * sqrt(max(0.05, 1.0 - dot(way, way))));
    return lump;
}
/** Rock in blocks with joints between them: how much lighter or darker one is. */
float blockAt(vec3 at, inout vec3 normal) {
    float high = at.y / 34.0;
    int row = int(floor(high));
    vec2 q = vec2(at.x * 0.88 + at.z * 0.47, at.z * 0.88 - at.x * 0.47) / 66.0 + dice(ivec2(row, 417)).xy;
    vec2 cell = floor(q), inside = abs(q - cell - 0.5);
    vec4 r = dice(ivec2(cell) + row * ivec2(71, 37));
    high = fract(high) * 34.0;
    if ((0.5 - max(inside.x, inside.y)) * 66.0 < 3.5 || high < 3.5) {
        return -1.8;
    }
    normal = normalize(normal + (r.xyz - 0.5) * 0.8);
    return (r.w - 0.5) * 1.6 + step(28.0, high) * 0.9;
}
/** Way across a line that runs down a wall through the middle of a cell of some size, and random numbers for it. */
float acrossAt(vec2 p, vec2 down, float size, int seed, out vec4 r) {
    vec2 cell = floor(p / size);
    r = dice(ivec2(cell) + seed * ivec2(911, 577));
    vec2 way = p - (cell + 0.25 + 0.5 * r.xy) * size;
    return way.x * down.y - way.y * down.x;
}
/** What is seen of dug earth: the layer it belongs to, how much lighter or darker it is, and where it faces. */
struct Face {
    int layer;
    float detail;
    vec3 normal;
};
/**
 * Thrown earth: lumps from deep down lie in the soil of the surface.
 * @param origin Depth from which it came @param share Of that depth between the lumps
 */
Face heapAt(vec3 at, vec3 wall, int surface, float origin, float share) {
    Lump clod = lumpAt(at, wall, 48.0, 0.62, 1);
    bool isClod = clod.part > 0.0;
    Face face = Face(layerOf(surface, origin * (isClod ? 0.3 + 0.8 * clod.chance : share)), isClod ? clod.chance * 1.3 - 0.3 : 0.0, clod.normal);
#if DETAIL > 0
    if (!isClod) {
        Lump crumb = lumpAt(at + 31.0, wall, 25.0, 0.5, 2);
        face.normal = crumb.normal;
        face.detail = crumb.part > 0.0 ? crumb.chance * 1.6 - 0.2 : min(clod.part, crumb.part) * 0.8;
    }
#endif
    // Turf and asphalt are broken to pieces.
    face.layer = face.layer == ${Layer.Turf} ? ${Layer.Topsoil} : face.layer == ${Layer.Asphalt} ? ${Layer.Hardcore} : face.layer;
    return face;
}
/** The wall of a pit: layers with stones, bands and joints. @param level Depth with uneven borders between them */
Face wallAt(vec3 at, vec3 wall, int surface, float level, float steep, float broad, float crumbs) {
    Face face = Face(layerOf(surface, level), 0.0, wall);
    int layer = face.layer;
    // A dark line where one layer rests on the next.
    face.detail = layerOf(surface, max(0.0, level - 6.0)) == layer ? 0.0 : -0.9;
#if DETAIL > 0
    bool isEarth = layer == ${Layer.Topsoil} || layer == ${Layer.Clay} || layer == ${Layer.FrozenEarth} || layer == ${Layer.FrozenClay};
    bool isStony = layer == ${Layer.Gravel} || layer == ${Layer.Hardcore};
    if (isEarth || isStony) {
        Lump stone = lumpAt(at, wall, isStony ? 30.0 : 44.0, isStony ? 0.85 : 0.17, 3);
        Lump pebble = lumpAt(at + 57.0, wall, 21.0, isStony ? 0.8 : 0.13, 4);
        if (stone.part <= 0.0 && pebble.part > 0.0) {
            stone = pebble;
        }
        if (stone.part > 0.0) {
            face.layer = isStony ? layer : ${Layer.Gravel};
            face.detail = stone.chance * 2.2 - 0.6;
            face.normal = stone.normal;
        }
        else {
            face.detail += min(stone.part, pebble.part) * (isStony ? 1.4 : 0.8);
        }
    }
#endif
    if (layer == ${Layer.Bedrock}) {
        face.detail = blockAt(at, face.normal);
    }
    else if (layer == ${Layer.Turf}) {
        // Its edge is only seen in a steep wall, and torn off or buried in most places.
        face.layer = steep > 0.5 && crumbs + broad > 0.93 ? layer : ${Layer.Topsoil};
        face.detail -= 0.8;
    }
    else if (layer == ${Layer.Asphalt}) {
        face.layer = steep > 0.5 ? layer : ${Layer.Hardcore};
    }
    else {
        // Bands along the wall.
        face.detail += step(0.6, noiseAt(vec2(level * 17.0 + broad * 90.0, (at.x - at.z) * 0.35), 2100.0).g) * 0.7;
    }
    return face;
}
#if DETAIL > 0
/** What hangs out of a steep wall and runs down it: roots, streams of rain. */
void hangOut(vec2 p, float height, vec2 down, bool hasRoots, inout Face face) {
    vec4 r;
    float across = acrossAt(p, down, 46.0, 5, r);
    if (hasRoots && r.z < 0.4 && -height < 14.0 + r.w * 26.0 && abs(across + 2.0 * sin(height * 0.3 - r.w * 9.0)) < 2.6) {
        face = Face(${Layer.Topsoil}, 2.0, face.normal);
    }
    if (uWeather.w > 0.05) {
        across = acrossAt(p + 17.0, down, 34.0, 6, r);
        face.detail += abs(across) < 2.6 && r.z < 0.5 * uWeather.w && fract(height * 0.013 + uTime * (0.9 + r.w)) < 0.3 ? 2.0 : 0.0;
    }
}
#endif
/**
 * Dug earth: layers in the walls, damp and dark at the bottom, clods where it was thrown.
 * @param at Place: x, height above the untouched ground, z @param wall Direction of its surface @param dug What pit() says about it
 */
Ground paintDug(vec3 at, vec3 wall, vec4 dug, int surface, float wet) {
    vec2 p = at.xz, slanted = p + at.y * vec2(0.42, -0.27);
    float broad = noiseAt(p, 900.0).g, fine = noiseAt(slanted, 3900.0).g, crumbs = noiseAt(slanted, 1300.0).g;
    float loose = dug.r * 16.0, depth = max(0.0, -at.y), steep = length(wall.xz) / max(0.05, wall.y);
    // Different kinds of ground reach into each other below the surface, and are thrown over each other.
    int other = kindAt(beside(p, (broad - 0.5) * vec2(170.0, -130.0)));
    surface = (depth < 8.0 && loose < 2.0) || other == ${Surface.Rock} || other == ${Surface.Water} ? surface : other;
    bool isHeap = loose > 2.0 + 3.0 * fine || (at.y > -2.0 && loose > 0.2);
    Face face;
    if (isHeap) {
        face = heapAt(at, wall, surface, dug.g * ${MAX_DEPTH}.0, 0.12 + 0.42 * step(0.56, broad * 0.6 + crumbs * 0.4));
    }
    else {
        face = wallAt(at, wall, surface, depth + (broad - 0.5) * 9.0 + (crumbs - 0.5) * 8.0, steep, broad, crumbs);
    }
    face.detail += (fine - 0.5) * 1.3 + (crumbs - 0.5) * 1.7;
#if DETAIL > 0
    if (steep > 0.45 && surface != ${Surface.Rock}) {
        hangOut(p, at.y, normalize(wall.xz), surface == ${Surface.Grass} && !isHeap, face);
    }
    if (uParched > 0.05 && depth > 14.0 && steep < 0.45) {
        // In great heat the mud at the bottom cracks into plates with raised edges.
        vec3 plate = plates(p / 58.0);
        float dry = uParched * (1.0 - min(1.0, dug.b * 2.0));
        face.detail = plate.x < 0.22 * sqrt(dry) ? -2.4 : face.detail * 0.6 + dry * ((plate.z - 0.5) * 1.4 + (plate.x < 0.36 ? 1.0 : 0.0));
    }
#endif
    float pipe = surface == ${Surface.Hard} && !isHeap ? pipes(p, depth) : 0.0;
    if (pipe > 0.0) {
        face = Face(${Layer.Bedrock}, pipe - 4.0, face.normal);
    }
    // Tracks press the lumps flat.
    float packed = max(0.0, dug.a * 255.0 - ${WAVE_ZERO}.0) / ${PACKED_SCALE}.0;
    float smoothed = 0.85 * smoothstep(0.12, 0.7, packed);
    float detail = mix(face.detail, 1.6, smoothed) - 1.4 * smoothstep(0.0, 0.12, packed) * (1.0 - smoothed);
    vec3 normal = normalize(mix(face.normal, wall, smoothed));
    // Less light of the sky the deeper it is. The rim has dried, the bottom has not.
    float damp = max(min(1.0, dug.b * 2.0), wet);
    float tone = 4.8 + detail * 0.9 - 1.5 * smoothstep(0.0, ${MAX_DEPTH}.0, depth) + (dot(normal, SUN) - SUN.y) * 1.2;
    tone += depth > 0.0 ? min(1.0, depth / 20.0) * (smoothstep(0.3, 0.8, steep) - 1.0) * 1.1 : 0.4;
    tone -= damp * (at.y < 0.0 ? 0.9 : 0.5);
    vec3 color = pick(${Tone.Layers} + face.layer, tone);
    if (face.layer >= ${Layer.FrozenEarth}) {
        // Between the grey of the frost and the warm soil that this view shows where the snow is gone.
        color = mix(color, pick(${Tone.Layers} + face.layer - ${Layer.FrozenEarth - Layer.Topsoil}, tone), 0.6);
    }
    // The sun of this view is warm enough.
    color = mix(vec3(dot(color, vec3(0.3, 0.59, 0.11))), color, 0.62);
    return Ground(color, normal, 0.14 * max(0.4 * damp, wet) * step(at.y, 0.0), 0.0);
}
/** Splinters that still glow after a hit. What little is left at the end is only silt that has fallen dry. */
vec3 embers(vec2 p, vec4 dug, float water) {
    float heat = dug.b * 2.67 - 1.67;
    vec2 cell = floor(p / 24.0);
    vec4 r = dice(ivec2(cell) + 3301);
    if (heat <= 0.05 || water > 0.3 || r.w > 0.24) {
        return vec3(0.0);
    }
    vec2 way = p - (cell + 0.3 + 0.4 * r.xy) * 24.0, along = vec2(cos(r.z * 6.3), sin(r.z * 6.3));
    float size = max(3.0 + 5.0 * r.x * r.x, 0.8 * uPixel3.x);
    float far = length(vec2(dot(way, along), 1.8 * (way.x * along.y - way.y * along.x))) / size;
    // They breathe slowly, as the wind passes over them. Many that blink fast make the whole ground flicker.
    float glow = heat * (0.86 + 0.14 * sin(uTime * (0.5 + 0.9 * r.y) + r.x * 90.0)) * (1.15 - 0.55 * far);
    return far > 1.0 ? vec3(0.0) : mix(vec3(0.5, 0.05, 0.0), vec3(1.0, 0.62, 0.2), clamp(glow * 1.4 - 0.3, 0.0, 1.0)) * smoothstep(0.05, 0.3, glow);
}
/**
 * A pool in a hole: it mirrors the bank behind it and the sky, and waves turn it towards either.
 * @param level Height of the water @param deep Water below this place @param slope Set to that of its waves @returns Tone
 */
float drawPool(vec2 p, float level, float deep, out vec2 slope) {
    const float WAVE = ${(255 / WAVE_SCALE).toFixed(1)};
    slope = vec2(pit(p + vec2(12.0, 0.0)).a - pit(p - vec2(12.0, 0.0)).a, pit(p + vec2(0.0, 12.0)).a - pit(p - vec2(0.0, 12.0)).a) * WAVE / 24.0;
    // Wind moves the edge of the mirror picture.
    float sway = (noiseAt(p + uTime * vec2(9.0, -5.0), 2600.0).g - 0.5) * 30.0;
    vec2 seen = p + slope * 160.0 + uView * sway;
    float bank = 0.0;
#if DETAIL > 0
    float way = 16.0;
    for (int i = 0; i < 6 && bank == 0.0; i++) {
        bank = step(way / uReach, heightOf(ground(seen + uView * way)) - level);
        way *= 1.6;
    }
#endif
    // The wall stands on its head in it. Without one it is dark where it is deep, lighter towards the shore.
    float tone = bank > 0.0 ? 2.2 + (noiseAt(seen, 900.0).g - 0.5) * 2.0
        : 4.5 - 1.7 * smoothstep(5.0, 70.0, deep + (noiseAt(p, 1300.0).g - 0.5) * 26.0) + (noiseAt(p + uTime * vec2(7.0, 4.0), 4700.0).g - 0.5) * 2.4;
    // Out of the wind at the bottom of a deep hole it lies calmer than one that is full to the brim.
    tone += waterShine(p, 0.46, 1.0 - 0.7 * smoothstep(10.0, 80.0, -level)) * (1.0 - 0.45 * bank);
    // A dark line below the far bank, a light one at the near bank.
    tone += 0.6 * smoothstep(0.03, 0.0, ground(p - uView * 14.0).g) - smoothstep(0.03, 0.0, ground(p + uView * 14.0).g);
    return tone + clamp(-dot(slope, uView) * 14.0, -1.6, 2.6);
}
`;
