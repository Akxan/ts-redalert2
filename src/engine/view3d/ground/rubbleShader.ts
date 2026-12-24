import { Surface } from '@/engine/vfx/core/GroundModel';
/** GLSL that goes between LAND_KINDS and the painter: whoever asks for the kind of ground gets the answer of `grownKind`. */
export const GROWN_KINDS = `
int grownKind(vec2 p);
#define kindAt grownKind
`;
/**
 * GLSL: the cliffs beside a place, and the kind of ground that grows over bare rock at their foot. Expects the painter of
 * the land and `uBuilt`, see `BuiltPicture`.
 */
export const CLIFF_GROUND = `
/** World units from a place in a tile to the foot of a cliff that rises beside it, and to the edge where one falls off. */
vec2 cliffsBeside(vec2 inside, ivec2 tile) {
    ivec2 bits = ivec2(texelFetch(uBuilt, tile, 0).gb * 255.0 + 0.5);
    if (bits.x + bits.y == 0) {
        return vec2(999.0);
    }
    const ivec4 LOW = ivec4(1, 2, 4, 8), HIGH = ivec4(16, 32, 64, 128);
    vec4 sides = vec4(inside.x, 256.0 - inside.x, inside.y, 256.0 - inside.y);
    vec4 corners = vec4(length(sides.xz), length(sides.yz), length(sides.xw), length(sides.yw));
    vec4 foot = min(mix(vec4(999.0), sides, notEqual(bits.x & LOW, ivec4(0))), mix(vec4(999.0), corners, notEqual(bits.y & LOW, ivec4(0))));
    vec4 edge = min(mix(vec4(999.0), sides, notEqual(bits.x & HIGH, ivec4(0))), mix(vec4(999.0), corners, notEqual(bits.y & HIGH, ivec4(0))));
    return vec2(min(min(foot.x, foot.y), min(foot.z, foot.w)), min(min(edge.x, edge.y), min(edge.z, edge.w)));
}
/** On level ground there is no bare rock: earth and stones lie on it, and the country around grows over it in patches. */
int overgrown(vec2 p, ivec2 tile) {
    float grown = 0.6 * textureLod(uNoise, p / 5200.0, 0.0).g + 0.4 * textureLod(uNoise, p / 1100.0, 0.0).g;
    float bare = 0.36 + 0.34 * smoothstep(240.0, 120.0, cliffsBeside(p - vec2(tile) * 256.0, tile).x);
    return grown > bare ? int(texelFetch(uBuilt, tile, 0).a * 255.0 + 0.5) : ${Surface.Soil};
}
int grownKind(vec2 p) {
    ivec2 tile = tileAt(p);
    int kind = partKind(p, tile, tileCode(tile) & 7);
    return kind == ${Surface.Rock} ? overgrown(p, tile) : kind;
}
`;
/** GLSL: broken stones that lie around on the ground. Expects the painter of the land and `SUNWARD`, `CAST`. */
export const RUBBLE_PAINTER = `
/** What is seen of the stones at a place. */
struct Rubble {
    /** Height above the ground, or -1 where there is none. */
    float lift;
    /** What stones take from the light on the ground. */
    float shade;
    vec3 normal;
    /** Random numbers of the stone. */
    vec4 own;
};
/**
 * One stone at most per cell: a body between planes, with sides that lean in and a top that lies askew. What is seen of it
 * is where the line of sight has passed the last of them.
 */
void rubbleIn(vec2 p, mat2 askew, float size, int seed, float share, inout Rubble rubble) {
    vec2 over = uView * uReach;
    ivec2 cell = ivec2(floor(askew * (p - over * 0.1 * size) / size));
    vec4 r = dice(cell + seed);
    float room = share - r.w;
    if (room > 0.0) {
        float radius = size * (0.17 + 0.13 * r.z) * smoothstep(-0.02, 0.12, room);
        vec2 way = p - (vec2(cell) + 0.5 + (r.xy - 0.5) * 0.26) * size * askew;
        vec4 cut = dice(cell + seed + 97);
        const mat2 FIFTH = mat2(0.3090, 0.9511, -0.9511, 0.3090);
        vec2 out2 = normalize(cut.xy - 0.4997);
        float above = -1.0, below = 1e4;
        vec3 seen = vec3(0.0, 1.0, 0.0);
        for (int i = 0; i < 6; i++) {
            vec4 chance = fract(cut * 5.0 + float(i) * vec4(0.618, 0.382, 0.757, 0.236));
            vec3 side = i < 5 ? normalize(vec3(out2.x, 0.2 + 0.9 * chance.x, out2.y)) : normalize(vec3(cut.z - 0.5, 1.2, cut.w - 0.5));
            float far = radius * (i < 5 ? 0.72 + 0.36 * chance.y : 0.45 + 0.4 * cut.x);
            float rise = side.y - dot(side.xz, over), gap = far - dot(side.xz, way), at = gap / (abs(rise) < 0.001 ? 0.001 : rise);
            if (rise > 0.0) {
                seen = at < below ? side : seen;
                below = min(below, at);
            }
            else {
                above = max(above, at);
            }
            out2 = FIFTH * out2;
        }
        if (below > max(above, 0.0) && below > rubble.lift) {
            rubble.lift = below;
            rubble.normal = seen;
            rubble.own = vec4(r.xyz, cut.w);
        }
    }
    cell = ivec2(floor(askew * (p + SUNWARD * 0.08 * size) / size));
    r = dice(cell + seed);
    room = share - r.w;
    if (room > 0.0) {
        float radius = size * (0.17 + 0.13 * r.z) * smoothstep(-0.02, 0.12, room);
        vec2 way = p - (vec2(cell) + 0.5 + (r.xy - 0.5) * 0.26) * size * askew + SUNWARD * 0.4 * CAST * radius;
        float far = length(vec2(dot(way, SUNWARD) / 1.3, dot(way, vec2(-SUNWARD.y, SUNWARD.x)))) / radius;
        rubble.shade = max(rubble.shade, 1.0 - smoothstep(0.7, 1.15, far));
    }
}
/** @param share 0..1, how close they lie */
Rubble rubbleAt(vec2 p, float share) {
    Rubble rubble = Rubble(-1.0, 0.0, vec3(0.0, 1.0, 0.0), vec4(0.0));
    // Each size on its own rows, askew to all others: no order is seen in them.
    rubbleIn(p, mat2(0.891, 0.454, -0.454, 0.891), 118.0, 311, share * 0.75 - 0.12, rubble);
    rubbleIn(p, mat2(0.545, 0.839, -0.839, 0.545), 57.0, 5043, share * 0.9 - 0.05, rubble);
    rubbleIn(p, mat2(0.985, 0.174, -0.174, 0.985), 29.0, 1709, share, rubble);
#if DETAIL > 1
    rubbleIn(p, mat2(0.707, 0.707, -0.707, 0.707), 15.0, 2383, share * 1.1, rubble);
#endif
    return rubble;
}
vec3 rubbleColor(vec2 p, Rubble rubble, bool isWinter) {
#ifdef WINTER
    isWinter = true;
#endif
    vec4 fine = noiseAt(p + rubble.lift * 0.7, 560.0);
    float tone = 3.3 + (rubble.own.y - 0.4) * 1.7 + (fine.g - 0.5) * 1.6 + 0.5 * smoothstep(0.75, 1.0, rubble.normal.y);
    vec3 color = mix(blend(ROCK, tone), blend(EARTH, tone + 0.6), 0.5 * rubble.own.z);
    return isWinter ? color * vec3(0.88, 0.95, 1.05) : mix(color, blend(MOSS, tone - 0.8), 0.6 * smoothstep(0.6, 0.75, fine.r * 0.6 + rubble.own.w * 0.4));
}
`;
