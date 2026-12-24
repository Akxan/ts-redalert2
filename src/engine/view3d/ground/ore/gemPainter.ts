/** Direction in which the rock splits, the mean one of the cracks that `listGems` makes. */
const SPLIT = 0.58;
const ALONG = `vec2(${Math.cos(SPLIT).toFixed(4)}, ${Math.sin(SPLIT).toFixed(4)})`, ACROSS = `vec2(${(-Math.sin(SPLIT)).toFixed(4)}, ${Math.cos(SPLIT).toFixed(4)})`;
/** How far slabs are drawn out along the cracks, and their width in world units: about two metres. */
const STRETCH = 0.56, SLAB = 112;
/**
 * GLSL: the ground between crystals. They have burst the dark rock into slabs that lie askew, with gaps between them, and where a slab
 * has sunk in there is earth on it. Expects the painter of the land.
 */
export const GEM_PAINTER = `
vec2 splitWay(vec2 p) {
    return vec2(dot(p, ${ALONG}) * ${STRETCH}, dot(p, ${ACROSS}));
}
/**
 * @param rich How rich the ground is in gems, 0..1
 * @param fine Noise of half a metre, @param clods Relief of the ground in steps of tone, @param grain -0.5..0.5
 */
vec3 gemRock(vec2 p, float rich, vec4 fine, float clods, float grain, float wet) {
    float rough = clods * 0.5 + (landFine.g - 0.5) * 0.8 + grain * 0.9 - 1.1 * wet;
    vec3 earth = mix(blend(EARTH, 1.8 + rough), blend(GEM_ROCK, 1.8 + rough), 0.35);
#if DETAIL > 0
    vec2 q = splitWay(p) + (fine.rg - 0.5) * 52.0;
    vec2 slab = plateAt(q, ${SLAB}.0);
    float gap = slab.x * BRUSH, turned = fract(slab.y * 7.31);
    // Every slab catches the light in its own way.
    float tone = 2.5 + 2.1 * (slab.y - 0.5) + rough;
#if DETAIL > 1
    // The edge towards the sun is bright, the one behind lies in the shade.
    float sunny = gap - plateAt(q + splitWay(SUNWARD) * 9.0, ${SLAB}.0).x * BRUSH;
    tone += clamp(sunny * 0.13, -1.1, 1.4) * smoothstep(26.0, 9.0, gap);
#endif
    float sunk = smoothstep(0.1, -0.1, turned - 0.62 + 0.62 * rich - (fine.b - 0.5) * 0.7);
    vec3 rock = blend(GEM_ROCK, tone);
    rock = mix(rock, blend(GEM_ROCK, 0.0) * 0.8, smoothstep(8.0, 3.5, gap));
    return mix(rock, earth, sunk);
#else
    return mix(blend(GEM_ROCK, 2.5 + 1.5 * rough), earth, smoothstep(0.62, 0.4, fine.b * 0.5 + 0.6 * rich));
#endif
}`;
