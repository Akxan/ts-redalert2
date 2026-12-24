/** Between 0 and 1. What is not a number becomes 0. */
export const clamp = (value: number): number => (value > 0 ? (value < 1 ? value : 1) : 0);
/** Goes from 0 to 1 between two values, without a corner at either end. */
export function soft(from: number, to: number, value: number): number {
    const share = clamp((value - from) / (to - from));
    return share * share * (3 - 2 * share);
}
/** Up and down once for each whole number, from -1 to 1: nearly the sine of a full turn, for a third of its price. */
export function turn(value: number): number {
    const way = value - Math.floor(value);
    return way < 0.5 ? 16 * way * (0.5 - way) : -16 * (way - 0.5) * (1 - way);
}
