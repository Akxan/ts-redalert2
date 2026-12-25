import type { Numbers } from "../../gore/doll/turns";
/** Copies one turn from a list to another, without making a view of either. */
export function copyTurn(from: Numbers, i: number, to: Numbers, j: number): void {
    to[j] = from[i];
    to[j + 1] = from[i + 1];
    to[j + 2] = from[i + 2];
    to[j + 3] = from[i + 3];
}
