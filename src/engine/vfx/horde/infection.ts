/** By unit of the match, alive or dead. */
const marks = new WeakMap<object, number>();
/** How far the bite of the dead has got in somebody, 0 to 1: his skin turns pale and his veins black. At 1 he gets up as one of them. */
export function infectionOf(unit: object): number {
    return marks.get(unit) ?? 0;
}
/** @param share 0 to 1 */
export function infect(unit: object, share: number): void {
    share > 0 ? marks.set(unit, share) : marks.delete(unit);
}
