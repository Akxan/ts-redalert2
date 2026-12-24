/** One cut across a ship, as a rope would lie on it that is drawn tight over it. Lengths are world units in the space of the ship. */
export interface HullCut {
    /** From the middle of the ship to its bow. */
    readonly x: number;
    /** Half its width at the water, and the height of what stands there. */
    readonly half: number;
    readonly top: number;
    /** Pairs of numbers, across and up, from the waterline on the left over the top to the one on the right. */
    readonly rope: readonly number[];
}
/** Length of the ship that belongs to one cut, and of its ends, which get none. */
const LONG = 46;
const ENDS = 34;
/** Masts and aerials have little surface: this share of all places on it does not hold a rope. */
const THIN = 0.05;
/** Higher than this above the water is no hull any more. */
const LOW = 34;
const DEEP = -26;
/** @param places On the hull, three numbers each: forward, up, to the right, with the waterline at the height 0 */
export function cutHull(places: readonly number[], rear: number, front: number): HullCut[] {
    const count = Math.max(1, Math.floor((front - rear - 2 * ENDS) / LONG)), long = (front - rear - 2 * ENDS) / count, cuts: HullCut[] = [];
    for (let i = 0; i < count; i++) {
        const from = rear + ENDS + i * long, found: [number, number][] = [];
        for (let at = 0; at < places.length; at += 3) {
            if (places[at] >= from && places[at] < from + long && places[at + 1] > DEEP) {
                found.push([places[at + 2], places[at + 1]]);
            }
        }
        if (found.length < 8) {
            continue;
        }
        const heights = found.map(([, y]) => y).sort((a, b) => b - a), top = heights[Math.floor(heights.length * THIN)];
        const half = found.reduce((most, [z, y]) => (y < LOW ? Math.max(most, Math.abs(z)) : most), 10);
        cuts.push({ x: from + long / 2, half, top, rope: stretch([[-half, DEEP], ...found.filter(([, y]) => y <= top), [half, DEEP]]) });
    }
    return cuts;
}
/** The upper half of the shape that a rope makes around some points. */
function stretch(points: [number, number][]): number[] {
    const rope: [number, number][] = [];
    points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const point of points) {
        while (rope.length > 1 && !isBentDown(rope[rope.length - 2], rope[rope.length - 1], point)) {
            rope.pop();
        }
        rope.push(point);
    }
    return rope.flat();
}
function isBentDown([ax, ay]: [number, number], [bx, by]: [number, number], [cx, cy]: [number, number]): boolean {
    return (bx - ax) * (cy - by) - (by - ay) * (cx - bx) < 0;
}
