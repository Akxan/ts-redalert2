import { Surface } from '@/engine/vfx/core/GroundModel';
import { SUN_DIRECTION } from '../../light/Sun';
import { GEM_PAINTER } from './gemPainter';
import { WORN } from './OreField';
import { LODE_LEAST, LODE_MORE, ORE_LODES } from './oreNoise';
/**
 * GLSL: the ground of a field of ore. Rusty earth with gold in it, lodes that run through, gravel and grit as small solid
 * stones, and raw earth where the ore has been taken. Expects the painter of the land, COVER_UNIFORMS and `uSunny`.
 */
export const ORE_PAINTER = `
${ORE_LODES}
/** From the ground to the sun. */
const vec3 SUN_RAY = vec3(${SUN_DIRECTION.toArray().map((value) => value.toFixed(5)).join(', ')});
/** What the field makes of a place, all 0..1. */
struct Ore {
    float gold;
    float gems;
    /** The richer one of both. */
    float rich;
    /** Trodden and dusty ground, up to one or two metres beyond the ore. */
    float worn;
    /** Earth out of which ore has been taken. */
    float bare;
    float lode;
    /** Noise of half a metre, for everybody who asks. */
    vec4 fine;
};
/** @param lot What lies there, see LotPicture. The place is frayed already */
Ore oreAt(vec2 p, vec4 lot) {
    Ore ore = Ore(0.0, 0.0, 0.0, min(1.0, lot.a * ${(1 / WORN).toFixed(3)}), max(0.0, (lot.a - ${WORN}) * ${(1 / (1 - WORN)).toFixed(3)}), 0.0, lot.a > 0.0 ? noiseAt(p + 57.0, 610.0) : vec4(0.5));
    if (lot.g + lot.b > 0.0) {
        ore.lode = lodeAt(p);
        ore.gold = min(1.0, lot.g * (${LODE_LEAST.toFixed(3)} + ${LODE_MORE.toFixed(3)} * ore.lode));
        ore.gems = min(1.0, lot.b * (${LODE_LEAST.toFixed(3)} + ${LODE_MORE.toFixed(3)} * ore.lode));
        ore.rich = max(ore.gold, ore.gems);
    }
    return ore;
}
/** How little grass is left: short and thin where the dust begins, tufts between the first stones, nothing where the ore lies close. */
float wornBy(vec2 p, Ore ore) {
    float ragged = noiseAt(p + 57.0, 2300.0).g * 0.5 + ore.fine.g * 0.3 + landFine.a * 0.2 - 0.5;
    float worn = 0.48 * smoothstep(0.0, 0.4, ore.worn) + 0.14 * smoothstep(0.1, 1.0, ore.worn) + 0.36 * ragged * smoothstep(0.0, 0.3, ore.worn)
        + 0.36 * smoothstep(0.1, 0.5, ore.rich);
    return max(worn, smoothstep(0.1, 0.6, ore.bare + 0.3 * ragged));
}
/** The highest point of a stone on the line of sight: height, or -1 where the line passes it, and the side that is seen. */
struct Chip {
    float lift;
    vec3 normal;
    vec4 chance;
    /** What the stone beside it takes from the light. */
    float shade;
};
/**
 * One stone at most per cell of an askew lattice, broken: a top and five sides, each at its own distance from the middle.
 * It stays in the middle of its cell, so that two looks are enough.
 * @param share Of the cells that have one, 0..1
 */
void chipIn(vec2 p, float size, int seed, float share, inout Chip chip) {
    const mat2 ASKEW = mat2(0.9180, 0.3965, -0.3965, 0.9180);
    ivec2 last = ivec2(-99999);
    for (int look = 0; look < 2; look++) {
        ivec2 cell = ivec2(floor(ASKEW * (p - uView * uReach * size * (look == 0 ? 0.3 : 0.0)) / size));
        if (cell == last) {
            break;
        }
        last = cell;
        vec4 r = dice(cell + seed);
        // The last ones that are left are the smallest.
        float room = share - r.w;
        if (room <= 0.0) {
            continue;
        }
        vec4 s = dice(cell + seed + 517);
        float radius = size * (0.17 + 0.17 * s.x * s.x) * smoothstep(0.0, 0.12, room);
        vec2 way = p - (vec2(cell) + 0.5 + (r.xy - 0.5) * 0.36) * size * ASKEW;
        if (dot(way, way) > 12.0 * radius * radius) {
            // Too far away even for its shadow.
            continue;
        }
        vec2 toSun = way + SUNWARD * CAST * radius * 0.45;
        chip.shade = max(chip.shade, smoothstep(1.25, 0.7, length(toSun) / radius));
        // Down the line of sight: it enters the stone where it has passed the last of the sides that are turned to the viewer.
        float angle = r.z * 6.2832;
        vec2 out2 = vec2(cos(angle), sin(angle));
        vec3 top = normalize(vec3((s.yz - 0.5) * 0.9, 1.0));
        top = top.xzy;
        float first = (radius * (0.62 + 0.3 * s.w) - dot(top.xz, way)) / (top.y - uReach * dot(top.xz, uView));
        float leaves = 0.0;
        vec3 side = top;
        for (int i = 0; i < 5; i++) {
            float far = radius * (0.74 + 0.4 * fract(s.y * 7.0 + s.z * 3.0 + float(i) * 0.618));
            vec3 n = vec3(out2 * 0.87, 0.49).xzy;
            float slope = n.y - uReach * dot(n.xz, uView), at = (far - dot(n.xz, way)) / (abs(slope) < 0.001 ? 0.001 : slope);
            if (slope > 0.0) {
                side = at < first ? n : side;
                first = min(first, at);
            }
            else {
                leaves = max(leaves, at);
            }
            out2 = mat2(0.30902, 0.95106, -0.95106, 0.30902) * out2;
        }
        if (first > leaves && first > chip.lift) {
            chip.lift = first;
            chip.normal = side;
            chip.chance = vec4(s.xyz, r.w);
        }
    }
}
${GEM_PAINTER}
/** Light on a side of a stone, 0..1. The light of the view only knows the ground as painted. */
float litSide(vec3 normal) {
    return clamp(dot(normal, SUN_RAY) * 0.72 + 0.28 + 0.1 * normal.y, 0.0, 1.0);
}
/**
 * @param wet Rain and mud, 0..1
 * @param base What is there without the ore, painted already
 */
void paintOre(vec2 p, Ore ore, float wet, int kind, inout Ground base) {
    vec4 lumps = noiseAt(p + 333.0, 1900.0), fine = ore.fine;
    float grain = landGrain - 0.5;
    bool isGems = ore.gems > ore.gold;
    // The dust reaches further than the stones, and in tongues.
    float cover = smoothstep(0.0, 0.3, ore.rich * (1.0 + 0.9 * (fine.g - 0.5)) + 0.16 * (lumps.r - 0.5) * smoothstep(0.0, 0.05, ore.rich));
    float dusty = 0.8 * smoothstep(0.1, 1.0, ore.worn + 0.7 * (fine.g - 0.5));
    if (kind == HARD_KIND || kind == ROCK_KIND) {
        // Nothing grows out of a road: earth only lies in patches on it, and is blown off where there is little.
        cover *= smoothstep(0.3, 0.62, 0.75 * ore.rich + 0.55 * fine.g + 0.25 * landFine.a);
        dusty *= 0.45 * landFine.g;
    }
    cover = max(cover, dusty);
    // Belts, wheels and boots press the stones into the earth and grind them small.
    float rolled = smoothstep(0.5, 0.95, length(landLie));
    // Relief of trodden earth: the light sides of clods.
    float clods = ((lumps.b - 0.5) * 1.7 + (fine.b - 0.5) * 1.5) * (1.0 - 0.6 * rolled);
#if DETAIL > 0
    // The heaps are low mounds, bright towards the sun.
    clods += 2.6 * ore.rich * (ore.lode - lodeAt(p + SUNWARD * 48.0));
#endif
    float tone = 3.1 + 1.5 * ore.rich * (ore.lode - 0.25) + clods * (0.7 + 0.5 * ore.rich) + (landFine.g - 0.5) * 1.1 + grain * 0.8 - 1.3 * wet - 0.85 * rolled;
    vec3 earth = isGems ? gemRock(p, ore.rich, fine, clods, grain, wet) : blend(ORE_EARTH, tone);
    // Rust is not spread evenly: in between lies ordinary earth, and yellow clay. Beyond the last stones there is hardly any.
    earth = isGems ? earth : mix(earth, blend(EARTH, tone + 0.3), max(0.75 * smoothstep(0.45, 0.85, lumps.g * 0.6 + landFine.r * 0.4), 0.8 - 0.8 * smoothstep(0.0, 0.24, ore.rich)));
    // Trodden earth between the blades is greyer than rust, or it would look like red spots in the green.
    earth *= isGems ? vec3(1.0) : mix(vec3(0.92, 1.0, 1.05), vec3(1.0), smoothstep(0.0, 0.24, ore.rich));
    // In the desert it is sand that the metal has coloured.
    earth = kind == ${Surface.Sand} ? mix(earth, blend(SAND, tone + 0.2) * vec3(1.0, 0.9, 0.76), 0.72 - 0.6 * ore.rich) : earth;
#if DETAIL > 1
    // Thin seams of metal with dark lips, broken off again and again.
    float seam = abs(noiseAt(p + lumps.rg * 60.0, 2300.0).r - 0.5);
    float metal = smoothstep(0.3, 0.62, ore.rich) * smoothstep(0.35, 0.6, fine.r * 0.4 + ore.lode * 0.75);
    if (metal > 0.0 && !isGems) {
        earth = mix(earth, earth * 0.62, metal * smoothstep(0.075, 0.045, seam));
        earth = mix(earth, blend(GOLD, 3.4 + clods * 1.2 + grain * 2.0 - wet), metal * smoothstep(0.034, 0.018, seam));
    }
#endif
    base.color = mix(base.color, earth, cover);
    // Where it has been dug out: raw, dark and rough.
    float raw = smoothstep(0.12, 0.6, ore.bare + (fine.g - 0.5) * 0.5) * (1.0 - 0.75 * cover);
    base.color = mix(base.color, blend(isGems ? GEM_ROCK : ORE_EARTH, 1.7 + clods * 1.25 + grain * 0.8 - wet), raw * 0.85);
    // Gold dust.
#if DETAIL > 0
    float dust = noiseAt(p, 330.0).a * 0.6 + noiseAt(p + 91.0, 470.0).a * 0.4;
#else
    float dust = 0.2 + 0.6 * noiseAt(p, 330.0).a;
#endif
    base.color = isGems ? base.color : mix(base.color, blend(GOLD, 4.0 + 3.0 * grain), 0.8 * smoothstep(0.88 - 0.4 * ore.rich * (0.3 + ore.lode) - 0.1 * rolled, 1.02, dust) * cover);
    // Crystals bring their own rubble along. What nobody wanted is left behind: crumbs, here more and there fewer.
    float loose = max(ore.rich * (isGems ? 0.34 : 0.95) + 0.1 * cover, (0.14 + 1.2 * lumps.g * fine.a) * raw) * (1.0 - 0.6 * rolled);
#if DETAIL == 0
    // Two looks at grains instead of solid stones.
    float grit = noiseAt(p, 1700.0).a - 1.0 + 0.4 * loose, sunny = noiseAt(p + SUNWARD * 6.0, 1700.0).a - 1.0 + 0.4 * loose;
    if (grit > 0.0) {
        float side = 9.0 * (grit - max(0.0, sunny)) - wet;
        base.color = !isGems && fine.r < 0.2 + 0.6 * ore.lode ? blend(GOLD, 3.6 + side) : blend(isGems ? GEM_ROCK : ORE_EARTH, 3.8 + side);
    }
    else {
        base.color *= 1.0 - 0.4 * smoothstep(0.0, 0.08, sunny);
    }
#else
    Chip chip = Chip(-1.0, vec3(0.0, 1.0, 0.0), vec4(0.0), 0.0);
    chipIn(p, 27.0, 4177, loose, chip);
#if DETAIL > 1
    if (chip.lift < 0.0) {
        chipIn(p + 11.0, 13.0, 6007, loose * 1.1, chip);
    }
#endif
    if (chip.lift >= 0.0) {
        // Of the same earth as the ground, rock, and some that are metal.
        float light = litSide(chip.normal), sort = fract(chip.chance.x * 13.0 + chip.chance.w * 7.0);
        float share = isGems ? 0.0 : (0.1 + 0.5 * ore.lode) * smoothstep(0.02, 0.4, ore.rich);
        base.color = sort < share ? blend(GOLD, 0.6 + 4.7 * light - 0.8 * wet)
            : isGems || sort < 0.7 ? blend(isGems ? GEM_ROCK : ORE_EARTH, 1.0 + 3.0 * light + 2.0 * fract(sort * 9.0) - 1.2 * wet) : blend(ROCK, 0.4 + 3.6 * light + fract(sort * 9.0) - 1.0 * wet) * vec3(1.05, 0.92, 0.78);
        base.normal = normalize(chip.normal + vec3(0.0, 0.6, 0.0));
        base.gloss = max(sort < share ? 0.42 : 0.0, wet * 0.5);
        base.lift = chip.lift;
    }
    else {
        base.color *= 1.0 - 0.55 * chip.shade;
    }
#endif
}`;
