/** How a stiff hull lies on uneven ground. */
export interface Rest {
    /** Height of its centre of gravity. */
    height: number;
    /** How much its nose rises per world unit. */
    slope: number;
}
/** Share of the lean that springs and tracks take from the ground as a whole instead of its highest places. */
const SOFTNESS = 0.25;
/**
 * A hull rests on two places, one in front of its centre of gravity and one behind it. So its nose hangs over the edge
 * of a crater until the centre has passed it, and stands up in the air when it comes out.
 * @param heights Ground from the tail to the nose, an odd number of evenly spaced places
 * @param reach World units from the centre to the nose
 * @param target Gets the result. Its old lean counts when the hull balances on a ridge
 */
export function layOn(heights: ArrayLike<number>, reach: number, target: Rest): void {
    const centre = (heights.length - 1) / 2;
    const step = reach / centre;
    let height = heights[centre];
    let slope = NaN;
    let turn = 0;
    let turnable = 0;
    let highest = Infinity;
    let lowest = -Infinity;
    for (let back = 1; back <= centre; back++) {
        const tail = heights[centre - back];
        const nose = heights[centre + back];
        turn += (nose - tail) * back;
        turnable += 2 * back * back;
        highest = Math.min(highest, (heights[centre] - tail) / back);
        lowest = Math.max(lowest, (nose - heights[centre]) / back);
        for (let front = 1; front <= centre; front++) {
            const other = heights[centre + front];
            const between = (tail * front + other * back) / (front + back);
            if (between > height) {
                height = between;
                slope = (other - tail) / (front + back);
            }
        }
    }
    if (Number.isNaN(slope)) {
        slope = Math.min(highest, Math.max(lowest, target.slope * step));
    }
    target.height = height;
    target.slope = (slope + (turn / turnable - slope) * SOFTNESS) / step;
}
