import type { Figure } from './Figure';
const TINY = 1e-6;
/**
 * Tells the shader whether a figure stands on the ground. A turn and its opposite look the same, so the sign of the last number
 * is free for that: below 0 it swims, hovers or flies.
 */
export function signTurn({ turn, isAfloat }: Figure): void {
    const { x, y, z, w } = turn;
    if (w === 0 || w < 0 !== isAfloat) {
        turn.set(-x, -y, -z, -w || (isAfloat ? -TINY : TINY));
    }
}
