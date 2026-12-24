/** Between 0 and 1. What is not a number becomes 0. */
export const clamp = (value: number): number => (value > 0 ? (value < 1 ? value : 1) : 0);
/** Goes from 0 to 1 between two values, without a corner at either end. */
export function soft(from: number, to: number, value: number): number {
    const share = clamp((value - from) / (to - from));
    return share * share * (3 - 2 * share);
}
