import { rampHeights } from '../theater/rampHeights';
/** Levels at the corners of a cell in the order of `rampHeights`: near (x, y+1), back (x, y), right (x+1, y), front (x+1, y+1). */
export type Corners = [number, number, number, number];
/** Where those corners are, seen from the place of the cell. */
export const CORNERS = [[0, 1], [0, 0], [1, 0], [1, 1]] as const;
/**
 * Sides of a cell: the neighbour there, the two corners of the cell on that side and the same two as the neighbour counts them.
 * The corners follow each other along the axis of the map on which the side lies.
 */
export const SIDES = [
    { dx: 1, dy: 0, own: [2, 3], other: [1, 0] },
    { dx: 0, dy: 1, own: [0, 3], other: [1, 2] },
    { dx: -1, dy: 0, own: [1, 0], other: [2, 3] },
    { dx: 0, dy: -1, own: [1, 2], other: [0, 3] },
] as const;
const toKey = ([near, back, right, front]: readonly number[]): number => near + 3 * back + 9 * right + 27 * front;
/** Some shapes have two numbers, the first one is used. */
const RAMPS = new Map<number, number>();
rampHeights.forEach((heights, rampType) => {
    if (!RAMPS.has(toKey(heights))) {
        RAMPS.set(toKey(heights), rampType);
    }
});
export function readCorners({ z, rampType }: { z: number; rampType: number }, target: Corners = [0, 0, 0, 0]): Corners {
    const heights = rampHeights[rampType] ?? rampHeights[0];
    for (let corner = 0; corner < 4; corner++) {
        target[corner] = z + heights[corner];
    }
    return target;
}
/** Level and ramp of a cell with these corners. There is one whenever no side of the cell rises by more than one level. */
export function findRamp(corners: Corners): { z: number; rampType: number } | undefined {
    const z = Math.min(...corners), rampType = findShape(corners, z);
    return rampType === undefined ? undefined : { z, rampType };
}
export function hasRamp(corners: Corners): boolean {
    return findShape(corners, Math.min(corners[0], corners[1], corners[2], corners[3])) !== undefined;
}
function findShape([near, back, right, front]: Corners, z: number): number | undefined {
    return Math.max(near, back, right, front) - z > 2 ? undefined : RAMPS.get(near - z + 3 * (back - z) + 9 * (right - z) + 27 * (front - z));
}
