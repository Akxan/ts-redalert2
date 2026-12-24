/** What the heat of one of the strongest explosions has done to a thing that outlasts it in the match. */
export interface Burn {
    /** Soot all over, 0 to 1. */
    readonly soot: number;
    /** Soot on the side towards it, and the way there along the ground: `Math.atan2(z, x)`. */
    readonly side: number;
    readonly from: number;
}
/** The match knows nothing of that, the 3D view looks here again whenever the number has changed. */
export const scorched = { version: 0, burns: new WeakMap<object, Burn>() };
