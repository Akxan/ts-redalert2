/** GLSL: loose sand and snow that the wind takes along. */
export const LAND_DRIFT = `
#ifdef GRADUAL
/** What a rotor whirls up right here, 0..1. Set by the caller. */
float landVeil = 0.0;
/** Loose sand and snow creeps over the ground in veils: long soft streamers that run with the wind, thin out and gather again. 0..1 */
float driftAt(vec2 p) {
#if DETAIL > 1
    float force = smoothstep(0.3, 0.8, uWind.z);
    float gathered = force > 0.0 ? smoothstep(0.35, 0.8, airAt(p, 21.0, 1.0).g * 0.75 + 0.25 * uWind.w) : 0.0;
    if (gathered <= 0.0) {
        return 0.85 * landVeil;
    }
    // Drawn out along the wind, whichever way that turns.
    float veil = 0.0;
    for (int i = -3; i <= 3; i++) {
        veil += airAt(p + uWind.xy * (44.0 * float(i)), 431.0, 1.0).b;
    }
    return max(0.85 * landVeil, force * gathered * smoothstep(0.5, 0.8, veil / 7.0 + 0.12 * (landGrain - 0.5)) * 0.6);
#else
    return 0.0;
#endif
}
#else
/** Thin lines of grains, few and far between: every cell has one that crosses it again and again. 1 on a grain. */
float driftAt(vec2 p) {
#if DETAIL > 1
    float force = smoothstep(0.3, 0.8, uWind.z);
    if (force <= 0.0) {
        return 0.0;
    }
    vec2 cell = floor(p / 760.0);
    float turn = uTime * (0.625 + 0.125 * floor(dice(ivec2(cell) + 1213).x * 3.0)) + dice(ivec2(cell) + 29).y * 9.0;
    vec4 r = dice(ivec2(cell) + ivec2(int(turn) * 7, 401));
    if (r.w > 0.85 * force) {
        return 0.0;
    }
    float phase = fract(turn);
    vec2 way = p - (cell + 0.5 + (r.xy - 0.5) * 0.36) * 760.0 - uWind.xy * (phase - 0.5) * 420.0;
    float along = dot(way, uWind.xy);
    float across = dot(way, vec2(-uWind.y, uWind.x)) - 9.0 * sin(along * 0.021 + r.z * 6.0 + phase * 4.0);
    float dense = (1.0 - abs(along) / (90.0 + 90.0 * r.z)) * min(1.0, 6.0 * phase * (1.0 - phase)) * (0.5 + 0.5 * force);
    // Denser in front, a few grains fly beside it.
    dense *= along > 0.0 ? 1.0 : 0.75;
    return step(landGrain, abs(across) < 7.0 ? dense : abs(across - 24.0) < 13.0 ? dense * 0.22 : 0.0);
#else
    return 0.0;
#endif
}
#endif`;
