import type { HouseShape } from './openings';
/** World units per cell of the grid, and how far it goes beyond the model. */
const CELL = 16;
const MARGIN = 48;
/** Half the width that somebody needs. */
const GIRTH = 12;
/** What is lower than this one climbs over, and nobody bumps his head higher up. */
const CLIMB = 46;
const HEAD = 88;
/** Lower than this nothing is in the way. */
const KERB = 7;
/** Climbing over a fence costs as much time as this way. */
const FENCE = 70;
/** World units between two looks along a straight way. */
const LOOK = 7;
const ROOT = Math.SQRT2;
const WAYS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, ROOT], [1, -1, ROOT], [-1, 1, ROOT], [-1, -1, ROOT]] as const;
/** Corners that are looked at in one go. */
const STRETCH = 1500;
/** Places before one door, the best one first: x and z. */
export type Doorstep = readonly (readonly [x: number, z: number])[];
/** A way to a door, in the space of the model. */
export interface Route {
    /** Number of the door. */
    readonly door: number;
    /** x and z of its corners. The last one is the place before the door. */
    readonly corners: readonly number[];
}
/** The ground around a house: where its walls, trees and fences are, and how one gets to its doors. */
export class Yard {
    private readonly left: number;
    private readonly back: number;
    private readonly columns: number;
    private readonly rows: number;
    private readonly isBlocked: Uint8Array;
    /** Height of the floor, and of what one has to climb over, 0 = nothing. */
    private readonly floors: Float32Array;
    private readonly fences: Float32Array;
    /** World units to the next door, the cell one goes to next, and the number of that door. */
    private readonly ways: Float32Array;
    private readonly next: Int32Array;
    private readonly goals: Uint8Array;
    /** Cell before each door, -1 if there is no room. */
    private readonly steps: number[] = [];
    /** Surveys the ground in small steps. */
    static *create(shape: HouseShape, doors: readonly Doorstep[]): Generator<void, Yard> {
        const yard = new Yard(shape);
        yield* yard.survey(shape);
        yield;
        yard.spread(doors);
        return yard;
    }
    private constructor(shape: HouseShape) {
        const [x0, , z0, x1, , z1] = shape.model.def.bounds;
        this.left = x0 - MARGIN;
        this.back = z0 - MARGIN;
        this.columns = Math.ceil((x1 - x0 + MARGIN * 2) / CELL);
        this.rows = Math.ceil((z1 - z0 + MARGIN * 2) / CELL);
        const count = this.columns * this.rows;
        this.isBlocked = new Uint8Array(count);
        this.floors = new Float32Array(count);
        this.fences = new Float32Array(count);
        this.ways = new Float32Array(count).fill(Infinity);
        this.next = new Int32Array(count).fill(-1);
        this.goals = new Uint8Array(count);
    }
    /** The shortest way from a place to a door. Undefined if there is none. */
    find(x: number, z: number): Route | undefined {
        const { next, ways, goals } = this, start = this.findStart(x, z);
        if (start < 0) {
            return undefined;
        }
        const cells: number[] = [start];
        for (let cell = start; ways[cell] > 0 && cells.length < 400;) {
            cells.push((cell = next[cell]));
        }
        const corners: number[] = [];
        // From each corner one goes straight to the last place that one can see from there.
        for (let i = 0, fromX = x, fromZ = z; i < cells.length;) {
            let far = i;
            for (let k = i + 1; k < cells.length && k < i + 60; k++) {
                far = this.isClear(fromX, fromZ, this.xOf(cells[k]), this.zOf(cells[k])) ? k : far;
            }
            fromX = this.xOf(cells[far]);
            fromZ = this.zOf(cells[far]);
            corners.push(fromX, fromZ);
            i = far + 1;
        }
        return { door: goals[start], corners };
    }
    /** The place before a door in which one stands to open it. Undefined if nobody gets there. */
    goal(door: number): readonly [x: number, z: number] | undefined {
        const cell = this.steps[door];
        return cell >= 0 ? [this.xOf(cell), this.zOf(cell)] : undefined;
    }
    /** How high somebody stands there above the ground: on a porch, on steps, or on the fence that he climbs over. */
    heightAt(x: number, z: number): number {
        const cell = this.cellAt(x, z);
        return cell < 0 ? 0 : Math.max(this.floors[cell], this.fences[cell]);
    }
    /** Is there room for somebody? */
    isFree(x: number, z: number): boolean {
        const cell = this.cellAt(x, z);
        return cell < 0 || !this.isBlocked[cell];
    }
    private xOf(cell: number): number {
        return this.left + (cell % this.columns + 0.5) * CELL;
    }
    private zOf(cell: number): number {
        return this.back + (Math.floor(cell / this.columns) + 0.5) * CELL;
    }
    private cellAt(x: number, z: number): number {
        const column = Math.floor((x - this.left) / CELL), row = Math.floor((z - this.back) / CELL);
        return column < 0 || row < 0 || column >= this.columns || row >= this.rows ? -1 : row * this.columns + column;
    }
    /** Where he gets onto the grid: at its edge if he comes from outside, or the next place with a way if he stands in something. */
    private findStart(x: number, z: number): number {
        const { left, back, columns, rows, ways } = this;
        const nearX = Math.min(left + (columns - 0.5) * CELL, Math.max(left + CELL / 2, x)), nearZ = Math.min(back + (rows - 0.5) * CELL, Math.max(back + CELL / 2, z));
        const own = this.cellAt(nearX, nearZ);
        if (ways[own] < Infinity) {
            return own;
        }
        let best = Infinity, found = -1;
        for (let cell = 0; cell < ways.length; cell++) {
            const way = ways[cell] * 0.2 + Math.hypot(this.xOf(cell) - nearX, this.zOf(cell) - nearZ) * 3;
            if (way < best) {
                best = way;
                found = cell;
            }
        }
        return found;
    }
    /** Nothing stands on the straight line between two places, not even a fence. */
    private isClear(x: number, z: number, toX: number, toZ: number): boolean {
        const wayX = toX - x, wayZ = toZ - z, steps = Math.ceil(Math.hypot(wayX, wayZ) / LOOK);
        for (let i = 1; i <= steps; i++) {
            const cell = this.cellAt(x + wayX * i / steps, z + wayZ * i / steps);
            if (cell >= 0 && (this.isBlocked[cell] || this.fences[cell] > 0)) {
                return false;
            }
        }
        return true;
    }
    /** Finds out what stands in the yard, triangle by triangle. */
    private *survey(shape: HouseShape): Generator<void> {
        const { model } = shape, list = model.source.index.array, [first, count] = model.range('', 'detail');
        for (let i = first; i < first + count; i += 3) {
            if ((i - first) % STRETCH === STRETCH - 3) {
                yield;
            }
            const corners = [0, 1, 2].map((k) => [shape.get(list[i + k], 0), shape.get(list[i + k], 1), shape.get(list[i + k], 2)]);
            const top = Math.max(corners[0][1], corners[1][1], corners[2][1]), low = Math.min(corners[0][1], corners[1][1], corners[2][1]);
            if (top < 1 || low > HEAD) {
                continue;
            }
            if (top > CLIMB) {
                const wall = slice(slice(corners, 1, CLIMB), -1, -HEAD);
                if (wall.length > 1) {
                    this.mark(wall, GIRTH, (cell) => (this.isBlocked[cell] = 1));
                }
            }
            else {
                const isFloor = isLevel(corners);
                // A floor carries whoever stands above it, everything else is in his way.
                this.mark(corners, isFloor ? 1 : 5, (cell) => {
                    const heights = isFloor ? this.floors : this.fences;
                    heights[cell] = Math.max(heights[cell], top);
                });
            }
        }
        for (let cell = 0; cell < this.fences.length; cell++) {
            // The edge of a step is none, and boards of a floor have edges as well.
            if (this.fences[cell] < this.floors[cell] + KERB) {
                this.fences[cell] = 0;
            }
        }
    }
    /** Calls for every cell that a polygon comes near to. */
    private mark(polygon: readonly (readonly number[])[], girth: number, set: (cell: number) => void): void {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const [x, , z] of polygon) {
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            z0 = Math.min(z0, z);
            z1 = Math.max(z1, z);
        }
        const { left, back, columns, rows } = this;
        const firstColumn = Math.max(0, Math.ceil((x0 - girth - left) / CELL - 0.5)), lastColumn = Math.min(columns - 1, Math.floor((x1 + girth - left) / CELL - 0.5));
        const firstRow = Math.max(0, Math.ceil((z0 - girth - back) / CELL - 0.5)), lastRow = Math.min(rows - 1, Math.floor((z1 + girth - back) / CELL - 0.5));
        for (let row = firstRow; row <= lastRow; row++) {
            for (let column = firstColumn; column <= lastColumn; column++) {
                if (isTouched(polygon, left + (column + 0.5) * CELL, back + (row + 0.5) * CELL, girth)) {
                    set(row * columns + column);
                }
            }
        }
    }
    /** Finds the way to the next door from everywhere. */
    private spread(doors: readonly Doorstep[]): void {
        const { columns, rows, isBlocked, fences, ways, next, goals, steps } = this, queue: number[] = [];
        doors.forEach((places, number) => {
            const cell = places.map(([x, z]) => this.cellAt(x, z)).find((cell) => cell >= 0 && !isBlocked[cell]) ?? -1;
            steps.push(cell);
            if (cell >= 0) {
                ways[cell] = 0;
                goals[cell] = number;
                queue.push(cell);
            }
        });
        for (let i = 0; i < queue.length; i++) {
            const cell = queue[i], column = cell % columns, row = (cell - column) / columns;
            for (const [right, down, length] of WAYS) {
                const toColumn = column + right, toRow = row + down, to = toRow * columns + toColumn;
                if (toColumn < 0 || toRow < 0 || toColumn >= columns || toRow >= rows || isBlocked[to]) {
                    continue;
                }
                // Nobody squeezes himself between two things that touch at a corner.
                if (right && down && (isBlocked[row * columns + toColumn] || isBlocked[toRow * columns + column])) {
                    continue;
                }
                const way = ways[cell] + length * CELL + (fences[to] > 0 && !fences[cell] ? FENCE : 0);
                if (way < ways[to] - 0.01) {
                    ways[to] = way;
                    next[to] = cell;
                    goals[to] = goals[cell];
                    queue.push(to);
                }
            }
        }
    }
}
/** Does a triangle lie flat, with its upper side up? */
function isLevel([a, b, c]: readonly (readonly number[])[]): boolean {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const ny = uz * vx - ux * vz;
    return ny > 0.5 * Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx);
}
/** What of a polygon lies above a height, or below it with `sign` -1 and the height below 0. */
function slice(polygon: readonly (readonly number[])[], sign: 1 | -1, edge: number): (readonly number[])[] {
    const rest: (readonly number[])[] = [];
    for (let i = 0; i < polygon.length; i++) {
        const here = polygon[i], there = polygon[(i + 1) % polygon.length], a = here[1] * sign - edge, b = there[1] * sign - edge;
        if (a >= 0) {
            rest.push(here);
        }
        if (a >= 0 !== b >= 0) {
            const share = a / (a - b);
            rest.push([here[0] + (there[0] - here[0]) * share, edge * sign, here[2] + (there[2] - here[2]) * share]);
        }
    }
    return rest;
}
/** Does a polygon, seen from above, come into the square around a place? Lines and points are polygons too. */
function isTouched(polygon: readonly (readonly number[])[], x: number, z: number, half: number): boolean {
    for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i], b = polygon[(i + 1) % polygon.length], nx = b[2] - a[2], nz = a[0] - b[0], length = Math.abs(nx) + Math.abs(nz);
        if (length < 0.01) {
            continue;
        }
        // Is there a gap between them, seen along this edge?
        let low = Infinity, high = -Infinity;
        for (const corner of polygon) {
            const way = (corner[0] - x) * nx + (corner[2] - z) * nz;
            low = Math.min(low, way);
            high = Math.max(high, way);
        }
        if (low > length * half || high < -length * half) {
            return false;
        }
    }
    return true;
}
