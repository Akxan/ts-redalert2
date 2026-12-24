export type Direction = 'left' | 'right' | 'up' | 'down';
export interface Rect {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
}
/** How far things may overlap and still lie beside each other. */
const OVERLAP = 6;
/** Which of them lies next to `from` in a direction, -1 if there is none. What lies straight ahead comes before what lies nearer but aside. */
export function nearest(from: Rect, all: readonly Rect[], direction: Direction): number {
    const isSideways = direction === 'left' || direction === 'right', isAhead = direction === 'right' || direction === 'down';
    const x = (from.left + from.right) / 2, y = (from.top + from.bottom) / 2;
    let best = -1, least = Infinity;
    all.forEach((rect, i) => {
        const across = isSideways ? Math.max(0, rect.top - y, y - rect.bottom) : Math.max(0, rect.left - x, x - rect.right);
        const along = isSideways
            ? (isAhead ? rect.left - from.right : from.left - rect.right)
            : (isAhead ? rect.top - from.bottom : from.top - rect.bottom);
        const distance = along + across * (isSideways ? 4 : 3);
        if (along >= -OVERLAP && distance < least) {
            best = i;
            least = distance;
        }
    });
    return best;
}
