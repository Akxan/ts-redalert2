import { ASHES, STAGES } from "./turfRules";
const number = (value: number) => value.toFixed(3);
/** GLSL: the memory of the meadow, see `TurfMap`. Expects `uTiles` of LAND_KINDS. */
export const TURF_MAP = `
#define TURF
uniform highp sampler2D uTurf;
/** A building close by, missing turf, what is left of a fire, dead grass that still stands: 0 to 1 each. */
vec4 turfAt(vec2 p) {
    return textureLod(uTurf, p / 256.0 / vec2(textureSize(uTiles, 0)), 0.0);
}`;
/** GLSL: what is seen of turf that dies and comes back. Expects LAND_COMMON and LAND_THINGS. */
export const TURF_STAGES = `
#ifndef TURF
vec4 turfAt(vec2 p) {
    return vec4(0.0, landBare, landAsh, landWithered);
}
#endif
/** Set by the painter: how young what it has just painted is, 0 = old grass to 1 = a shoot. No soot lies on it. */
float landYoung = 0.0;
/** How dead it is, 0..1. */
float landDead = 0.0;
/** How much of the soot on the ground sticks to it: earth takes all of it, living grass only what has just come down. */
float landSooted = 1.0;
/** The classic view has never shown how the ground at the walls of a building is trodden down. */
float bareIn(vec4 turf) {
#ifdef FINE_MEADOW
    return turf.g;
#else
    return turf.g * (1.0 - smoothstep(0.0, 0.25, turf.r));
#endif
}
/** A plant sprouts as soon as less than this of the turf around it is missing. Their neighbours sprout at about the same time. */
float sproutsAt(ivec2 cell, float own) {
    return mix(${number(STAGES.closed)}, ${number(STAGES.sprouts)}, 0.42 * own + 0.58 * dice((cell >> 2) + 777).z);
}
/** How far it has grown up since, 0..1. Negative: it has not sprouted yet. */
float grownTo(float sprouts, float bare) {
    return min(1.0, (sprouts - bare) / min(0.42, sprouts));
}
/** Share of the plants that are missing. */
float goneAt(float bare) {
    return clamp((bare - ${number(STAGES.closed)}) / ${number(STAGES.sprouts - STAGES.closed)}, 0.0, 1.0);
}
/** Colour of a shoot: pale, of the freshest green where a fire has manured the ground, and dry in the winter. */
vec3 inkShoot(float tone) {
    return landWintry ? blend(GRASS_DRY, tone + 0.4) : mix(blend(SPROUT, tone), blend(FRESH, tone), smoothstep(0.03, 0.25, landAsh));
}
/** Place on the ground of something that is seen at p and stands q art pixels to the left of and below it. */
vec2 footOf(vec2 p, vec2 q) {
    return p - landRight * q.x * BRUSH - uView * q.y * landDepth;
}
/** How dead a tuft is, 0..1. What a fire has spared is scorched at first, soon it turns green again. */
float deadAt(vec4 turf, float own) {
    return max(smoothstep(0.02, 0.35, turf.a + (own - 0.5) * 0.12), 0.9 * smoothstep(${number(ASHES.grey)}, ${number(ASHES.black)}, turf.b + (own - 0.5) * 0.1));
}
/** Seed leaves and moss on bare earth, before the first blades: single green dots, then whole patches of them. */
void paintSeedlings(vec2 p, inout vec3 color) {
    // They come up in patches.
    float patchy = noiseAt(p, 900.0).b * 0.6 + landFine.g * 0.4;
    float thick = clamp((${number(STAGES.sprouts + 0.08)} - landBare) * (0.4 + 3.6 * patchy * patchy), 0.0, 1.0);
    if (thick <= 0.0) {
        return;
    }
    // From far away they are only a breath of green.
    float far = smoothstep(4.0, 11.0, uPixel3.x);
    vec3 green = mix(ink(MOSS, 3.4 + (landGrain - 0.5) * 1.6), inkShoot(3.0 + (landGrain - 0.5) * 1.6), 0.7);
    float breath = thick * (0.16 + 0.3 * far) * smoothstep(0.1, 0.7, thick + 0.4 * landGrain);
    color = mix(color, green, breath);
    landYoung = max(landYoung, breath);
#if DETAIL > 0
    if (far < 1.0) {
        ivec2 cell = ivec2(floor(p / 20.0));
        vec4 r = dice(cell + 2741);
        if (r.w < thick) {
            // A thin stalk with two leaves that open, and the shadow at its foot.
            float tall = 1.3 + 1.5 * r.z * thick;
            vec2 q = toPixels(p - (vec2(cell) + 0.5 + (r.xy - 0.5) * 0.3) * 20.0) + vec2(0.0, 0.5 * tall);
            float up = q.y / tall, off = abs(abs(q.x + (r.y - 0.5) * q.y * 0.5) - 0.75 * up * up);
            float leaf = up > 0.0 && up < 1.0 ? smoothstep(0.75, 0.4, off / (0.45 + 0.35 * up)) * (1.0 - far) : 0.0;
            color *= 1.0 - 0.3 * (1.0 - far) * smoothstep(1.3, 0.5, length(vec2(q.x - 0.7, q.y * 1.4)));
            color = mix(color, inkShoot(1.7 + 2.2 * up + 1.2 * r.x), leaf);
            landYoung = max(landYoung, leaf);
        }
    }
#endif
}`;
/** GLSL: who comes first on bare ground and has to give way to the grass later. Expects LAND_GRASS. */
export const TURF_PIONEERS = `
/** How many of them there are at a place, 0..1. */
float pioneersAt(float bare) {
    return smoothstep(${number(STAGES.weeds[0])}, ${number(STAGES.weeds[0] - 0.2)}, bare) * smoothstep(${number(STAGES.weeds[1])}, ${number(STAGES.weeds[1] + 0.2)}, bare);
}
/** Rosettes of weeds that lie flat on the ground, as of dandelion and plantain. */
bool paintRosette(vec2 p, float share, inout vec3 color) {
    ivec2 cell = ivec2(floor(p / 74.0));
    vec4 r = dice(cell + 3907);
    float size = 13.0 * smoothstep(0.0, 0.25, share * 0.62 - r.w) * (0.6 + 0.4 * r.z);
    if (size < 2.0) {
        return false;
    }
    vec2 way = p - (vec2(cell) + 0.3 + 0.4 * r.xy) * 74.0;
    float far = length(way) / size, turn = atan(way.y, way.x) * (2.5 + floor(r.z * 2.0)) + r.x * 6.3, leaf = abs(cos(turn));
    if (far > 0.3 + 0.7 * leaf) {
        return false;
    }
    // Every leaf has a light rib and a dark edge.
    color = ink(LEAF, 2.5 + (leaf > 0.9 ? 1.1 : 0.0) + 1.2 * r.y - 1.2 * smoothstep(0.7, 1.0, far / (0.3 + 0.7 * leaf)) - dot(way, SUN_WAY) / size * -0.7);
    return true;
}
/** Dandelions, daisies and poppies, each on its short stalk. */
bool paintPioneer(vec2 p, Meadow m, float share, inout vec3 color) {
    for (int i = 0; i < 2; i++) {
        float head = i == 0 ? 2.5 : 5.5;
        vec2 heart = p - uView * head * landDepth - landRight * m.bend * 0.2 * BRUSH;
        ivec2 cell = ivec2(floor(heart / 47.0));
        vec4 r = dice(cell + 1451 * (i + 1));
        // They stand in groups too.
        if (r.w > share * 0.6 * smoothstep(0.25, 0.75, noiseAt(heart, i == 0 ? 2300.0 : 3700.0).g)) {
            continue;
        }
        vec2 q = toPixels(heart - (vec2(cell) + 0.5 + (r.xy - 0.5) * 0.4) * 47.0);
#ifdef FINE_MEADOW
        q *= 1.2;
#endif
        if (paintFlower(q, dice(cell + 733), i == 0 ? (r.z > 0.42 ? 2 : 0) : r.z > 0.3 ? 4 : 5, color)) {
            return true;
        }
    }
    return false;
}
/** Everything that is flat on bare earth and makes a meadow of it again. */
void growOver(vec2 p, inout vec3 color) {
    if (landFrost < 0.5) {
        paintSeedlings(p, color);
#if DETAIL > 0
        landYoung = paintRosette(p, pioneersAt(landBare), color) ? 1.0 : landYoung;
#endif
    }
}`;
