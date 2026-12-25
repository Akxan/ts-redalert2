/**
 * GLSL: how hard a place is frozen, 0..1. Frost comes and goes place by place: a map that thaws in one moment looks as if a picture
 * was exchanged. Expects uNoise and uFrozen, the share of the land that is still frozen.
 */
export const FROST = `
float frozenAt(vec2 p) {
    if (uFrozen <= 0.0 || uFrozen >= 1.0) {
        return uFrozen;
    }
    // Large areas first, their edges are ragged.
    float order = textureLod(uNoise, p / 5200.0, 0.0).g * 0.62 + textureLod(uNoise, p / 900.0 + 0.3, 0.0).r * 0.3 + textureLod(uNoise, p / 190.0, 0.0).b * 0.14;
    return smoothstep(-0.2, 0.2, uFrozen * 1.4 - 0.2 - clamp((order - 0.3) * 2.1, 0.0, 1.0));
}`;
/** Seconds of the match until the last ice is gone, and until everything has become hard again. */
const THAW_SECONDS = 75, FREEZE_SECONDS = 45;
/** The rules know frozen land and soft land only. What one sees follows them slowly. @param dt Seconds, a leap back changes nothing */
export function moveFrost(frost: number, isFrozen: boolean, dt: number): number {
    const step = Math.max(0, dt);
    return isFrozen ? Math.min(1, frost + step / FREEZE_SECONDS) : Math.max(0, frost - step / THAW_SECONDS);
}
