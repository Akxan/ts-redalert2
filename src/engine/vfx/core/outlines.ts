/** Corners and triangles of a square around the middle, 1 to each side. */
export const SQUARE = [-1, 1, -1, -1, 1, 1, 1, -1];
export const SQUARE_INDEX = [0, 1, 2, 2, 1, 3];
const SIDE = Math.SQRT2 - 1;
/** The same with eight corners, for what is round: a sixth less to fill, and none of it is missed. */
export const OCTAGON = [1, -SIDE, 1, SIDE, SIDE, 1, -SIDE, 1, -1, SIDE, -1, -SIDE, -SIDE, -1, SIDE, -1];
export const OCTAGON_INDEX = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7];
