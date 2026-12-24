/** Where something begins and where it is complete. */
export type Range = readonly [from: number, to: number];
/** How far a value has come within a range, 0 to 1. */
export function getShare([from, to]: Range, value: number): number {
    return Math.min(1, Math.max(0, (value - from) / (to - from)));
}
export function mix([from, to]: Range, share: number): number {
    return from + (to - from) * share;
}
