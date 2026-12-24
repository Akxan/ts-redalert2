/** Current that runs through water: what one sees and what one hears of it go by the same clock. */
/** Seconds that it needs from one step of its path to the next one. */
export const STEP_SECONDS = 0.04;
/** Seconds that its arcs flicker at a place they have reached, of a weak and of a strong shot. */
const SHORTEST = 0.4;
const LONGEST = 0.7;
/** Damage of a shot that lasts for the longest time, a little more than that of a Tesla coil. */
const STRONG = 250;
/** @param power Damage of the shot, as in `ConductionEvent` */
export function getFlicker(power: number): number {
    return SHORTEST + (LONGEST - SHORTEST) * Math.min(1, Math.max(0, power / STRONG));
}
