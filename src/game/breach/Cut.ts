import type { Direction } from './groundTypes';
/** No slope is held up by the ground behind. */
export const NO_REST = -1e6;
/**
 * A piece of high ground that has given way: a strip of columns, each one a row of cells that begins at the wall and
 * goes on into the high ground. A slope lies in it that rises by one level per cell. With every step of its progress it
 * lies one level lower, which is the same as one cell further inside, and leaves flat ground behind.
 *
 * Places are counted in the frame of the cut: `along` its direction and `across` it. A column is as wide as a cell, the
 * lines are the borders of the columns, so that there is one more of them.
 */
export interface Cut {
    readonly id: number;
    readonly direction: Direction;
    /** Place across the direction where the first column is. */
    readonly column: number;
    /** For every column the place of its first high cell. */
    readonly edges: readonly number[];
    /** For every column the first place that does not belong to the high ground any more. */
    readonly ends: readonly number[];
    /** For every line the level of the slope at place 0, before any progress. */
    readonly lines: readonly number[];
    /** For every line the level at place 0 of the last slope, which leads to higher ground on the other side, or NO_REST. */
    readonly rests: readonly number[];
    /** Rubble lies in front of the wall. Without it (no room, a ship) the whole slope is inside the high ground. */
    readonly hasHeap: boolean;
    /** Steps until the way is level. */
    readonly limit: number;
    /** Steps done. */
    progress: number;
    /** Work done for the next step. */
    work: number;
    /** The coarse rubble has been broken small although the slope could not go down, because it is somebody's only way. */
    isCrushed?: boolean;
}
export interface Place {
    along: number;
    across: number;
}
/** Frame of a cut for a cell. */
export function toFrame({ x: dirX, y: dirY }: Direction, x: number, y: number): Place {
    if (dirX) {
        return { along: dirX > 0 ? x : -x - 1, across: y };
    }
    return { along: dirY > 0 ? y : -y - 1, across: x };
}
/** Place of a cell on the map. */
export function fromFrame({ x: dirX, y: dirY }: Direction, along: number, across: number): { x: number; y: number } {
    if (dirX) {
        return { x: dirX > 0 ? along : -along - 1, y: across };
    }
    return { x: across, y: dirY > 0 ? along : -along - 1 };
}
/** Frame of a cut for a corner between the cells. */
export function toFrameCorner({ x: dirX, y: dirY }: Direction, x: number, y: number): Place {
    if (dirX) {
        return { along: dirX > 0 ? x : 0 - x, across: y };
    }
    return { along: dirY > 0 ? y : 0 - y, across: x };
}
/** Lowers values until neighbours differ by one at most. */
export function smoothDown(values: number[]): number[] {
    for (let i = 1; i < values.length; i++) {
        values[i] = Math.min(values[i], values[i - 1] + 1);
    }
    for (let i = values.length - 2; i >= 0; i--) {
        values[i] = Math.min(values[i], values[i + 1] + 1);
    }
    return values;
}
/** Raises values until neighbours differ by one at most. */
export function smoothUp(values: number[]): number[] {
    return smoothDown(values.map((value) => -value)).map((value) => 0 - value);
}
