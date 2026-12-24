/** GLSL: snow and frost. */
export const LAND_SNOW = `
/** Snow that is missing until it covers the ground here, 0..1. */
float snowNeed(vec2 p) {
    return noiseAt(p, 4096.0).g * 0.8 + 0.04 + landGrain * 0.02;
}
/** Snow that melts: grey and glassy at its wet edge, brown where the ground below it is soaked. */
vec3 slushColor(vec2 p, float lies, float mud) {
    vec4 lumps = noiseAt(p + 500.0, 1700.0);
    float tone = 1.4 + landShade * 0.6 + 34.0 * min(lies, 0.1) + (lumps.b - 0.5) * 2.4 + (landGrain - 0.5) * 0.4;
    vec3 color = ink(SLUSH, tone + (lumps.r < 0.24 ? -1.2 : lumps.r < 0.27 ? 1.6 : 0.0));
    return mix(color, ink(MUD, tone), 0.7 * mud * smoothstep(0.35, 0.65, lumps.g + 0.5 - 6.0 * lies));
}
/** @param lies How much more than needed is there: thin at 0 */
Ground paintSnow(vec2 p, float lies, float churn, float mud) {
    if (landFrost == 0.0 && lies < 0.06 + 0.14 * mud) {
        return Ground(slushColor(p, lies, mud), vec3(0.0, 1.0, 0.0), 0.5, 0.0);
    }
    vec4 soft = noiseAt(p, 6100.0);
    // Drifts: the wind packs a long bright rise, behind its crest lies a short blue slope.
    float s = fract(dot(p, vec2(0.0036, 0.0017)) + landBroad.r * 2.4 + landFine.r * 0.3);
    float strong = smoothstep(0.4, 0.7, soft.g * 0.6 + landFine.g * 0.4) * (1.0 - smoothstep(0.1, 0.5, churn));
    float drift = s < 0.74 ? s * 1.5 - 0.4 : -2.3 + (s - 0.74) * 7.0;
    float tone = 4.9 + landShade + drift * strong + (soft.b - 0.5) * 1.8 + churn * (noiseAt(p, 700.0).b - 0.5) * 4.0;
    // Rounded edge towards bare ground: a light rim and a blue shadow.
    tone += lies < 0.04 ? -1.9 : lies < 0.09 ? 0.8 : 0.0;
#if DETAIL > 0
    // Crystals turn towards the light and away from it.
    vec4 glint = dice(ivec2(floor(mapPixels(p))) + 71);
    if (glint.x > 0.987 && sin(uTime * 2.1 + glint.y * 40.0) > 0.35) {
        tone = max(tone + 2.0, 7.0);
    }
#endif
    return Ground(ink(SNOW, tone + (landGrain - 0.5) * 0.2), vec3(0.0, 1.0, 0.0), 0.1, 0.0);
}
#ifdef GRADUAL
/**
 * Snow on a blade or on what lies between the blades: the tips are white first.
 * @param part 0 at the root to 1 at the tip
 */
vec3 snowOnGrass(vec3 color, float part, vec4 chance) {
    // First on single blades, then on whole tufts.
    float white = smoothstep(0.0, 0.3, part - 1.05 + landSnow * 1.3 + (chance.y - 0.5) * 0.7 + (landFine.g - 0.5) * 0.4) * smoothstep(0.0, 0.1, landSnow);
    return mix(color, blend(SNOW, 3.6 + 2.6 * part + (chance.x - 0.5) * 1.4), white * (0.72 + 0.2 * landSnow));
}
/** Every blade stands in a sheath of ice that is thick at its tip. Now and then one of them flashes. */
void iceOnBlade(float part, vec4 chance, inout Ground g) {
    g.color = mix(g.color, vec3(0.8, 0.93, 0.95), min(0.82, landIced * (0.1 + 0.75 * part) * (0.45 + 0.8 * chance.y)));
    g.gloss = 0.8 * landIced;
    g.normal = vec3((chance.x - 0.5) * 1.2, 1.0, (chance.z - 0.5) * 1.2);
}
/** A drop hangs on a blade and lights up while the wind turns it towards the sun. Few are bright. */
void dropOnBlade(float part, vec4 chance, inout Ground g) {
    vec4 own = fract(chance * vec4(17.3, 29.1, 41.7, 53.9) + chance.wxyz * 7.7);
    float far = abs(part - 0.4 - 0.55 * own.y) / (0.008 + 0.014 * own.z);
    if (own.x < 0.09 && far < 1.0) {
        float turned = max(0.0, sin(uTime * (0.6 + 1.1 * own.z) + own.w * 40.0));
        g.color = mix(g.color, vec3(1.0, 0.99, 0.9), landDrops * (1.0 - far) * (0.25 + 0.9 * turned * turned * turned * own.w * own.w));
    }
}
#endif
/** Frozen ground is pale, and some snow has stayed in its corners: colour times strength, and strength. */
vec4 frostFilm(vec2 p) {
    vec4 patches = noiseAt(p + 1700.0, 1500.0);
    float lies = patches.g * 0.75 + landFine.g * 0.25 + (landGrain - 0.5) * 0.12 - 0.66;
    return lies > 0.0 ? vec4(ink(SNOW, (lies < 0.03 ? 2.6 : 4.3) + (patches.b - 0.5) * 2.0), 1.0) : vec4(0.68, 0.74, 0.84, 1.0) * 0.24;
}`;
