import { Surface } from '@/engine/vfx/core/GroundModel';
import { LAND_TONES } from '@/engine/vfx/terrain/paint/landTones';
import { FASTEST_FLOW, QUAY } from './BankTraits';
import { MOST_PITS } from './BedPits';
import { MOST_SURGES } from './Surges';
import { tones } from './tones';
/** In front of an edge the water lies lower up to so far away, and is level again from there on. World units. */
export const LEVEL_FROM = 50, LEVEL_AT = 230;
/** How much of the rise at a flat bank, where it is a way along the ground, is height at an edge. */
export const EDGE_TIDE = 0.75;
/** World units per second that a river usually runs, and the seconds after which the clock of the shaders starts again. */
const STREAM_PACE = 42, CLOCK = 2048;
/** The bottom of rivers in snowy maps: gravel in cold light. */
const FROSTY_BED = [0x28303c, 0x384350, 0x4a5764, 0x5e6c79, 0x74838f, 0x8d9ba6, 0xa8b5be, 0xc6d0d7];
/**
 * GLSL for the land and for the water alike: where the line between them runs at this moment, and what lies on the bottom. Both sides
 * work out the same, so that nobody sees where one of them ends. Expects uNoise, uTime, uField and uClimate.
 * Defines: BEACH_DETAIL 0 for slow devices .. 3, BED_FROST on snowy maps.
 */
export const BEACH = `
/** See BankTraits: way to the bank, its softness and the openness of the water, and behind them edge, gravel, green, town. */
uniform highp sampler2DArray uBeach;
/** Rise of the water in world units, how murky it is, how rough, sun that gets down to the bottom. */
uniform vec4 uTide;
/** Where the wind blows, unit length, and how much water runs down the banks, 0..1. */
uniform vec3 uBlow;
/** See Surges. */
uniform vec4 uSurges[${MOST_SURGES}];
const vec2 BEACH_SUN = vec2(-0.4068, 0.9135);
/** Seconds from wave to wave. The clock starts again after a whole number of them. */
const float BEAT = 8.0;
/** Share of that time in which the water climbs. It takes longer to run back. */
const float UP = 0.3;
${tones('BED', LAND_TONES.WET_SAND)}
${tones('FROSTY', FROSTY_BED)}
${tones('PEBBLE', LAND_TONES.STONE)}
struct Beach {
    /** World units to the line where the water rests, positive on the water. */
    float way;
    /** From the land to the open water, unit length close to the bank. */
    vec2 away;
    /** How high the waves come: 0.3 on a pond, 1 and more in a storm that blows onto the land. */
    float force;
    float edge;
    float gravel;
    float green;
    float town;
};
struct Wash {
    /** World units behind the tip of the water, negative on what lies bare. */
    float over;
    /** Seconds since the last wave has left this place. */
    float since;
    float foam;
    /** World units above the resting line that the waves of these minutes reach. */
    float high;
    /** Steps of light on the wave that rolls in. */
    float swell;
};
/** World units to the bank, its softness, openness of the water. */
vec3 lineAt(vec2 p) {
    return textureLod(uBeach, vec3((p - uField.xy) / uField.zw, 0.0), 0.0).rgb;
}
vec4 beachDice(ivec2 c) {
    uint n = uint(c.x) * 73856093u ^ uint(c.y) * 19349663u;
    n = (n ^ (n >> 15u)) * 2246822519u;
    n = (n ^ (n >> 13u)) * 3266489917u;
    n ^= n >> 16u;
    return vec4(n & 255u, (n >> 8u) & 255u, (n >> 16u) & 255u, n >> 24u) / 255.0;
}
/** How firmly the ice of a snowy map holds to the bank. In sheltered water it is one sheet, and no wave gets to the land. */
float firmAt(vec2 p, float open) {
#ifdef BED_FROST
    return smoothstep(0.43, 0.55, textureLod(uNoise, p / 15000.0 + 0.23, 0.0).g + 0.4 * (0.32 - open));
#else
    return 0.0;
#endif
}
/** So far from the bank waves break and foam drifts, as high as they can get at a place. World units. */
float surfReach(float open) {
    return 110.0 + 165.0 * (0.3 + 0.22 * open + 1.2 * uTide.z * (0.25 + 0.75 * open));
}
/** @param line What lineAt gives for this place */
Beach beachAt(vec2 p, vec3 line) {
    vec4 bank = textureLod(uBeach, vec3((p - uField.xy) / uField.zw, 1.0), 0.0);
    vec2 away = vec2(0.0);
#if BEACH_DETAIL > 0
    if (line.x < surfReach(line.z)) {
        away = vec2(lineAt(p + vec2(32.0, 0.0)).x - lineAt(p - vec2(32.0, 0.0)).x, lineAt(p + vec2(0.0, 32.0)).x - lineAt(p - vec2(0.0, 32.0)).x);
        away /= max(length(away), 8.0);
    }
#endif
    // Where the wind blows onto the land the waves are high, behind a point of land and in bays it is calm.
    float force = 0.3 + 0.22 * line.z + uTide.z * (0.25 + 0.75 * line.z) * (0.6 - 0.6 * dot(away, uBlow.xy));
    force *= 1.0 - 0.85 * firmAt(p, line.z);
    return Beach(line.x + uTide.x * (1.0 - bank.r), away, force * smoothstep(0.1, 0.7, line.y) * (1.0 - bank.r), bank.r, bank.g, bank.b, bank.a);
}
/** How far one wave climbs at a place: every wave has tongues of its own. */
float tongueAt(vec2 q, float wave) {
    vec2 shift = fract(mod(wave + 256.0, 256.0) * vec2(0.618034, 0.754878));
    // Round where it comes high, with sharp corners between two of them.
    vec4 r = textureLod(uNoise, q / 3900.0 + shift, 0.0);
    float low = 1.0 - (0.45 * r.g + 0.55 * r.r);
    return 0.16 + 1.2 * (1.0 - low * low);
}
/** A net of foam: bubbles run together into lines with holes between them. */
float laceAt(vec2 p) {
    float broad = textureLod(uNoise, p / 1900.0 + 0.17, 0.0).g, fine = textureLod(uNoise, p / 330.0, 0.0).g;
    return smoothstep(0.1, 0.02, abs(fine + 0.35 * broad - 0.68));
}
#if BEACH_DETAIL > 2
/** World units that the waves of ships and shells push the water up the bank. In front of a wave it draws back. */
float surgeAt(vec2 q) {
    float sum = 0.0;
    for (int i = 0; i < ${MOST_SURGES}; i++) {
        vec4 ring = uSurges[i];
        if (ring.w <= 0.0) {
            break;
        }
        float off = length(q - ring.xy) - ring.z;
        sum += ring.w * (exp(-off * off / 2600.0) - 0.4 * exp(-(off - 82.0) * (off - 82.0) / 3600.0));
    }
    return clamp(sum, -14.0, 62.0);
}
#endif
/** What the waves do at a place right now. */
Wash washAt(vec2 p, Beach b) {
    // Everything that rolls in and runs back at a place belongs to the point of the line in front of it.
    vec2 q = p - b.away * clamp(b.way, -340.0, 220.0);
    vec4 broad = textureLod(uNoise, q / 9600.0, 0.0);
    float beat = uTime / BEAT + 2.4 * broad.r + 0.5 * broad.g, wave = floor(beat), age = beat - wave;
    float most = 128.0 * b.force, now = most * tongueAt(q, wave);
    float turn = age < UP ? 1.0 - age / UP : (age - UP) / (1.0 - UP);
    float run = now * (1.0 - turn * turn), surge = 0.0;
#if BEACH_DETAIL > 2
    surge = surgeAt(q) * (1.0 - b.edge);
#endif
    float over = b.way + run + surge, up = -b.way;
    Wash w = Wash(over, 60.0, 0.0, most * 1.15 + 9.0 + max(surge, 0.0), 0.0);
    // The foam is carried along by the water.
    float lace = laceAt(p + b.away * run);
    float wide = 3.5 + 15.0 * b.force + 5.0 * broad.b;
    float fresh = age < UP ? 1.0 : exp((UP - age) * BEAT / 1.7);
    // On quiet water there is foam only here and there.
    float lively = smoothstep(0.62, 0.95, textureLod(uNoise, q / 2600.0 + 0.4, 0.0).r + b.force * 0.75 + 0.1 * broad.g + 0.03 * surge);
    fresh *= 0.3 + 0.7 * lively;
    w.foam = smoothstep(-1.4, 0.6, over) * fresh * max(smoothstep(wide, wide * 0.3, over), lace * smoothstep(wide * 4.0, wide * 0.6, over));
#if BEACH_DETAIL > 0
    float before = most * tongueAt(q, wave - 1.0);
    if (over > 0.0) {
        w.since = 0.0;
    }
    else if (up < now && age > UP) {
        w.since = (age - UP - (1.0 - UP) * sqrt(max(0.0, 1.0 - up / now))) * BEAT;
    }
    else if (up < before) {
        w.since = (age + 1.0 - UP - (1.0 - UP) * sqrt(max(0.0, 1.0 - up / before))) * BEAT;
    }
    if (over <= 0.0) {
        // Where it turned back a thin line of bubbles stays, sinks in and dries.
        float last = up - now, former = up - before;
        float line = age > UP ? smoothstep(-5.5, -2.0, last) * smoothstep(1.2, -0.8, last) * exp((UP - age) * BEAT / 3.2) : 0.0;
        line = max(line, smoothstep(-5.0, -2.0, former) * smoothstep(1.2, -0.8, former) * exp((UP - 1.0 - age) * BEAT / 3.2));
        w.foam = max(w.foam, line * (0.35 + 0.65 * lace));
        w.foam = max(w.foam, 0.5 * lace * exp(-w.since / 0.9));
    }
    else if (b.way > -4.0) {
        // The next one rolls in, gets steep and breaks: the higher it is the farther out.
        float far = (64.0 + 110.0 * b.force) * (1.0 - age), e = b.way + (broad.g - 0.5) * 26.0 * min(1.0, 2.0 - 2.0 * age) - far;
        float breaks = smoothstep(0.86 - 0.5 * b.force, 0.99, age + 0.22 * (tongueAt(q, wave + 1.0) - 0.75));
        float crest = smoothstep(-1.4, 0.6, e) * max(smoothstep(wide, wide * 0.3, e), lace * smoothstep(wide * 3.4, wide * 0.6, e));
        w.foam = max(w.foam, crest * breaks * (0.4 + 0.6 * lively));
        float height = smoothstep(0.0, 0.5, age) * min(1.0, 0.35 + b.force);
        w.swell = height * (smoothstep(-9.0, 0.0, e) * smoothstep(26.0, 2.0, e) - 0.9 * smoothstep(-26.0, -7.0, e) * smoothstep(0.0, -7.0, e));
    }
#endif
    return w;
}
vec3 bedTone(float tone) {
    float at = clamp(tone - 0.5, 0.0, 6.99), low = floor(at);
#ifdef BED_FROST
    return mix(FROSTY[int(low)], FROSTY[int(low) + 1], smoothstep(0.12, 0.88, at - low));
#else
    return mix(BED[int(low)], BED[int(low) + 1], smoothstep(0.12, 0.88, at - low));
#endif
}
/** Stones as large as an egg or a fist, one at most per cell. A small one lies anywhere in its cell, so that no rows are seen. */
void pebbles(vec2 p, float size, int salt, float share, inout vec3 color) {
    vec2 cell = floor(p / size);
    vec4 r = beachDice(ivec2(cell) + salt);
    if (r.w > share) {
        return;
    }
    float big = 0.13 + 0.23 * fract(r.z * 7.31 + r.w / max(share, 0.01));
    vec2 way = p - (cell + 0.5 + (r.xy - 0.5) * (1.0 - 2.4 * big)) * size;
    float turn = r.z * 6.2832, radius = size * big;
    way += vec2(cos(turn), sin(turn)) * dot(way, vec2(cos(turn), sin(turn))) * 0.4;
    float edge = dot(way, way) / (radius * radius);
    if (edge < 1.0) {
        color = PEBBLE[int(clamp(1.1 + 3.9 * fract(r.y * 5.17) + 1.7 * dot(way, BEACH_SUN) / radius - 0.6 * edge, 0.0, 6.0))] * mix(vec3(0.8, 0.8, 0.8), vec3(0.92, 0.84, 0.74), r.y);
    }
    else {
        color *= 1.0 - 0.3 * smoothstep(1.9, 1.0, edge + 0.8 * dot(way, BEACH_SUN) / radius);
    }
}
/** The bottom, from the wet sand at the line down to where nobody sees it. */
vec3 bedAt(vec2 p, Beach b, float depth) {
    vec4 broad = textureLod(uNoise, p / 5200.0 + 0.31, 0.0), fine = textureLod(uNoise, (p + p.yx * vec2(0.31, -0.31)) / 1130.0, 0.0);
    // Ripples that the waves leave, a hand wide, along the bank.
    float hand = sin(b.way * 0.33 + broad.r * 27.0 + fine.r * 8.0);
    float tone = 4.3 + (0.4 * hand + 0.22 * hand * hand) * (1.0 - b.gravel) * smoothstep(-6.0, 26.0, b.way) + (fine.g - 0.5) * 1.3 + (broad.g - 0.5) * 1.5 - 0.7 * b.edge;
    vec3 color = bedTone(tone);
#if BEACH_DETAIL > 1
    // The waves sort the stones: heaps and streaks of them with sand between, and grit where they are thick.
    float heap = smoothstep(0.3, 0.66, 0.6 * fine.g + 0.4 * broad.g + 0.12 * hand), thick = b.gravel * (0.2 + 0.8 * heap);
    color = mix(color, PEBBLE[int(1.4 + 3.4 * fine.a)] * vec3(0.8, 0.77, 0.7), 0.55 * smoothstep(0.35, 0.85, thick));
    pebbles(mat2(0.79, 0.61, -0.61, 0.79) * p, 29.0, 811, 0.05 + 0.62 * thick, color);
    pebbles(mat2(0.96, -0.28, 0.28, 0.96) * p, 18.0, 97, 0.03 + 0.85 * thick, color);
#endif
#if BEACH_DETAIL > 0
    // Dark weed on the deeper ground, in patches.
    float weed = smoothstep(0.62, 0.7, broad.g * 0.62 + fine.g * 0.38 + 0.12 * b.green) * smoothstep(5.0, 20.0, depth);
    color = mix(color, mix(vec3(0.11, 0.17, 0.08), vec3(0.27, 0.35, 0.13), fine.b), 0.85 * weed);
#endif
    // As dark as all other sand in the rain.
    return color * (1.0 - vec3(0.3, 0.34, 0.36) * uClimate.y);
}
/** Light that the waves gather on the bottom: two nets that run through each other. */
float lightNet(vec2 p) {
    float one = textureLod(uNoise, p / 510.0 + uTime * vec2(0.0078125, 0.005859375), 0.0).r;
    float two = textureLod(uNoise, p.yx / 390.0 - uTime * vec2(0.0068359375, 0.0087890625), 0.0).r;
    float near = abs(one + two - 1.0);
    return 0.62 * smoothstep(0.11, 0.0, near) + 0.38 * smoothstep(0.32, 0.0, near);
}
/** World units that the water is deep: a gentle beach at first, then the ground falls away. @param bars Where sand lies in long banks, 0..1 */
float shelfAt(float way, float bars) {
    way = max(0.0, way) * mix(1.2, 0.62, smoothstep(0.2, 0.8, bars));
    return 0.35 * way * way / (way + 254.0);
}
/** In front of a wall it is deep at once. */
float depthAt(Beach b, float bars) {
    return shelfAt(b.way, bars) + 17.0 * b.edge * smoothstep(-3.0, 9.0, b.way) * smoothstep(340.0, 160.0, b.way);
}
/**
 * What is seen of the bottom, and of the light that the water sends back: a pale green over sand, and the farther it has to go
 * the more of its own colour it has.
 * @param open What is seen where it is deep
 * @param mud 0 clear .. 1 brown with earth
 */
vec3 seeThrough(vec3 bed, vec3 open, float depth, float mud) {
#ifdef BED_FROST
    vec3 shoal = vec3(0.36, 0.57, 0.57);
#else
    vec3 shoal = vec3(0.42, 0.64, 0.52);
#endif
    shoal = mix(shoal, vec3(0.1, 0.39, 0.44), smoothstep(8.0, 62.0, depth)) * (0.72 + 0.28 * uTide.w);
    // Under heavy clouds it is as grey as the open sea.
    shoal = mix(shoal, vec3(0.92, 1.0, 1.06) * dot(shoal, vec3(0.3, 0.59, 0.11)), 0.5 * uTide.z);
    vec3 water = mix(mix(shoal, open, smoothstep(24.0, 100.0, depth)), vec3(0.42, 0.35, 0.22), 0.8 * mud);
    return mix(water, bed, exp(-depth * mix(vec3(0.05, 0.0215, 0.027), vec3(0.075, 0.085, 0.11), mud)));
}
/** Fields of one depth with soft borders, as everything here is painted. */
float terraced(float depth) {
    float level = 3.2 * log2(1.0 + depth / 5.0), low = floor(level);
    return 5.0 * (exp2((low + smoothstep(0.25, 0.9, level - low)) / 3.2) - 1.0);
}
/** World units of water that the wash brings with it. */
float swashAt(Beach b, Wash w) {
    return 0.07 * clamp(w.over - max(b.way, 0.0), 0.0, 60.0);
}`;
/** GLSL for the water: hooks of the painter of the water, see WATER_SOFT there. Expects BEACH, and uReach. */
export const BEACH_WATER = `
uniform float uReach;
/** See BedPits. */
uniform vec4 uBedPits[${MOST_PITS}];
/** What lineAt gives for the place that is painted. */
vec3 waterLine;
#ifdef WATER_ICE
float waterFrost(vec2 p) {
    return firmAt(p, waterLine.z);
}
#endif
/** Farther out nothing can be made out on the bottom any more, but its light still turns the water green. @param mud See seeThrough */
vec3 shoals(vec3 open, float depth, float mud) {
#ifdef BED_FROST
    const vec3 BED = vec3(0.38, 0.44, 0.44);
#else
    const vec3 BED = vec3(0.54, 0.49, 0.33);
#endif
    // The small waves of the deep water are seen in it.
    return seeThrough(BED, open, terraced(depth), mud) * mix(1.0, 0.72 + 1.4 * dot(open, vec3(0.3, 0.59, 0.11)), exp(-0.022 * depth));
}
/** What drifts in the water. */
vec4 plumesAt(vec2 p) {
    return textureLod(uNoise, p / 8192.0 + uTime * vec2(0.0009765625, 0.00048828125), 0.0);
}
/** Where sand lies in long banks in front of the shore, 0..1. */
float barsAt(vec2 p) {
    vec4 bars = textureLod(uNoise, p / 15000.0 + 0.63, 0.0);
    return 0.6 * bars.r + 0.4 * bars.g;
}
/** Earth that the rain has washed in drifts far out in clouds. @param plume 0..1 */
float cloudsAt(float way, float gravel, float town, float plume) {
    return uTide.y * (1.25 - gravel - 0.8 * town) * (smoothstep(420.0, 20.0, way + 260.0 * (plume - 0.5)) + 0.45 * smoothstep(0.35, 0.7, plume) * smoothstep(900.0, 200.0, way));
}
vec3 waterShoals(vec2 p, float shore, vec3 color, out float open) {
    float depth = shelfAt(shore + uTide.x, barsAt(p)), mud = 0.0;
    if (uTide.y > 0.02) {
        vec4 bank = textureLod(uBeach, vec3((p - uField.xy) / uField.zw, 1.0), 0.0);
        mud = clamp(cloudsAt(shore, bank.g, bank.a, plumesAt(p).r), 0.0, 1.0);
    }
    open = smoothstep(4.0, 46.0, depth);
    return mix(color, shoals(color, depth, mud), smoothstep(WATER_SHOALS, 0.7 * WATER_SHOALS, shore));
}
/**
 * The bottom shows through, waves roll in and break.
 * @param color What is seen where the water is deep
 * @param waves Slope of the small waves
 * @param churned Foam that ships and shells leave, 0..1
 * @param open Set to how much of the light on deep water there is
 */
vec3 waterShallows(vec2 p, Bank bank, vec3 color, vec2 waves, float churned, out float open, out float foam) {
    Beach b = beachAt(p, vec3(bank.shore, waterLine.yz));
    // Farther out no wave breaks.
    float surf = surfReach(waterLine.z);
    Wash w = Wash(b.way, 60.0, 0.0, 0.0, 0.0);
    if (bank.shore < surf) {
        w = washAt(p, b);
    }
    vec4 plumes = plumesAt(p);
    // The bottom stays where it is, only what drifts in the water moves.
    float depth = depthAt(b, barsAt(p)) + swashAt(b, w) * smoothstep(surf, 0.5 * surf, bank.shore);
    // What has been stirred up from the bottom.
    float stirred = 0.8 * smoothstep(0.1, 0.55, churned) * (1.0 - 0.7 * b.town);
#if BEACH_DETAIL > 1
    for (int i = 0; i < ${MOST_PITS}; i++) {
        vec4 pit = uBedPits[i];
        if (pit.w <= 0.0) {
            break;
        }
        float far = length(p - pit.xy) / pit.z;
        if (far < 3.6) {
            // A hole with a wall of sand around it.
            depth = max(0.0, depth + pit.z * pit.w * (0.34 * smoothstep(1.0, 0.2, far) - 0.09 * smoothstep(0.42, 0.0, abs(far - 1.18))));
            stirred = max(stirred, smoothstep(0.62, 1.0, pit.w) * smoothstep(3.6, 0.6, far + 2.4 * (plumes.r - 0.5)));
        }
    }
#endif
    // It lies deeper than it looks, and the waves bend what is seen of it.
    vec2 below = p + uView * uReach * 0.5 * depth + waves * min(3.2, 0.24 * depth);
    vec3 bed = bedAt(below, b, depth);
    float sunny = uTide.w * smoothstep(1.0, 9.0, depth) * smoothstep(75.0, 16.0, depth);
#if BEACH_DETAIL > 1
    // From afar the lines are finer than a pixel: only their mean is left.
    sunny *= smoothstep(9.0, 3.0, uPixel3.x);
    if (sunny > 0.01) {
        bed *= 1.0 + sunny * (0.62 * lightNet(below) - 0.16);
    }
#endif
    // Rain washes earth into it, and the wash stirs up sand.
    float earth = clamp(cloudsAt(b.way, b.gravel, b.town, plumes.r), 0.0, 1.0), mud = max(earth, stirred);
    mud = max(mud, 0.5 * b.force * smoothstep(60.0, 0.0, b.way) * (1.0 - b.gravel) * smoothstep(0.35, 0.75, plumes.g));
    vec3 clear = seeThrough(bed, color, terraced(depth * (1.0 + 0.2 * (plumes.b - 0.5))), mud);
    float distinct = smoothstep(WATER_SHALLOWS, 240.0, bank.shore);
    color = distinct < 1.0 ? mix(shoals(color, depth, earth), clear, distinct) : clear;
    color *= 1.0 + 0.16 * w.swell;
    // In the shade of an edge.
    color *= 1.0 - 0.4 * b.edge * smoothstep(22.0, 2.0, b.way);
    open = smoothstep(4.0, 46.0, depth);
    foam = w.foam;
    if (b.edge > 0.05) {
        // At a wall the water only laps.
        float lap = 3.0 + 2.6 * waterBreath(p) + 5.0 * (textureLod(uNoise, p / 700.0, 0.0).g - 0.5) + 9.0 * uTide.z;
        foam = max(foam, 0.8 * b.edge * smoothstep(lap, lap - 2.5, b.way) * step(0.5, lap));
    }
    return color;
}
#if defined(WATER_STREAM) && WATER_DETAIL > 1
/** Current along x and z. */
uniform highp sampler2D uFlow;
vec2 flowAt(vec2 p) {
    return (textureLod(uFlow, (p - uField.xy) / uField.zw, 0.0).rg * 255.0 - 127.5) / 127.0 * ${FASTEST_FLOW.toFixed(1)};
}
/** Every field of a wide grid has its own straight way, they blend into each other. So the lanes follow every bend, and nothing tears while they move. */
vec2 waterStream(vec2 p) {
    const float FIELD = 512.0;
    // Most seas and lakes stand still.
    float moves = smoothstep(0.05, 0.16, length(flowAt(p)));
    if (moves <= 0.0) {
        return vec2(0.0);
    }
    vec2 at = p / FIELD - 0.5, corner = floor(at), share = smoothstep(0.2, 0.8, at - corner), sum = vec2(0.0);
    for (int i = 0; i < 4; i++) {
        vec2 side = vec2(i & 1, i >> 1), middle = (corner + side + 0.5) * FIELD, near_ = mix(1.0 - share, share, side);
        if (near_.x * near_.y < 0.015) {
            continue;
        }
        vec2 way = flowAt(middle);
        float pace = length(way);
        if (pace < 0.08) {
            continue;
        }
        vec2 along = way / pace, far = p - middle;
        far = vec2(dot(far, along), dot(far, vec2(-along.y, along.x)));
        // Whole repeats until the clock starts again.
        vec2 run = floor(pace * vec2(${(STREAM_PACE * CLOCK / 7600).toFixed(3)}, ${(STREAM_PACE * CLOCK / 1200).toFixed(3)}) + 0.5) * (uTime / ${CLOCK}.0);
        vec4 lane = textureLod(uNoise, far / vec2(7600.0, 760.0) - vec2(run.x, 0.0) + (corner + side) * vec2(0.377, 0.618), 0.0);
        vec4 bits = textureLod(uNoise, far / vec2(1200.0, 330.0) - vec2(run.y, 0.0) + (corner + side) * vec2(0.618, 0.291), 0.0);
        float light = (lane.g - 0.5) * 1.5 + (lane.r - 0.5) * 1.3 + (bits.g - 0.5) * 0.7;
        float thread = smoothstep(0.7, 0.95, lane.g) * smoothstep(0.45, 0.8, lane.r) * smoothstep(0.5, 0.75, bits.g + (bits.a - 0.5) * 0.35);
        sum += near_.x * near_.y * min(1.0, pace * 1.4) * vec2(light, thread);
    }
    return vec2(sum.x, 0.42 * sum.y) * moves;
}
#endif`;

/** GLSL for the land: the ground next to the water. Expects BEACH, and `mapKindAt`: what the map knows about it. */
export const BEACH_KINDS = `
/** World units to the bank: positive on the water, negative on land. */
float bankAt(vec2 p) {
    vec2 at = (p - uField.xy) / uField.zw;
    return any(lessThan(at, vec2(0.0))) || any(greaterThan(at, vec2(1.0))) ? -9999.0 : lineAt(p).x;
}
/** Where the map only knows a beach, or water beyond the line of the bank, a meadow may come down to it. In towns there is a paved quay, and behind it a lawn. */
int beachKind(vec2 p) {
    vec4 bank = textureLod(uBeach, vec3((p - uField.xy) / uField.zw, 1.0), 0.0);
    return bank.a > 0.5 ? bankAt(p) > -${QUAY}.0 ? ${Surface.Hard} : ${Surface.Grass} : bank.b > 0.5 ? ${Surface.Grass} : ${Surface.Sand};
}
int kindAt(vec2 p) {
    int kind = mapKindAt(p);
    return kind == ${Surface.Sand} || kind == ${Surface.Water} ? beachKind(p) : kind;
}`;
/** GLSL for the land: the wash that runs over it. Expects BEACH and the painter of the land. */
export const BEACH_LAND = `
/** How far up the sand is dark with water, 0..1. */
float dampAt(vec2 p, Beach b, Wash w) {
    float up = -b.way + (noiseAt(p, 1500.0).g - 0.5) * 24.0;
    return max(0.9 * smoothstep(w.high + 7.0, w.high * 0.55, up), exp(-w.since / 11.0)) * (1.0 - b.town);
}
#if BEACH_DETAIL > 1
/** Little beds in which rain runs down to the water: how far one of them is filled here, and the way to its middle in shares of its width. */
vec2 runnelAt(vec2 p, Beach b) {
    const float SIZE = 470.0;
    float up = max(-b.way, 0.0);
    // All of a bed belongs to the point of the line where it ends.
    vec2 q = p + b.away * up, cell = floor(q / SIZE);
    vec4 r = beachDice(ivec2(cell) + 4411);
    float far = 210.0 + 190.0 * r.z;
    if (r.w > 0.62 || up > far) {
        return vec2(0.0);
    }
    float bends = (textureLod(uNoise, vec2(r.z, up / 2900.0), 0.0).g - 0.5) * 120.0 + (textureLod(uNoise, vec2(r.y, up / 1700.0), 0.0).g - 0.5) * 30.0;
    float off = dot(q - (cell + 0.35 + 0.3 * r.xy) * SIZE, vec2(-b.away.y, b.away.x)) + bends * smoothstep(0.0, 90.0, up);
    // It runs out into a small fan.
    float wide = (7.0 + 5.0 * r.x) * (1.0 - 0.6 * up / far) + 15.0 * smoothstep(40.0, 0.0, up);
    return vec2(smoothstep(far, far * 0.6, up), off / wide);
}
#endif
/** The beach goes over into the bottom of the water, the wash runs over it and leaves its foam and its finds there. */
void washBeach(vec2 p, Beach b, Wash w, float damp, inout vec3 color, inout vec3 normal, inout float gloss) {
    vec4 grain = noiseAt(p, 610.0);
    float up = -b.way, sand = 1.0 - b.town;
    color = mix(color, bedAt(p, b, 0.0), sand * max(smoothstep(0.05, 0.8, damp + (grain.g - 0.5) * 0.3 * step(0.02, damp)), smoothstep(30.0, 7.0, up + (grain.g - 0.5) * 30.0)));
    // Weed, twigs and shells lie where the highest waves of the last days have ended, in heaps with much bare sand between them.
    vec4 heap = noiseAt(p, 2700.0);
    float line = up - (34.0 + 54.0 * b.force * step(uTide.z, 0.3)) + (heap.g - 0.5) * 70.0 + (grain.r - 0.5) * 22.0;
    float finds = smoothstep(1.0, 0.0, abs(line) / (2.0 + 15.0 * smoothstep(0.5, 0.85, heap.r))) * smoothstep(0.44, 0.6, heap.r);
    finds *= smoothstep(0.5, 0.6, noiseAt(p.yx, 290.0).g * 0.6 + grain.a * 0.4) * sand * (1.0 - b.edge);
    color = mix(color, mix(vec3(0.17, 0.13, 0.09), vec3(0.36, 0.34, 0.17), grain.a), 0.75 * finds);
#if BEACH_DETAIL > 1
    if (uBlow.z > 0.03 && sand * (1.0 - b.edge) > 0.5) {
        vec2 runnel = runnelAt(p, b);
        float full = runnel.x * smoothstep(0.03, 0.6, uBlow.z), aside = abs(runnel.y);
        if (full > 0.0 && aside < 2.6) {
            // Damp sand on both sides, the one towards the sun is lit. Light runs down with the water.
            float drops = textureLod(uNoise, vec2(runnel.y * 0.05, up / 520.0 + uTime * 0.1875), 0.0).g, film = full * smoothstep(1.0, 0.7, aside);
            color = mix(color, bedAt(p, b, 0.0) * (0.8 + 0.12 * runnel.y * smoothstep(1.6, 1.0, aside)), 0.85 * full * smoothstep(2.6, 1.1, aside + 0.8 * (grain.g - 0.5)));
            color = mix(color, mix(vec3(0.36, 0.38, 0.35), vec3(0.7, 0.78, 0.8), smoothstep(0.55, 0.85, drops)), 0.6 * film);
            gloss = max(gloss, 0.5 * film);
        }
    }
#endif
    if (w.over > 0.0) {
        color = seeThrough(color, vec3(0.1, 0.3, 0.4), swashAt(b, w) + depthAt(b, 0.5), uTide.y * (1.0 - b.gravel));
        normal = vec3(0.0, 1.0, 0.0);
        gloss = 0.5;
    }
    else {
        // It mirrors the sky until the water has sunk in. The tip of the wave throws a small shadow.
        float film = exp(-w.since / 1.8);
        color *= (1.0 - 0.13 * film) * (1.0 - 0.28 * smoothstep(-6.0, -0.4, w.over) * smoothstep(1.0, 6.0, w.high));
        gloss = max(gloss, 0.62 * film + 0.2 * damp);
        normal = normalize(mix(normal, vec3(0.0, 1.0, 0.0), film));
    }
    color = mix(color, vec3(0.90, 0.95, 0.90), w.foam);
    gloss *= 1.0 - w.foam;
}`;
