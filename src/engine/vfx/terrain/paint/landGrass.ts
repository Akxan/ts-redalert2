import { LAND_BREEZE } from "./landBreeze";
/** GLSL: the meadow and its wind. */
export const LAND_GRASS = `
/** World units between two blades and between two looks for them, and half their width in pixels: fewer and broader ones save time. */
const float BLADE_CELL = DETAIL > 1 ? 27.0 : 36.0;
const float BLADE_STEP = DETAIL > 1 ? 18.0 : 32.0;
const float BLADE_WIDTH = DETAIL > 1 ? 1.0 : 1.3;
/** No value whatsoever may keep the graphics card busy for longer. */
const int MOST_LOOKS = 48;
/** Lower where the blades are real obstacles for the eye. */
#ifndef MEADOW_HEIGHT
#define MEADOW_HEIGHT 1.0
#endif
struct Meadow {
    float tall;   // art pixels
    float bend;   // art pixels at the tips, to the right
    float tone;
    float shade;  // of the dark between the blades
    float sun;
    float dry;
    float gaps;   // share of the blades that are missing
#ifdef FINE_MEADOW
    float rush;   // 1 where it is rushes, not grass
    float laid;   // 0 upright to 1 flat on the ground
    vec2 lie;     // direction in which it lies, length 1
    float straw;  // 0 as usual to 1 withered in a drought
#endif
};
#ifdef FINE_MEADOW
/**
 * Set by the caller that knows what has gone over the meadow: the direction in which the grass lies here, as long as it lies
 * flat (1 = on the ground), and whether some of it lies anywhere close by.
 */
vec2 landLie = vec2(0.0);
bool landTrodden = false;
/** Where a rush of air presses it at the moment: a direction, as long as it is strong. */
vec2 landBlown = vec2(0.0);
/** Whether a wave of it passes right here, or lets go: -1..1. */
float landWave = 0.0;
/** How much of the light the standing grass beside it takes away, 0..1. */
float landTrench = 0.0;
/** How damp the bottom of an old crater is, 0..1. Set by the painter: this is the ear of a rush. */
float landMarsh = 0.0;
bool landEar = false;
#endif
#ifdef FINE_MEADOW
/** Poison takes the green first, then it eats rust into every blade, and at last they are black. Some hold out for a little longer. */
vec3 withered(vec3 color, float tone, float chance) {
    float way = clamp(max(landKilled * 1.5 - 0.5 * chance, landSick * 0.66 - 0.34 * chance), 0.0, 1.0);
    color = mix(color, blend(STRAW, tone + 0.6), smoothstep(0.0, 0.22, way));
    vec3 rust = blend(RUST, tone + 0.5);
    color = mix(color, rust, smoothstep(0.24, 0.5, way));
    return mix(color, mix(blend(CINDER, tone + 0.2), rust * 0.62, step(0.84, fract(chance * 7.0))), smoothstep(0.55, 0.92, way));
}
/** The same as landBlown with the wind of the weather, and how much the blades tremble, 0..1. */
vec2 grassBlown = vec2(0.0);
float grassStir = 0.0;
${LAND_BREEZE}
#endif
vec3 grassColor(Meadow m, float tone, float chance) {
#ifdef FINE_MEADOW
    // Their rows lie one below the other.
    vec3 soft = blend(float(MEADOW_SHADE) - clamp(m.sun + (chance - 0.5) * 0.5, 0.0, 1.0), tone);
    soft = mix(soft, blend(GRASS_DRY, tone), clamp(m.dry * 0.8 + (chance - 0.6) * 0.4, 0.0, 0.9));
    float straw = max(m.straw, landDead);
    soft = straw > 0.0 ? mix(soft, blend(STRAW, tone + 0.5), clamp(straw * 1.25 + (chance - 0.7) * 0.7, 0.0, 0.96)) : soft;
    // Whatever has come up after a fire keeps its colour for long.
    float fresh = max(landYoung, 0.55 * smoothstep(0.02, 0.25, landAsh) * (1.0 - landDead));
    soft = fresh > 0.0 ? mix(soft, inkShoot(tone + 0.4 * landYoung), fresh) : soft;
    soft = mix(soft, vec3(1.0, 0.9, 0.7) * (0.25 + 0.1 * clamp(tone, 0.0, 7.0)), 0.55 * landFrost);
    return landSick > 0.0 ? withered(soft, tone, chance) : soft;
#endif
    int at = tone8(tone);
    vec3 color = mix(ink(GRASS_SHADE, at), ink(GRASS_SUN, at), clamp(floor(m.sun * 5.0 + chance), 0.0, 5.0) / 5.0);
    color = mix(color, ink(GRASS_DRY, at), clamp(floor(max(m.dry, landDead) * 4.0 + chance), 0.0, 4.0) / 4.0);
    color = landYoung > 0.0 ? mix(color, (landWintry ? ink(GRASS_DRY, tone8(tone - 0.6)) : ink(landAsh > 0.12 ? FRESH : SPROUT, tone8(tone - 1.3))), clamp(floor(landYoung * 3.0 + chance), 0.0, 3.0) / 3.0) : color;
    // Straw in the frost.
    return mix(color, vec3(1.0, 0.9, 0.7) * (0.25 + 0.1 * float(at)), 0.55 * landFrost);
}
/**
 * Gusts that run over the meadow in broad waves.
 * @return How strong it blows right here, 0..1, and how much it grows: positive where a gust arrives
 */
vec2 gustAt(vec2 p) {
    float here = airAt(p, 46.0, 1.0).r;
    float next = airAt(p + uWind.xy * 170.0, 46.0, 1.0).r;
    return vec2(smoothstep(0.25, 0.85, here), here - next);
}
Meadow meadowAt(vec2 p, float soil, float mud) {
    Meadow m;
    float lush = landFacts.a;
    m.sun = clamp((landBroad.g - 0.5) * 1.3 + (landFine.r - 0.5) * 0.7 + 0.6, 0.0, 1.0);
    m.dry = clamp(0.75 - lush * 1.6 + (landFine.g - 0.5) * 0.8, 0.0, 0.8);
    m.tall = ((7.0 + 9.0 * lush) * (0.7 + 0.5 * landFine.g) + 6.0 * landVerge) * MEADOW_HEIGHT;
    m.gaps = 0.04 + 0.2 * smoothstep(0.35, 0.95, 1.0 - m.sun) * landFine.r;
    vec2 lean = vec2(landBroad.r - 0.5, noiseAt(p, 6100.0).r - 0.5) * 2.0;
    m.tone = 2.75 + (landFine.g - 0.5) * 1.1 + (landBroad.g - 0.5) * 0.9;
#if DETAIL > 0
    vec2 gust = gustAt(p);
    float force = uWind.z;
    float breath = sin(uTime * 1.5033 + (landBroad.b + landFine.r) * 9.0);
#ifdef FINE_MEADOW
    // In its sheath of ice it stands stiffly, and snow holds what lies below it.
    float stiff = 1.0 - 0.9 * landIced;
    breath *= stiff;
    breezeAt(p);
    vec2 windy = breezePress() * stiff * (1.0 - 0.5 * landSnow);
    if (uWhirl.w > 0.0 || uEddyCount > 0) {
        windy += ((uWhirl.w > 0.0 ? whirlAt(p) : vec2(0.0)) + eddyAt(p)) * stiff * (0.7 + 0.6 * breezeWave);
        windy *= min(1.0, 0.94 / max(0.01, length(windy)));
    }
    force = length(windy);
    // Broad patches of a light wind give way to the fronts of the gusts as it grows.
    float patchy = (1.0 - uBreezeForm.z) * stiff;
    lean = lean * (1.0 - 0.6 * force) + uBreezeForce.xy * ((0.3 * force + 0.42 * gust.x * patchy * uWind.z) + 0.08 * breath) * (1.0 - 0.25 * m.dry);
    // The light undersides show where a gust arrives, behind it the blades straighten up again.
    m.tone += gust.y * (1.4 + 2.6 * uWind.z) * patchy + stiff * (breezeCrest * (0.2 + 2.7 * force) + 3.4 * breezeRise + (0.9 * breezeWave - 0.35) * force);
    grassBlown = landBlown * stiff + windy;
    grassBlown *= min(1.0, 0.94 / max(0.01, length(grassBlown)));
    grassStir = stiff * min(1.0, 0.12 + 1.1 * force + 0.9 * length(landBlown));
#else
    lean = lean * (1.0 - 0.6 * force) + uWind.xy * (force * (0.25 + 0.3 * force + (1.1 + 0.4 * uWind.w) * gust.x) + 0.08 * breath) * (1.0 - 0.25 * m.dry);
    // The light undersides show where a gust arrives, behind it the blades straighten up again.
    m.tone += gust.y * (1.9 + 3.6 * force + 1.6 * uWind.w) + (gust.x - 0.45) * 0.9 * force;
    // A storm presses the grass flat.
    m.tall *= 1.0 - 0.34 * smoothstep(0.55, 1.0, force) * (0.4 + 0.6 * gust.x);
#endif
#elif defined(FINE_MEADOW)
    // The plain meadow of weak devices: its strokes lean with the wind and away from a rotor, and waves of light run over it.
    float stiff = 1.0 - 0.9 * landIced, crest = plainBreezeAt(p);
    lean = lean * (1.0 - uBreezeForce.z) + (uBreezeForce.xy * uBreezeForce.z * (1.1 + 0.6 * crest) + (landBlown + eddyAt(p) + (uWhirl.w > 0.0 ? whirlAt(p) : vec2(0.0))) * 1.7) * stiff;
    m.tone += crest * (0.12 + 0.9 * uBreezeForce.z) * stiff;
#endif
#ifdef FINE_MEADOW
    // What has been worn away stands short. Whatever goes over it only lays it down.
    float pressed = smoothstep(0.12, 0.6, soil);
    m.tall *= (1.0 - 0.45 * pressed) * (1.0 - 0.18 * landIced) * (1.0 - 0.42 * landBeaten);
    // In a drought it withers, patch by patch.
    m.straw = landParched > 0.0 ? smoothstep(0.0, 0.6, landParched * 1.6 - landFine.r * 0.65 - landBroad.b * 0.45) : 0.0;
    m.tall *= 1.0 - 0.2 * m.straw;
    m.gaps += 0.16 * m.straw;
    // Dead stalks break and leave the crust below them bare. The first new ones are short.
    float broken = smoothstep(0.5, 1.0, landKilled);
    m.tall *= (1.0 - 0.52 * broken) * (1.0 - 0.6 * landHealing);
    m.gaps += 0.08 * landKilled + 0.6 * broken + 0.25 * landHealing;
    m.laid = min(1.0, length(landLie));
    m.lie = m.laid > 0.001 ? landLie / m.laid : vec2(0.0);
    // Rain weighs it down and makes it darker.
    m.tone -= 0.5 * landWet;
    m.rush = landMarsh * smoothstep(0.3, 0.5, landFine.g);
    m.tall *= 1.0 + 0.9 * m.rush;
    // Lying blades show their light undersides.
    m.tone += 0.55 * smoothstep(0.3, 0.9, m.laid) - 1.5 * landTrench;
    // So do those that the wash of a rotor turns over, wave by wave.
    float blown = length(landBlown);
    m.tone += (1.9 * landWave + 0.35 * blown) * (1.0 - m.laid);
#if DETAIL > 0
    lean *= 1.5 * (1.0 - 0.8 * m.laid) * (1.0 - 0.6 * min(1.0, blown + force));
#endif
#else
    // Feet and wheels press it flat. What they kill is known by the turf.
    float pressed = smoothstep(0.015, 0.11, soil);
    m.tall *= 1.0 - 0.6 * pressed;
    m.tone += 1.5 * pressed - 2.4 * pressed * (1.0 - pressed);
    // Always to the same side of the map: it must not swing round with the camera.
    lean += vec2(0.92, -0.92) * pressed;
#endif
    m.dry = min(1.0, m.dry + 0.5 * mud + 0.3 * pressed + landFrost);
    m.tone += landShade * 0.8 - 0.8 * mud;
    m.shade = mix(m.tone - 0.7, 0.55, smoothstep(0.3, 0.75, (1.0 - m.sun) * 0.55 + landFine.r * 0.45));
    m.tall *= 1.0 - 0.35 * mud;
#ifdef GRADUAL
    // The snow on it presses it down bit by bit.
    m.tall *= 1.0 - 0.45 * smoothstep(0.25, 0.95, landSnow);
#endif
    m.bend = dot(lean, landRight) * m.tall * 0.8;
    // Blades that lean away from the viewer look longer.
    m.tall = max(2.0, m.tall * (1.0 + clamp(dot(lean, uView) * 0.35, -0.4, 0.4)));
    return m;
}
#ifdef FINE_MEADOW
#ifndef PRESSED_GRASS
vec2 pressAt(vec2 p) {
    return landLie;
}
#endif
/** World units between two tufts, blades of a tuft, half their width at the root in pixels. */
const float TUFT_CELL = DETAIL > 1 ? 22.0 : 30.0;
const float TUFT_BLADES = 7.0;
const float TUFT_WIDTH = 0.5;
/** Shorter grass than this stands in smaller tufts, art pixels. */
const float SHORT_GRASS = 13.0;
/** Radians by which trodden grass leans at most, and how flat a tuft has to be to count as lying. */
const float LYING = 1.44;
const float LAID = 0.34;
/**
 * Way over the ground from the root of a blade to what a pixel of its length further up covers, world units.
 * @param lie Direction in which it lies, as long as it lies flat
 */
vec2 bladeWay(vec2 lie, out float rise) {
    float flatness = length(lie);
    float turn = LYING * min(1.0, flatness);
    rise = cos(turn);
    return uView * landDepth * rise + (flatness > 0.001 ? lie / flatness : vec2(0.0)) * sin(turn) * min(landDepth / max(uReach, 0.01), 3.0 * BRUSH);
}
/**
 * The nearest blade in front of p that is higher than floorAt there: height in art pixels, or -1.
 * The blades of a tuft stand side by side and fan out, so that the only one that can cover p follows from its place.
 * The tufts stand in rows, each of them shifted by chance: no order is seen in them.
 */
float findBlade(vec2 p, Meadow m, vec3 roots, float floorAt, out vec4 chance, out float part) {
    // Askew to the usual view: whoever looks along the rows or across them sees less of every blade.
    const mat2 TURNED = mat2(0.99619470, 0.08715574, -0.08715574, 0.99619470);
    // Both sizes mix where one goes over into the other.
    float size = TUFT_CELL * (m.tall + (landGrain - 0.5) * 3.0 < SHORT_GRASS * MEADOW_HEIGHT * 0.5 ? 0.62 : 1.0);
    vec2 start = TURNED * p / size;
    vec2 aside = TURNED * landRight * m.bend * BRUSH / size;
    vec2 toRight = TURNED * landRight * size / BRUSH;
    vec2 toDepth = TURNED * uView * size / landDepth;
    float share = 1.0 / m.tall;
    // Thin, but never thinner than what the picture can show.
    float least = 0.52 * uPixel3.x / BRUSH;
    // The tips stay above the cell of their root, where the search finds them.
    float room = size / BRUSH;
    float crowded = m.gaps > 0.35 ? 1.0 : 0.0;
    // Where something has gone over it, first what still stands, then what lies behind and below it.
    int first = landTrodden ? 1 : 0;
    for (int layer = first; layer <= first * 2; layer++) {
        float rise;
        vec2 way1 = bladeWay(m.lie * (layer < 2 ? min(m.laid, LAID) : max(m.laid, LAID)) + grassBlown * (layer < 2 ? 1.0 : 0.3), rise);
        vec2 back = TURNED * way1 / size;
        // The direction of a blade on the picture, in pixels per pixel of its length.
        vec2 axis = vec2(dot(way1, landRight) / BRUSH, dot(way1, uView) / landDepth);
        float seen = max(0.2, length(axis));
        axis /= length(axis) > 0.01 ? length(axis) : 1.0;
        float stride = max(1.0, 0.42 * size / max(length(way1), 0.4 * landDepth));
        float y = ceil(m.tall);
        ivec2 last = ivec2(-99999);
        for (int i = 0; i < MOST_LOOKS && y > floorAt - 0.6; i++, y -= stride) {
            float at = y * share;
            vec2 foot = start - back * y - aside * at * at;
            float row = floor(foot.y);
            float shift = float(scramble(ivec2(int(row), 1231)) & 255u) / 255.0;
            ivec2 cell = ivec2(floor(foot.x + shift), row);
            if (cell == last) {
                continue;
            }
            last = cell;
            vec4 tuft = dice(cell);
            vec2 root = vec2(cell) + vec2(0.34, 0.12) + tuft.xy * vec2(0.32, 0.76);
            vec2 way = start + vec2(shift, 0.0) - root;
            vec2 q = vec2(dot(way, toRight), dot(way, toDepth));
            // Along the blade and across it.
            q = vec2(q.x * axis.y - q.y * axis.x, dot(q, axis) / seen);
            // Low tufts and high ones.
            float up = q.y * share / (0.74 + 0.26 * tuft.w);
            if (q.y * rise < floorAt || q.y < 0.0 || up > 1.0) {
                continue;
            }
            float full = 1.0;
            if (landHurt) {
                // Every tuft dies and sprouts at its own time.
                vec4 turf = turfAt((root - vec2(shift, 0.0)) * size * TURNED);
                float grown = grownTo(sproutsAt(cell, tuft.w), turf.g);
                landYoung = 1.0 - smoothstep(0.15, 1.0, grown);
                landDead = deadAt(turf, tuft.y);
                landYoung *= 1.0 - landDead;
                full = mix(0.2, 1.0, smoothstep(0.0, 1.0, grown)) * (1.0 - 0.4 * landDead);
                if (grown <= 0.0) {
                    // Fire leaves stubble that falls to ash.
                    if (tuft.y > 1.6 * (turf.b - 0.35)) {
                        continue;
                    }
                    full = 0.16 + 0.14 * tuft.x;
                    landYoung = 0.0;
                    landDead = 1.0;
                }
                up /= full;
                if (up > 1.0) {
                    continue;
                }
            }
            // Every tuft leans a little its own way, and trembles with a time of its own.
            float quiver = grassStir > 0.0 ? sin(uTime * (13.0 + 11.0 * tuft.x) + tuft.y * 40.0 + 3.0 * up) * grassStir * 0.3 : 0.0;
            float off = q.x - (m.bend * axis.y + (tuft.z - 0.5 + quiver) * 0.5 * room) * up * up * full;
            float wide = (0.2 + 0.28 * up) * room * (0.45 + 0.55 * full);
            if (abs(off) > wide + 0.5) {
                continue;
            }
            // Where few are left they stand in clumps.
            float luck = crowded > 0.0 ? 0.35 * tuft.w + 0.65 * dice((cell >> 2) + 555).w : tuft.w;
            if (luck < 1.0 - (1.0 - m.gaps) * (up < 0.25 ? roots.x : up < 0.62 ? roots.y : roots.z)) {
                continue;
            }
            float place = (off / wide * 0.5 + 0.5) * (TUFT_BLADES - 1.0);
            float number = clamp(floor(place + 0.5), 0.0, TUFT_BLADES - 1.0);
            chance = fract(tuft * vec4(1.0, 5.0, 11.0, 23.0) + number * vec4(0.618, 0.382, 0.757, 0.236));
            if (landYoung > 0.2 && chance.y > 1.45 - landYoung) {
                // A shoot has few blades.
                continue;
            }
            // Short ones and long ones, now and then a stalk above all others.
            part = up / (chance.w > 0.93 ? 1.0 : 0.42 + 0.5 * chance.z);
            float beside = abs(place - number - (chance.x - 0.5) * 0.4) * wide * 2.0 / (TUFT_BLADES - 1.0);
            // Rushes carry a brown ear below their tip.
            landEar = m.rush > 0.4 && chance.z > 0.78 && part > 0.74 && part < 0.93;
            // Their roots do not stand in line: on snow and sand the foot of a tuft is seen.
            if (part <= 1.0 && q.y >= 3.2 * full * fract(chance.x * 5.0 + chance.y * 3.0) && beside < max(least, TUFT_WIDTH * (landEar ? 1.5 : 1.0 - 0.8 * part * part))) {
                // Whole tufts lie or stand, so the edge of a track is as ragged as they are.
                if (layer > 0 && (length(pressAt((root - vec2(shift, 0.0)) * size * TURNED)) > LAID * (0.7 + 0.6 * tuft.z)) != (layer == 2)) {
                    continue;
                }
                return q.y * rise;
            }
        }
    }
    landYoung = landDead = 0.0;
    landEar = false;
    return -1.0;
}
#else
/** The nearest blade in front of p that is higher than floorAt there: height in art pixels, or -1. */
float findBlade(vec2 p, Meadow m, vec3 roots, float floorAt, out vec4 chance, out float part) {
    vec2 start = p / BLADE_CELL;
    vec2 back = uView * landDepth / BLADE_CELL;
    vec2 aside = landRight * m.bend * BRUSH / BLADE_CELL;
    vec2 toRight = landRight * BLADE_CELL / BRUSH;
    vec2 toDepth = uView * BLADE_CELL / landDepth;
    float share = 1.0 / m.tall;
    float stride = max(1.0, BLADE_STEP / landDepth);
    // Follows a blade that would cover p with its tip, then with lower and lower parts.
    float y = ceil(m.tall);
    for (int i = 0; i < MOST_LOOKS && y > floorAt - 0.6; i++, y -= stride) {
        float at = y * share;
        ivec2 cell = ivec2(floor(start - back * y - aside * at * at));
        chance = dice(cell);
        vec2 way = start - vec2(cell) - 0.15 - chance.xy * 0.7;
        vec2 q = vec2(dot(way, toRight), dot(way, toDepth));
        part = q.y / (m.tall * (0.5 + 0.5 * chance.z));
        float up = q.y * share;
        if (landHurt && q.y >= floorAt && part <= 1.0) {
            vec4 turf = turfAt((vec2(cell) + 0.5) * BLADE_CELL);
            float grown = grownTo(sproutsAt(cell, chance.w), bareIn(turf));
            landYoung = 1.0 - smoothstep(0.15, 1.0, grown);
            landDead = deadAt(turf, chance.x);
            landYoung *= 1.0 - landDead;
            part = grown > 0.0 ? part / mix(0.25, 1.0, grown) : 2.0;
        }
        if (q.y < floorAt || part > 1.0 || abs(q.x - m.bend * up * up) >= (BLADE_WIDTH - 0.4 * part) * (1.0 + abs(m.bend) * share * up)) {
            continue;
        }
        // Where few are left they stand in tufts.
        float luck = m.gaps > 0.35 ? 0.35 * chance.w + 0.65 * dice((cell >> 2) + 555).w : chance.w;
        if (luck >= 1.0 - (1.0 - m.gaps) * (up < 0.25 ? roots.x : up < 0.62 ? roots.y : roots.z)) {
            return q.y;
        }
    }
    landYoung = landDead = 0.0;
    return -1.0;
}
#endif
/** The cheap meadow: every column of the picture is a row of strokes, one above the other, that lean along the flow. */
vec3 paintLawn(vec2 p, Meadow m, out float luck) {
    vec2 q = mapPixels(p);
    float at = q.y / 9.0 + dice(ivec2(int(floor(q.x * 0.5)), 31)).x;
    float up = fract(at);
    vec4 chance = dice(ivec2(floor(vec2((q.x - m.bend / m.tall * 9.0 * (up - 0.5)) * 0.62, at))));
    landDead = landHurt ? deadAt(vec4(0.0, landBare, landAsh, landWithered), chance.x) : 0.0;
    landYoung = landBare > 0.0 ? (1.0 - landDead) * (1.0 - smoothstep(0.15, 1.0, grownTo(sproutsAt(ivec2(floor(p / 22.0)), chance.w), landBare))) : 0.0;
    // Shoots are short.
    luck = up > 1.0 - 0.55 * landYoung ? 0.0 : chance.w;
    float tone = max(m.tone, 0.8) + up * 1.3 + (chance.y - 0.5) * 1.5;
#ifdef FINE_MEADOW
    // As broad as the strokes are, the pale tones of thin shoots look like straw.
    tone -= 1.5 * landYoung;
#endif
    // Some strokes are the dark between the blades, more of them in the shade.
    return grassColor(m, chance.z < 0.1 + 0.25 * (1.0 - m.sun) ? min(tone - 1.0, m.shade + 0.6) : tone, chance.x);
}
/** Heads of flowers: all of a colony are about equally high. */
bool paintColony(vec2 p, Meadow m, float head, inout vec3 color) {
#ifdef FINE_MEADOW
    // They nod with the grass around them.
    float rise;
    vec2 heart = p - bladeWay(grassBlown * 0.8, rise) * head - landRight * m.bend * 0.52 * BRUSH;
#else
    vec2 heart = p - uView * head * landDepth - landRight * m.bend * 0.52 * BRUSH;
#endif
    vec4 colony = noiseAt(heart + 5000.0, 4600.0);
    if (colony.g < 0.8) {
        return false;
    }
    ivec2 cell = ivec2(floor(heart / 52.0));
    vec4 r = dice(cell + 77);
    if (r.w > 0.16 + 4.0 * (colony.g - 0.8)) {
        return false;
    }
    vec2 q = toPixels(heart - (vec2(cell) + 0.5 + (r.xy - 0.5) * 0.4) * 52.0);
#ifdef FINE_MEADOW
    q *= 1.7;
#endif
    return paintFlower(q, dice(cell + 991), flowerSort(heart, 600.0 * (colony.ba - 0.5), r), color);
}`;
