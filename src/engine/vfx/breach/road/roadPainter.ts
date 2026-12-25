import { Surface } from '../../core/GroundModel';
import { Layer, MAX_DEPTH } from '../../terrain/crater/strata';
import { PACKED_SCALE, WAVE_ZERO } from '../../terrain/crater/PitLayer';
import { Tone } from '../../terrain/terrainTones';
import { LEAST_RUBBLE } from './roadShape';
/**
 * GLSL: ground that has broken and moved, for the 3D view. Angular pieces of rock of all sizes with flat faces lie in crushed stone and
 * in the earth of the hill, sills of the rock look out between them, and dust covers it as long as it is dry.
 * Uses the painter of the land, `ground`, `heightOf` and `pick` of its shader and `SUN` and `blockAt` of the painter of pits.
 */
export const ROAD_PAINTER = `
/** Pieces of rock over a place: height of the highest one there, 0 for none, its face, a number of its own, and how near its edge is. */
struct Pile {
    float high;
    vec2 lean;
    float own;
    float edge;
};
/**
 * Throws pieces on the pile, one or none for every cell of a grid. Each has five sides and a flat top that leans some way.
 * @param size Of a cell in world units @param share Of the cells that have one
 */
void pileUp(vec2 p, float size, float share, int seed, inout Pile pile) {
    vec2 q = vec2(p.x * 0.81 + p.y * 0.59, p.y * 0.81 - p.x * 0.59) / size;
    ivec2 first = ivec2(floor(q - 0.5));
    for (int i = 0; i < 4; i++) {
        ivec2 cell = first + ivec2(i % 2, i / 2);
        vec4 r = dice(cell + seed * ivec2(911, 577));
        if (r.w >= share) {
            continue;
        }
        vec4 s = dice(cell * ivec2(3, 5) + seed * ivec2(131, 733));
        vec2 way = q - vec2(cell) - 0.27 - 0.46 * r.xy, side = vec2(cos(s.x * 6.283), sin(s.x * 6.283)), face = side;
        float radius = 0.25 + 0.2 * r.z, inside = 9.0;
        for (int k = 0; k < 5; k++) {
            float gap = radius * (0.68 + 0.5 * fract(r.y * 17.0 + s.y * float(k * 5 + 3))) - dot(way, side);
            if (gap < inside) {
                inside = gap;
                face = side;
            }
            side = vec2(side.x * 0.309 - side.y * 0.951, side.x * 0.951 + side.y * 0.309);
        }
        if (inside <= 0.0) {
            continue;
        }
        vec2 tilt = (s.zw - 0.5) * 1.1;
        float steep = 1.1 + 1.3 * r.y, lid = radius * (0.5 + 0.5 * s.y) + dot(way, tilt), high = min(lid, inside * steep) * size;
        if (high > pile.high) {
            vec2 lean = lid < inside * steep ? -tilt : face * steep;
            pile = Pile(high, vec2(lean.x * 0.81 - lean.y * 0.59, lean.y * 0.81 + lean.x * 0.59), fract(r.w * 57.0 + s.x), abs(lid - inside * steep) * size);
        }
    }
}
Pile heapOf(vec2 p, float share) {
    Pile pile = Pile(0.0, vec2(0.0), 0.0, 9.0);
    pileUp(p, 47.0, share * 0.95, 71, pile);
#if DETAIL > 0
    pileUp(p + 31.0, 92.0, share * share * 0.62, 72, pile);
    pileUp(p + 77.0, 23.0, share * 0.8 + 0.12, 73, pile);
#endif
#if DETAIL > 1
    pileUp(p + 53.0, 13.0, share * 0.8 + 0.1, 74, pile);
#endif
    return pile;
}
/**
 * @param at Place: x, height above the level of the match, z @param wall Direction of its surface @param dug What pit() says about it
 * @param broken Share that stones cover as the page has it, dust
 */
Ground paintRoad(vec3 at, vec3 wall, vec4 dug, vec2 broken, int surface, float wet) {
    vec2 p = at.xz, tilt = wall.xz / max(0.05, wall.y);
    float broad = noiseAt(p, 1500.0).g, fine = noiseAt(p + 91.0, 610.0).b, grains = noiseAt(p.yx, 390.0).g, steep = length(tilt);
    float packed = max(0.0, dug.a * 255.0 - ${WAVE_ZERO}.0) / ${PACKED_SCALE}.0, smoothed = smoothstep(0.1, 0.6, packed);
    float share = clamp((broken.x - ${LEAST_RUBBLE}) * ${(1 / (1 - LEAST_RUBBLE)).toFixed(3)}, 0.0, 1.0) * (1.0 - 0.8 * smoothed);
    // What lies between the stones: the layer of the hill that has come to light here, or rock that is ground to grit.
    float origin = max(0.0, dug.g * ${MAX_DEPTH}.0 + (broad - 0.5) * 30.0 + (fine - 0.5) * 34.0 + (grains - 0.5) * 18.0);
    // Below its beaches and meadows the hill is the same everywhere, or one would see the cells of the map.
    int layer = layerOf(surface == ${Surface.Grass} || (surface == ${Surface.Sand} && origin > 34.0) ? ${Surface.Soil} : surface, origin);
    bool isRock = layer == ${Layer.Bedrock} || layer == ${Layer.Gravel}, isSandy = layer == ${Layer.Sand} || layer == ${Layer.WetSand};
    // Earth that has slid down has buried some of them.
    share *= isRock ? 1.0 : 0.9;
    // Humps in the light and hollows in the shade. The light of the view only knows the shadows of high things and of deep holes.
    float level = heightOf(ground(p));
    float around = heightOf(ground(p + vec2(21.0, 0.0))) + heightOf(ground(p - vec2(21.0, 0.0))) + heightOf(ground(p + vec2(0.0, 21.0))) + heightOf(ground(p - vec2(0.0, 21.0)));
    float bowl = clamp((around * 0.25 - level) * 0.16, -1.0, 1.4);
    float shade = 0.0;
#if DETAIL > 0
    for (int i = 1; i < 4; i++) {
        float way = 15.0 * float(i) * float(i);
        shade = max(shade, smoothstep(-2.0, 9.0, heightOf(ground(p + SUN_WAY * way)) - level - way * 0.62));
    }
#endif
    // The lamp of the view darkens a steep wall once more, so the paint leaves some light in it: one sees the broken rock in the deepest hole.
    float light = max(-1.6, dot(tilt, SUN_WAY) * 2.6 - bowl * 1.5 - shade * 1.4);
    float tone = 3.7 + light + (fine - 0.5) * 1.5 + (broad - 0.5) * 1.2 + (grains - 0.5) * 1.3;
    // Splinters, each a few pixels of the painting.
    vec4 chip = dice(ivec2(floor(vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6) / 7.0)));
    tone += chip.w > 0.8 - 0.2 * share ? (chip.x > 0.35 ? 1.5 : -1.4) * (1.0 - smoothed) : 0.0;
    // Clay is lighter than the soil right below the turf, and rock that has just broken is lighter than all of them. On its way down
    // the earth has mixed with crushed stone, here more and there less.
    vec3 earth = isSandy ? blend(WET_SAND, tone) : blend(EARTH, tone - (layer == ${Layer.Clay} || layer == ${Layer.FrozenClay} ? 0.3 : 1.3));
    // The dust of it takes the yellow out of the earth.
    earth = mix(earth, dot(earth, vec3(0.3, 0.59, 0.11)) * vec3(1.05, 1.0, 0.92), 0.34);
    vec3 color = isRock ? blend(ROCK, tone + 0.3) : mix(earth, blend(ROCK, tone), 0.24 + 0.2 * share + 0.4 * smoothstep(0.38, 0.62, fine * 0.7 + grains * 0.3));
    vec3 normal = wall;
    if (isRock && steep > 0.62 && share < 0.75) {
        // A sill: the layers of the hill lie on each other in it.
        float high = vPoint.y + at.y + (broad - 0.5) * 22.0, band = floor(high / 11.0);
        vec4 r = dice(ivec2(int(band), 311));
        float crack = noiseAt(vec2(p.x + p.y, band * 37.0), 420.0).g;
        color = blend(ROCK, 3.4 + light * 0.6 + (r.x - 0.5) * 2.6 + (crack > 0.6 ? -1.6 : 0.0) + (fract(high / 11.0) > 0.78 ? 1.1 : 0.0));
    }
    Pile pile = heapOf(p, share);
    // Only the tops of stones look out of the earth, and what wheels have pressed down lies flat.
    float sunk = mix(4.0, 1.6, share) + 14.0 * smoothed;
    if (pile.high > sunk) {
        normal = normalize(vec3(tilt.x + pile.lean.x, 1.0, tilt.y + pile.lean.y));
        float facing = dot(normal, SUN), rough = (grains - 0.5) * 0.9 + (chip.y > 0.9 ? -0.8 : 0.0);
        // Fresh faces are light. Some pieces come from the old face of the rock and are dark, others are full of earth.
        float own = pile.own < 0.2 ? -1.5 : (pile.own - 0.6) * 1.5;
        float stoneTone = 2.5 + 3.4 * smoothstep(0.05, 0.95, facing) + own + rough + light * 0.35 + (pile.edge < 2.4 ? 0.7 : 0.0);
        vec3 stone = blend(ROCK, stoneTone);
        stone = pile.own > 0.78 ? mix(stone, blend(EARTH, stoneTone + 0.4), 0.45) : stone;
        // Earth and dust climb up their feet.
        color = mix(color, stone, smoothstep(0.0, 3.0, pile.high - sunk));
    }
#if DETAIL > 1
    // They throw a short shadow on what lies lower.
    float over = heapOf(p + SUN_WAY * 13.0, share).high - max(pile.high, sunk) - 9.0;
    color *= 1.0 - 0.42 * smoothstep(0.0, 6.0, over) * vec3(1.0, 0.96, 0.8);
#endif
    // Broken rock is never as dark as soaked earth. Ground that has just been hit is hot and dry, and the page has one number for both.
    float dry = 1.0 - max(wet, min(0.42, dug.b * 1.6));
    float dusty = clamp(broken.y * 1.3 - 0.25 + (fine - 0.5) * 0.8, 0.0, 1.0) * dry * normal.y;
    color = mix(color, blend(ROCK, clamp(4.9 + light + (grains - 0.5), 1.0, 6.4)), dusty * 0.36);
    // Wet earth is dark, and so is what has just come out of the ground.
    color *= 1.0 - vec3(0.36, 0.38, 0.4) * (1.0 - dry) * (isRock ? 0.75 : 1.0);
    return Ground(color, normal, 0.1 * wet + 0.2 * smoothed * wet, 0.0);
}
`;
/** GLSL: dust of broken stones on whatever is there. @param dusty 0..1 */
export const ROAD_DUST = `
vec3 dustOver(vec2 p, vec3 color, float dusty, float wet) {
    float lies = clamp(dusty * 1.5 - 0.5 * textureLod(uNoise, p / 830.0, 0.0).g, 0.0, 1.0) * (1.0 - 0.85 * wet);
    // On snow it is grey.
    float bright = min(0.55, dot(color, vec3(0.32, 0.5, 0.18)));
    return mix(color, vec3(0.66, 0.62, 0.54) * (0.5 + 0.95 * bright), 0.8 * lies);
}
`;
/**
 * GLSL for the classic view, whose ground is flat: stones of three sizes with their shadows, and the dust. Uses `stones` of the shader of pits.
 * @param at Pixel of the screen, counted from the origin of the map @param tone Of the earth that they lie in @param light Sun on it, 1 = flat ground
 * @param broken Share that stones cover as the page has it @param packed Tracks have pressed them down, see pit()
 */
export const ROAD_MARKS = `
float drawRubble(vec2 at, float tone, float light, float broken, float packed, inout int row) {
    float share = clamp((broken - ${LEAST_RUBBLE}) * ${(1 / (1 - LEAST_RUBBLE)).toFixed(3)}, 0.0, 1.0) * (1.0 - 0.7 * smoothstep(0.12, 0.7, packed));
    float stone = stones(at, vec2(17.0, 11.0), share * share * 0.55, 81);
    stone = stone == 0.0 ? stones(at + 5.0, vec2(10.0, 7.0), share * 0.62, 82) : stone;
    stone = stone == 0.0 ? stones(at + 2.0, vec2(5.0, 4.0), 0.1 + share * 0.6, 83) : stone;
    if (stone == 0.0) {
        return tone;
    }
    if (stone < -0.7) {
        return tone - 1.8;
    }
    row = ${Tone.Layers + Layer.Gravel};
    return 4.3 + stone * 1.2 + clamp((light - 1.0) * 2.4, -1.8, 1.2) + (hash(ivec3(at, 84)) - 0.5) * 0.9;
}
/** Film of dust over whatever is there: colour times strength, strength. */
vec4 dustFilm(float dusty, float clump, float wet) {
    return vec4(0.64, 0.6, 0.52, 1.0) * min(0.5, floor(clamp(dusty * 1.2 - 0.5 * clump, 0.0, 1.0) * 5.0) / 7.0) * (1.0 - 0.85 * wet);
}
`;
