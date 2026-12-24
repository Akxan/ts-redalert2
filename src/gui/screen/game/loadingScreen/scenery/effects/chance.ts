/** Always the same number from 0 to 1 for the same whole numbers. Effects are functions of time and keep no state. */
export function chance(a: number, b = 0, c = 0): number {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const between = (low: number, high: number, share: number): number => low + (high - low) * share;
export const limit = (value: number, low = 0, high = 1): number => (value < low ? low : value > high ? high : value);
