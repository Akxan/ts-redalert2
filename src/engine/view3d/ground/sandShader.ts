import { Surface } from '@/engine/vfx/core/GroundModel';
/**
 * GLSL: sand that a storm has left on the land. A film in streaks along the wind at first. It gathers in hollows and behind whatever
 * stands there, and where it lies thick the wind has drawn ripples into it. Expects the painter of the land, the pages of the terrain,
 * `builtAt` and the uniforms of the covers.
 */
export const SAND_COVER = `
/** Ice and dust on everything that has always stood there. */
uniform vec2 uFrost;
/**
 * @param lift How far what is seen there reaches above the ground
 * @param low World units below the land around it
 */
vec3 sanded(vec2 p, int kind, float lift, float low, vec3 color, inout vec3 normal, inout float gloss) {
    vec2 at = vec2(dot(p, uDriftWay), dot(p, vec2(-uDriftWay.y, uDriftWay.x)));
    float streak = noiseAt(at / vec2(5.2, 1.0), 900.0).r, cloud = noiseAt(p, 2300.0).g;
    float thick = uFrost.y * 1.5 - 0.72 * streak - 0.48 * cloud - 0.1 * (landFine.r - 0.5) + 0.25 * smoothstep(3.0, 30.0, low);
#if DETAIL > 0
    thick += 0.4 * uFrost.y * smoothstep(0.08, 0.55, builtAt(p - uDriftWay * 240.0)) * (1.0 - smoothstep(0.3, 0.7, builtAt(p)));
#endif
    if (thick <= 0.0) {
        return color;
    }
    // Blades look out of it, and on a beach nobody sees it.
    float share = smoothstep(0.0, 0.42, thick) * mix(0.86, 0.34, smoothstep(1.0, 13.0, lift)) * (kind == ${Surface.Sand} ? 0.4 : kind == ${Surface.Snow} ? 0.6 : 1.0);
    float tone = 4.5 + (landGrain - 0.5) * 0.7 + (cloud - 0.5) * 1.6 + 0.5 * smoothstep(0.2, 0.9, thick);
#if DETAIL > 1
    float near = smoothstep(3.4, 1.8, uPixel3.x) * smoothstep(0.35, 0.8, thick) * (1.0 - smoothstep(1.0, 6.0, lift));
    if (near > 0.0) {
        float wave = at.x * 0.36 + (noiseAt(p, 610.0).r + 0.4 * noiseAt(p, 170.0).g) * 15.0;
        tone += near * 0.45 * sin(wave);
        normal = normalize(normal - vec3(uDriftWay.x, 0.0, uDriftWay.y) * near * 0.22 * cos(wave));
    }
#endif
    gloss *= 1.0 - share;
    return mix(color, pick(${Surface.Sand}, tone), share);
}
`;
