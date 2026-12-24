import { WIND_WRAP } from "./LandWind";
import { WAVELETS } from "./wavelets";
/** GLSL: earth, mud and its crust, sand. */
export const LAND_EARTH = `
/** Crumbs of earth and small stones, each with its light side and its shadow. */
void paintCrumbs(vec2 p, float size, float share, float stones, float wet, inout vec3 color) {
    Thing t = thingAt(p, size, 0.4, 0.55);
    if (t.chance.w > share) {
        return;
    }
    vec2 radius = vec2(0.026 + 0.034 * t.chance.x, 0.02 + 0.022 * t.chance.y) * size;
    vec2 middle = vec2(0.0, radius.y * 0.6);
    float light = lump(t.place, middle, radius);
    if (light >= 0.0) {
        light = light * 4.6 + t.chance.y * 1.4 - 1.4 * wet;
        color = t.chance.z < stones ? ink(STONE, light + 0.6) : ink(EARTH, light + 1.0);
    }
    else if (lump(t.place, middle + vec2(1.1, -0.9), radius) >= 0.0) {
        color *= 0.7;
    }
}
/** Dried mud breaks into plates. Distance to the nearest gap in art pixels, and a number for the plate. */
vec2 plateAt(vec2 p, float size) {
    vec2 q = p / size;
    ivec2 base = ivec2(floor(q));
    float first = 9.0;
    float second = 9.0;
    float number = 0.0;
    for (int i = 0; i < 9; i++) {
        ivec2 cell = base + ivec2(i % 3, i / 3) - 1;
        vec4 r = dice(cell + 313);
        float way = distance(q, vec2(cell) + 0.15 + 0.7 * r.xy);
        second = way < first ? first : min(second, way);
        number = way < first ? r.z : number;
        first = min(first, way);
    }
    return vec2((second - first) * size / BRUSH, number);
}
#ifdef GRADUAL
${WAVELETS}
/**
 * Light on standing water as steps of tone: soft fields of sky that the small waves tear, and where one of them is steep
 * enough towards the sun it flashes. All of it lies on the water, wherever the camera looks from.
 * @param size Of the waves, 1 on the sea
 * @param open How much wind reaches it, 0..1
 */
float waterShine(vec2 p, float size, float open) {
    vec4 sky = noiseAt(p + uTime * vec2(5.0, 3.0), 2100.0);
    float facing = -dot(waveletsAt(p / size, uTime / sqrt(size), sky.r * 1.5 + sky.g * 0.7), SUN_WAY) + (noiseAt(p, 610.0).g - 0.5) * 0.9;
    float force = open * (0.45 + 0.4 * uWind.z + 0.35 * uWind.w) * (0.35 + 1.1 * sky.b);
    float flash = facing - mix(3.3, 1.7, min(1.0, force * 1.3));
    return (sky.g - 0.5) * 2.0 + facing * (0.12 + 0.5 * force) + 1.3 * smoothstep(-0.7, 0.3, flash) * force + 3.0 * smoothstep(0.0, 0.8, flash);
}
#endif
/**
 * Standing water: mirrors the sky in level dashes, a pixel high and a few long.
 * @param depth 0 at its edge to 1
 * @param light Steps of tone for banks and rings
 */
vec3 poolColor(vec2 p, float depth, float muddy, float light) {
#ifdef GRADUAL
    float mirror = smoothstep(0.0, 0.5, depth);
    float sky = 2.3 + light + (landFine.b - 0.5) * 1.1 + waterShine(p, 0.36, 0.35 + 0.65 * mirror) * (0.4 + 0.6 * mirror);
    return mix(blend(POOL, sky + 0.6 * mirror), blend(MUD, sky), muddy * (0.6 - 0.25 * mirror));
#endif
    vec2 q = mapPixels(p);
    float row = floor(q.y);
    float drift = uWindWay.x * (fract(row * 0.5) > 0.25 ? 1.0 : -1.0) / ${WIND_WRAP}.0;
    float dash = textureLod(uNoise, vec2(q.x / 1.7 + row * 61.0, row * 37.0 + 0.5) / 256.0 + vec2(drift, 0.0), 0.0).g;
    float shine = smoothstep(0.0, 0.5, depth);
    float tone = 1.6 + light + (landFine.b - 0.5) * 1.4 + (dash > 0.6 ? 0.6 : 0.0) + (dash > 0.985 - 0.09 * shine ? 3.6 : 0.0);
    return mix(ink(POOL, tone + 0.6 * shine), ink(MUD, tone), muddy * (0.6 - 0.25 * shine));
}
/** Wet and soft: broad lumps with a glossy skin, and water between them. Tracks knead it smooth and dark and press out an edge. */
vec3 mudColor(vec2 p, float mud, float churn) {
    vec4 lumps = noiseAt(p + 333.0, 2300.0);
    float fine = noiseAt(p, 700.0).b - 0.5;
    float kneaded = smoothstep(0.03, 0.18, churn);
    float pressed = smoothstep(0.18, 0.4, churn) + 0.4 * smoothstep(0.5, 0.85, churn);
    float pool = 0.12 + 0.2 * mud - lumps.r * 0.55 - landFine.r * 0.45;
    if (pool > 0.0) {
        return poolColor(p, pool * 4.0, 0.7, (pool < 0.015 ? -1.2 : 0.0) + rings(p, landRain) * 2.4);
    }
    // Lumps catch the light on their upper edge.
    float light = 3.3 + landShade * (1.0 + kneaded) + (lumps.b - 0.5) * (3.2 - 2.4 * kneaded) + fine * (0.5 + 0.8 * kneaded) - 0.4 * mud + (landGrain - 0.5) * 0.4
        + 1.2 * kneaded - 2.4 * pressed;
    return ink(MUD, light + (pool > -0.02 ? 1.3 : 0.0) + (lumps.b + fine * 0.5 > 0.97 ? 1.1 * mud : 0.0));
}
Ground paintEarth(vec2 p, float churn, float mud, float wet) {
    vec4 lumps = noiseAt(p + 333.0, 1900.0);
    float tone = 3.6 + landShade + (landBroad.g - 0.5) * 1.3 + (landFine.g - 0.5) * 1.1
        + (lumps.b - 0.5) * 1.5 + (noiseAt(p, 700.0).b - 0.5) * (0.6 + 2.6 * churn) + (landGrain - 0.5) * 0.6;
    Ground g = Ground(ink(EARTH, tone - 1.2 * wet), vec3(0.0, 1.0, 0.0), 0.0, 0.0);
    float dries = landFine.r * 0.6 + landBroad.b * 0.4;
    if (mud < 0.3) {
        bool crusty = landCrust > 0.2 + 0.4 * lumps.g;
        if (crusty || (DETAIL > 0 && wet < 0.2 && churn < 0.4 && dries > 0.66)) {
            // Plates with raised edges. Dry earth only shows the beginning of them.
            vec2 plate = plateAt(p, crusty ? 88.0 : 124.0);
            if (crusty) {
                g.color = plate.x < 0.9 ? ink(CRUST, 0)
                    : ink(CRUST, 3.3 + landShade + (plate.y - 0.5) * 1.4 + (lumps.b - 0.5) + (plate.x < 2.0 ? 1.1 : 0.0) + (landGrain - 0.5) * 0.6 - 2.0 * wet);
            }
            else if (plate.x < 0.7 && lumps.g > 0.3) {
                g.color = ink(EARTH, max(1.2, tone - 1.8));
            }
        }
        if (!crusty) {
            paintCrumbs(p, 74.0, 0.2 + 0.35 * churn, 0.25, wet, g.color);
        }
    }
    if (mud > 0.0) {
        // Hollows turn into mud first, its edge is wet and shines.
        float edge = mud * 1.25 - 0.14 - (landFine.r * 0.45 + lumps.g * 0.45 + landGrain * 0.02);
#ifdef GRADUAL
        float soft = smoothstep(-0.06, 0.07, edge);
        g.color = mix(g.color, ink(MUD, tone - 0.5), min(1.0, 1.6 * mud));
        g.color = soft > 0.0 ? mix(g.color, mudColor(p, mud, churn), soft) : g.color;
        g.gloss = soft * mud;
#else
        g.color = edge > 0.0 ? (edge < 0.03 ? ink(MUD, 4.4 + landShade) : mudColor(p, mud, churn))
            : mix(g.color, ink(MUD, tone - 0.5), min(1.0, 1.6 * mud));
        g.gloss = edge > 0.0 ? mud : 0.0;
#endif
    }
    return g;
}
Ground paintSand(vec2 p, float churn, float mud, float wet) {
    vec4 dunes = noiseAt(p + 77.0, 4300.0);
    // Ripples: a long gentle rise and a short dark lee. They wander with the wind, far slower than it.
    float s = fract(dot(p, vec2(0.0094, 0.0038)) + landBroad.r * 2.2 + landFine.r * 0.45 - dot(uWindWay, vec2(10.0, 4.0) / ${WIND_WRAP}.0));
    float strong = smoothstep(0.42, 0.66, landFine.g * 0.5 + dunes.g * 0.5) * (1.0 - smoothstep(0.06, 0.3, churn));
#ifdef GRADUAL
    float ripple = (0.75 * smoothstep(0.0, 0.62, s) - 0.35 - 1.1 * smoothstep(0.6, 0.74, s) * smoothstep(1.0, 0.8, s)) * strong;
    // Hand-wide ones lie on them, each a little crooked.
    float hand = sin(dot(p, vec2(0.205, 0.083)) + landFine.r * 21.0 + dunes.r * 34.0 + noiseAt(p, 900.0).r * 7.0);
    ripple += (0.34 * hand + 0.16 * hand * hand - 0.1) * smoothstep(0.32, 0.62, landFine.b * 0.5 + dunes.b * 0.5) * (1.0 - smoothstep(0.06, 0.3, churn)) - 0.45;
#else
    float ripple = (s < 0.62 ? s * 1.5 - 0.35 : s < 0.8 ? -0.95 : -0.5) * strong;
#endif
    float tone = 4.1 + landShade + ripple + (dunes.b - 0.5) * 1.7 + (landBroad.g - 0.5) * 0.6 + (landGrain - 0.5) * 0.55
        + churn * (noiseAt(p, 700.0).b - 0.5) * 3.4;
    // Dark and firm next to the water and in the rain.
    float shore = 1.0 - smoothstep(0.03, 0.09, landFacts.g + (landFine.g - 0.5) * 0.05);
    float damp = max(max(wet * 0.8, mud), shore);
    float soaked = damp - 0.2 - 0.5 * landFine.a;
#ifdef GRADUAL
    soaked = smoothstep(-0.3, 0.3, soaked);
#else
    soaked = step(0.0001, soaked);
#endif
    Ground g = Ground(mix(ink(SAND, tone), ink(WET_SAND, tone - 0.6 * damp), soaked), vec3(0.0, 1.0, 0.0), 0.25 * damp, 0.0);
#if DETAIL > 0
    Thing t = thingAt(p + 57.0, 96.0, 0.4, 0.6);
    if (t.chance.w < 0.03) {
        paintCrumbs(p + 57.0, 96.0, 0.03, 1.0, damp * 0.5, g.color);
    }
    else if (t.chance.w > 0.985 - 0.045 * step(landFacts.g, 0.2)) {
        paintShell(floor(t.place + 0.5), t.chance, g.color);
    }
#endif
    return g;
}`;
