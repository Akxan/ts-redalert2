let lastSelection = -Infinity;
/** Called when brackets snap on around an object. */
export function noteSelection(now: number): void {
    lastSelection = now;
}
/** Tells other click feedback whether the selection already answers the click. */
export function hasSelectedSince(time: number): boolean {
    return lastSelection >= time;
}
