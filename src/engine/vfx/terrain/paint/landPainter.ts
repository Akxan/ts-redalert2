import { Surface } from "../../core/GroundModel";
import { LAND_COMMON } from "./landCommon";
import { LAND_DRIFT } from "./landDrift";
import { LAND_EARTH } from "./landEarth";
import { LAND_GRASS } from "./landGrass";
import { LAND_HARD } from "./landHard";
import { LAND_SNOW } from "./landSnow";
import { LAND_THINGS } from "./landThings";
import { LAND_TONES } from "./landTones";
import { RAIN_RINGS } from "./rainRings";
import { ASHES } from "../turf/turfRules";
import { TURF_PIONEERS, TURF_STAGES } from "../turf/turfShader";
/**
 * GLSL painter of all land surfaces, see `paintLand`. Expects `kindAt` of LAND_KINDS and the define
 * DETAIL: 0 still and simple, 1 with wind, 2 everything.
 */
export const LAND_PAINTER = `
${LAND_COMMON}
${RAIN_RINGS}
${LAND_THINGS}
${LAND_SNOW}
${TURF_STAGES}
${LAND_GRASS}
${TURF_PIONEERS}
${LAND_DRIFT}
${LAND_EARTH}
${LAND_HARD}
/** Grass that reaches higher than this sticks out of full snow, world units. */
const float TIP_DEPTH = 190.0;
/** Kinds of ground that are painted from scratch and may grow over others. */
bool isSoft(int kind) {
    return kind < ${Surface.Hard} || kind == ${Surface.Sand} || kind == ${Surface.Snow};
}
/** The kind of ground at p with a natural border: soft ground creeps over roads, never the other way round. */
int bordered(vec2 p, int own) {
    vec2 bend = (noiseAt(p, 1900.0).rg - 0.5) * 110.0 + (noiseAt(p, 520.0).gb - 0.5) * 34.0;
    int other = kindAt(beside(p, bend * (isSoft(own) ? 1.0 : 0.3)));
    return isSoft(other) ? other : own;
}
/** How dense grass grows on a kind of ground. */
float growth(int kind) {
    return kind == ${Surface.Grass} ? 1.0
        : kind == ${Surface.Soil} ? 0.55 * smoothstep(0.72, 0.86, landFine.g)
        : kind == ${Surface.Sand} ? 0.4 * smoothstep(0.86, 0.96, landFine.g)
        : kind == ${Surface.Snow} ? 0.3 * smoothstep(0.9, 0.98, landFine.g) : 0.0;
}
/** Sparse things in a meadow that are higher than the grass: bushes, stones, mushrooms, clover. */
bool paintGuest(vec2 p, inout Meadow m, out float up, inout vec3 color) {
    up = 0.0;
    Thing thing = thingAt(p, 256.0, 5.0, 0.3);
    vec4 chance = thing.chance;
    vec2 q = thing.place;
    bool isBush = chance.w < 0.04 + 0.05 * landFacts.a;
    bool isStone = chance.w > 0.94;
#ifdef FINE_MEADOW
    if (!isStone && m.laid > 0.5) {
        return false;
    }
#endif
    if (!isBush && !isStone && (chance.w < 0.885 || landFrost > 0.5)) {
        return false;
    }
    float bare = landHurt ? bareIn(turfAt(footOf(p, q))) : 0.0;
    if (bare > 0.1 && !isStone && !isBush) {
        return false;
    }
    if (isBush && bare > 0.0) {
        // It shoots out again from its stump, slower than the grass around it.
        float grown = (0.8 - bare) / 0.8;
        if (grown <= 0.0) {
            up = max(0.0, q.y);
            return paintStump(q, chance, color);
        }
        q /= mix(0.3, 1.0, smoothstep(0.0, 1.0, grown));
    }
    // Lower grass around it, and its shadow.
    vec2 size = isBush ? vec2(13.0, 9.0) : isStone ? vec2(10.0, 9.0) : vec2(9.0, 6.0);
    float near = smoothstep(0.7, 1.5, length((q - vec2(0.0, 3.0)) / size));
    m.tall *= mix(0.4, 1.0, near);
    if (isBush || isStone) {
        m.tone -= 1.5 * (1.0 - smoothstep(0.6, 1.0, length((q - vec2(3.0, -1.0)) / vec2(size.x * 0.9, 4.0))));
#ifdef FINE_MEADOW
        q.x -= isBush && q.y > 2.0 ? clamp((m.bend + dot(grassBlown, landRight) * 26.0) * 0.003 * q.y * q.y, -4.0, 4.0) + 0.45 * grassStir * sin(uTime * 9.0 + q.y * 0.9 + chance.x * 40.0) : 0.0;
#else
        q.x -= isBush && q.y > 2.0 ? floor(m.bend * 0.012 * q.y * q.y + 0.5) : 0.0;
#endif
        up = max(0.0, q.y);
        return isBush ? paintBush(q, chance, color) : paintStone(q, chance, 0.5, color);
    }
    if (chance.w > 0.905) {
        return paintClover(p, q - vec2(0.0, 4.0), chance, color);
    }
    up = max(0.0, q.y);
    return paintMushrooms(q, chance, color);
}
bool findStanding(vec2 p, int kind, float soil, float mud, out Ground g) {
    vec3 roots = vec3(max(growth(kind), landWeeds));
    landYoung = landDead = 0.0;
    g = Ground(vec3(0.0), vec3(0.0, 1.0, 0.0), 0.0, 0.0);
#if DETAIL > 0
    Meadow m = meadowAt(p, soil, mud);
    if (!landPlain && landWeeds == 0.0) {
#ifdef FINE_MEADOW
        float rise;
        vec2 step2 = bladeWay(m.lie * m.laid + grassBlown, rise) * m.tall;
#else
        vec2 step2 = uView * m.tall * landDepth;
#endif
        vec2 middle = p - step2 * 0.43;
        vec2 far = p - step2 * 0.8;
        roots.y = growth(bordered(middle, kindAt(middle)));
        roots.z = growth(bordered(far, kindAt(far)));
    }
    if (max(roots.x, max(roots.y, roots.z)) <= 0.0) {
        return false;
    }
    if (kind != ${Surface.Grass}) {
        // Tufts on open ground: dry, and gusts do not make them flash as they do with a meadow.
        m.dry = kind == ${Surface.Snow} ? 1.0 : max(m.dry, 0.7);
        m.tone = mix(2.7 + landShade * 0.8, m.tone, 0.45);
    }
    float floorAt = 0.0;
    bool stands = false;
    if (min(roots.x, roots.z) == 1.0 && !landDug) {
        stands = paintGuest(p, m, floorAt, g.color);
        floorAt = stands ? floorAt : 0.0;
        float head = m.tall * 0.72;
#ifdef FINE_MEADOW
        g.color = stands && landSick > 0.0 ? withered(g.color, 1.0 + 6.0 * dot(g.color, vec3(0.32, 0.5, 0.18)), 0.4) : g.color;
        if (m.laid < 0.3 && head > floorAt && soil < 0.2 && landBare < 0.1 && landFrost < 0.5 && landSick < 0.5 && paintColony(p, m, head, g.color)) {
#else
        if (head > floorAt && soil < 0.2 && landBare < 0.1 && landFrost < 0.5 && paintColony(p, m, head, g.color)) {
#endif
            g.lift = head * landDepth / uReach;
            return true;
        }
    }
    float pioneers = landBare > 0.0 && landFrost < 0.5 && landSick < 0.5 && roots.x == 1.0 ? pioneersAt(landBare) : 0.0;
#ifdef FINE_MEADOW
    // Where somebody has just walked or driven they lie below the grass, and stand up with it.
    pioneers *= (1.0 - landMarsh) * (1.0 - smoothstep(0.15, 0.6, m.laid));
#endif
    if (pioneers > 0.0 && !stands && paintPioneer(p, m, pioneers, g.color)) {
        g.lift = 4.0 * landDepth / uReach;
        landYoung = 1.0;
        return true;
    }
    vec4 chance;
    float part;
    float up = findBlade(p, m, roots, floorAt, chance, part);
    g.lift = max(0.0, up) * landDepth / uReach;
    if (up >= 0.0) {
        // On a dark slope single blades still stand out.
        float tone = max(m.tone - 0.1, 0.8) + part * 2.1 + (chance.y - 0.5) * 1.0;
        // Mud splashes up to the lower half of the blades.
#ifdef FINE_MEADOW
        tone = max(m.tone - 0.5, 0.6) + part * 1.9 + (chance.y - 0.5) * 1.3 + (part > 0.75 && chance.x > 0.9 ? 1.2 : 0.0);
        g.color = grassColor(m, tone, chance.x);
        if (m.rush > 0.0) {
            g.color = landEar ? blend(STRAW, 0.7 + 1.3 * chance.y) : mix(g.color, blend(LEAF, 1.6 + part * 2.4 + (chance.y - 0.5)), 0.8 * m.rush);
        }
        g.color = mix(g.color, blend(MUD, tone - 0.6), 0.75 * smoothstep(0.0, 0.3, mud * 0.8 - 0.25 - part));
        g.gloss = 0.22 * landWet * part;
#else
        g.color = part < mud * 0.6 - 0.2 * chance.x ? ink(MUD, tone - 1.7) : grassColor(m, tone + (part > 0.8 && chance.x > 0.93 ? 1.7 : 0.0), chance.x);
#endif
#ifdef GRADUAL
        if (landIced > 0.0) {
            iceOnBlade(part, chance, g);
        }
        g.color = landSnow > 0.0 ? snowOnGrass(g.color, part, chance) : g.color;
        if (landDrops > 0.0) {
            dropOnBlade(part, chance, g);
        }
#endif
        return true;
    }
    if (stands) {
        return true;
    }
    // Between the blades. Where many are missing the earth shows.
    if (roots.x == 1.0 && max(m.gaps, goneAt(landBare)) < 0.35 + 0.3 * landFine.a) {
        landDead = landHurt ? deadAt(vec4(0.0, landBare, landAsh, landWithered), landGrain) : 0.0;
        g.color = grassColor(m, m.shade, 0.5);
#ifdef FINE_MEADOW
        g.color = grassColor(m, min(m.shade + 0.2, m.tone - 0.7) + (landGrain - 0.5) * 0.7, landGrain);
#endif
#ifdef GRADUAL
        if (landIced > 0.0) {
            iceOnBlade(0.3 * landGrain, vec4(landGrain, landFine.a, landGrain, 0.0), g);
        }
        g.color = landSnow > 0.0 ? snowOnGrass(g.color, 0.4 * landGrain, vec4(landGrain, landFine.a, 0.0, 0.0)) : g.color;
#endif
        return true;
    }
    return false;
#else
    if (roots.x <= 0.0) {
        return false;
    }
    Meadow m = meadowAt(p, soil, mud);
    m.dry = kind == ${Surface.Grass} ? m.dry : max(m.dry, 0.7);
    m.gaps = max(m.gaps, goneAt(landBare));
    float luck;
    g.color = paintLawn(p, m, luck);
    if (landGrain > 0.985 && landFine.a > 0.7 && soil + mud + landBare + landFrost < 0.1) {
        g.color = ink(PETAL, int(landFine.b * ${LAND_TONES.PETAL.length - 0.01}));
    }
    // The earth shows only where the grass is worn or thin.
    return (roots.x == 1.0 && m.gaps < 0.35) || luck > 1.0 - (1.0 - m.gaps) * roots.x;
#endif
}
/** What stands on the ground and covers p: blades, flowers, stones. */
bool paintStanding(vec2 p, int kind, float soil, float mud, out Ground g) {
    bool stands = findStanding(p, kind, soil, mud, g);
    landYoung = stands ? landYoung : 0.0;
    landSooted = stands ? max(landDead, smoothstep(${ASHES.grey.toFixed(2)}, ${ASHES.black.toFixed(2)}, landAsh)) : 1.0;
    return stands;
}
/**
 * The soft kinds of ground themselves, below everything that stands on them.
 * @param lies How much more fallen snow than needed covers this place, less than 0 without any
 */
Ground paintFloor(vec2 p, int kind, float soil, float mud, float wet, float lies) {
    bool isSnow = lies > 0.0 || (kind == ${Surface.Snow} && soil < 0.35 + 0.4 * landFine.a);
    float loose = (isSnow || kind == ${Surface.Sand}) && wet < 0.2 ? driftAt(p) : 0.0;
    Ground g;
    if (isSnow) {
        g = paintSnow(p, lies > 0.0 ? lies : 1.0, soil, mud);
    }
    else if (kind == ${Surface.Sand}) {
        g = paintSand(p, soil, mud, wet);
    }
    else {
        g = paintEarth(p, soil, mud, wet);
        if (kind == ${Surface.Grass} && landBare > 0.0) {
            growOver(p, g.color);
        }
    }
    g.color = loose > 0.0 ? mix(g.color, isSnow ? ink(SNOW, 7) : ink(SAND, 7), 0.7 * loose) : g.color;
    return g;
}
/**
 * For a view that has the pictures of the map below it: colour times strength, and strength. Only
 * soft ground hides the picture, roads and rock get a film with their wear and what grows over them.
 * Expects survey(), and a kind with its natural border.
 * @param lies See paintFloor
 */
vec4 coverLand(vec2 p, int kind, float soil, float mud, float wet, float lies, out float lift) {
    Ground g;
    if (paintStanding(p, kind, soil, mud, g) && g.lift >= lies * TIP_DEPTH) {
        lift = g.lift;
        return vec4(g.color, 1.0);
    }
    lift = 0.0;
    vec4 cover = isSoft(kind) || lies > 0.0 ? vec4(paintFloor(p, kind, soil, mud, wet, lies).color, 1.0)
        : kind == ${Surface.Hard} ? hardFilm(p, wet) : rockFilm(p, wet);
    if (landFrost > 0.0 && kind != ${Surface.Snow} && lies <= 0.0) {
        vec4 frost = frostFilm(p) * landFrost;
        cover = frost + cover * (1.0 - frost.a);
    }
    return cover;
}
/**
 * Paints the ground below one art pixel.
 * p      point of the ground, world units (x, z)
 * kind   a value of the enum Surface
 * soil   0 untouched, up to 0.35 pressed down by feet and wheels, above that more and more bare earth
 * mud    0 dry .. 1 soaked
 * wet    rain on the surface, 0..1
 * snow   fallen snow, 0..1
 */
Ground paintLand(vec2 p, int kind, float soil, float mud, float wet, float snow) {
    survey(p);
    int own = landPlain ? kind : bordered(p, kind);
    float lies = snow > 0.0 ? snow * 1.1 - snowNeed(p) : -1.0;
    Ground g;
    if (paintStanding(p, own, soil, mud, g) && g.lift >= lies * TIP_DEPTH) {
        return g;
    }
    if (isSoft(own) || lies > 0.0) {
        g = paintFloor(p, own, soil, mud, wet, lies);
    }
    else if (own == ${Surface.Hard}) {
        g = paintHard(p, wet);
    }
    else {
        g = paintRock(p, wet);
    }
    if (landFrost > 0.0 && own != ${Surface.Snow} && lies <= 0.0) {
        vec4 frost = frostFilm(p) * landFrost;
        g.color = frost.rgb + g.color * (1.0 - frost.a);
    }
    return g;
}`;
