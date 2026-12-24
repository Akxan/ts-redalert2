import type { LoadedModel } from '../../model/ModelLibrary';
import { findRange, POSITION_STEP, type Range } from '../../model/ModelPack';
import { bond, findMoment, BLOCK_OFFSET, type Courses } from './blocks';
/** World units between two points at which a surface is looked at. */
const SPACING = 11;
/** Edge of a square of a `HeightField`, and of a `GroundPlan`. */
const SQUARE = 16;
const PLAN = 32;
/** World units, at least the distance of two points. */
const LAYER = 14;
/** What lies so far below the walls around it is not the roof. */
const NO_ROOF = 80;
/** From here on a colour of the palette is fire or light that needs no power. */
const FIRST_GLOW = 248;
export interface Box {
    x0: number; y0: number; z0: number;
    x1: number; y1: number; z1: number;
}
/** What one part of a model looks like from outside, at its place in the finished model. */
export interface PartShape {
    own: Box;
    /** With everything that hangs on it. */
    all: Box;
    /** Square units of its surface. */
    area: number;
    /** Share of the surface that burns or shines without power. */
    glow: number;
}
export interface Shape {
    /** How much larger than its model it is. */
    scale: number;
    /** Where the pivots of the parts are, three numbers each. */
    rest: Float32Array;
    parts: PartShape[];
}
/** One block of a wall, a roof or a floor, at its place in the finished model. It lies just below the surface. */
export interface Block {
    x: number; y: number; z: number;
    qx: number; qy: number; qz: number; qw: number;
    /** Its size: along the wall, upwards and into the wall. */
    long: number; high: number; deep: number;
    /** See `findMoment`. */
    moment: number;
    /** Colour of the palette. */
    paint: number;
    /** Does it stand in a wall? */
    isUpright: boolean;
    /** Can one look through it? */
    isLattice: boolean;
}
type Visit = (part: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, paint: number) => void;
export const createBox = (): Box => ({ x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity });
export const isEmpty = (box: Box): boolean => box.x1 < box.x0;
export function include(box: Box, x: number, y: number, z: number): void {
    box.x0 = Math.min(box.x0, x);
    box.y0 = Math.min(box.y0, y);
    box.z0 = Math.min(box.z0, z);
    box.x1 = Math.max(box.x1, x);
    box.y1 = Math.max(box.y1, y);
    box.z1 = Math.max(box.z1, z);
}
export function merge(box: Box, other: Box): void {
    if (!isEmpty(other)) {
        include(box, other.x0, other.y0, other.z0);
        include(box, other.x1, other.y1, other.z1);
    }
}
export function measureShape(model: LoadedModel, scale = 1): Shape {
    const { def: { parts } } = model, rest = new Float32Array(parts.length * 3);
    parts.forEach(({ parent, pivot }, i) => pivot.forEach((v, axis) => rest[i * 3 + axis] = v * scale + (parent < 0 ? 0 : rest[parent * 3 + axis])));
    const shapes = parts.map((): PartShape => ({ own: createBox(), all: createBox(), area: 0, glow: 0 }));
    forEachTriangle(model, scale, rest, findRange(model.def, '', 'core'), (part, a, b, c, area, paint) => {
        const shape = shapes[part];
        for (const at of [a, b, c]) {
            include(shape.own, corners[at], corners[at + 1], corners[at + 2]);
        }
        shape.area += area;
        shape.glow += paint >= FIRST_GLOW ? area : 0;
    });
    for (let i = parts.length - 1; i >= 0; i--) {
        const shape = shapes[i], { parent } = parts[i];
        shape.glow /= shape.area || 1;
        merge(shape.all, shape.own);
        if (parent >= 0) {
            merge(shapes[parent].all, shape.all);
        }
    }
    return { scale, rest, parts: shapes };
}
/** Corners of the triangle at hand and its direction. */
const corners = new Float32Array(9);
const facing = new Float32Array(3);
function forEachTriangle({ source: { attributes, index, picture } }: LoadedModel, scale: number, rest: Float32Array, [first, count]: Range,
    visit: (part: number, a: number, b: number, c: number, area: number, paint: number, v0: number, v1: number, v2: number) => void, isWanted?: readonly boolean[]): void {
    const position = attributes.position.array, parts = attributes.aPart.array, texel = attributes.aTexel.array, indices = index.array;
    const { data, width } = picture.image as { data: Uint8Array; width: number }, step = POSITION_STEP * scale;
    for (let i = first; i < first + count; i += 3) {
        const part = parts[indices[i] * 4];
        if (isWanted && !isWanted[part]) {
            continue;
        }
        for (let k = 0; k < 3; k++) {
            const vertex = indices[i + k] * 4;
            for (let axis = 0; axis < 3; axis++) {
                corners[k * 3 + axis] = position[vertex + axis] * step + rest[part * 3 + axis];
            }
        }
        const ax = corners[3] - corners[0], ay = corners[4] - corners[1], az = corners[5] - corners[2];
        const bx = corners[6] - corners[0], by = corners[7] - corners[1], bz = corners[8] - corners[2];
        const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, twice = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (twice < 0.01) {
            continue;
        }
        facing[0] = nx / twice;
        facing[1] = ny / twice;
        facing[2] = nz / twice;
        const v0 = indices[i] * 2, v1 = indices[i + 1] * 2, v2 = indices[i + 2] * 2;
        const u = (texel[v0] + texel[v1] + texel[v2]) / 3 | 0, v = (texel[v0 + 1] + texel[v1 + 1] + texel[v2 + 1]) / 3 | 0;
        visit(part, 0, 3, 6, twice / 2, data[(v * width + u) * 2], v0, v1, v2);
    }
}
/** How many triangles `sampleSurface` has to look at. */
export function countTriangles(model: LoadedModel): number {
    return findRange(model.def, '', 'core')[1] / 3;
}
/**
 * Looks at points all over the surface of some parts, not further from each other than `SPACING`.
 * @param first @param count Triangles, so that the work can be done bit by bit
 * @returns How many points there were
 */
export function sampleSurface(model: LoadedModel, { scale, rest }: Shape, isWanted: readonly boolean[], first: number, count: number, visit: Visit): number {
    const { source: { attributes, picture } } = model, texel = attributes.aTexel.array, { data, width } = picture.image as { data: Uint8Array; width: number };
    const start = findRange(model.def, '', 'core')[0] + first * 3;
    let points = 0;
    forEachTriangle(model, scale, rest, [start, count * 3], (part, _a, _b, _c, _area, _paint, v0, v1, v2) => {
        const x = corners[0], y = corners[1], z = corners[2];
        const ax = corners[3] - x, ay = corners[4] - y, az = corners[5] - z, bx = corners[6] - x, by = corners[7] - y, bz = corners[8] - z;
        const nx = facing[0], ny = facing[1], nz = facing[2];
        const along = Math.max(1, Math.ceil(Math.sqrt(ax * ax + ay * ay + az * az) / SPACING)), across = Math.max(1, Math.ceil(Math.sqrt(bx * bx + by * by + bz * bz) / SPACING));
        for (let i = 0; i <= along; i++) {
            const s = i / along;
            for (let k = 0; k <= across; k++) {
                const t = k / across;
                if (s + t > 1.001) {
                    break;
                }
                const u = texel[v0] + (texel[v1] - texel[v0]) * s + (texel[v2] - texel[v0]) * t, v = texel[v0 + 1] + (texel[v1 + 1] - texel[v0 + 1]) * s + (texel[v2 + 1] - texel[v0 + 1]) * t;
                visit(part, x + ax * s + bx * t, y + ay * s + by * t, z + az * s + bz * t, nx, ny, nz, data[((v | 0) * width + (u | 0)) * 2]);
                points++;
            }
        }
    }, isWanted);
    return points;
}
/** What stands where, seen from above: how high every part is in squares of `PLAN` world units. */
export class GroundPlan {
    private readonly columns: number;
    private readonly rows: number;
    private readonly x0: number;
    private readonly z0: number;
    private readonly tops: Float32Array;
    constructor(model: LoadedModel, { scale, rest, parts }: Shape) {
        const box = createBox();
        parts.forEach(({ own }) => merge(box, own));
        this.x0 = Math.floor(box.x0 / PLAN) * PLAN;
        this.z0 = Math.floor(box.z0 / PLAN) * PLAN;
        this.columns = Math.max(1, Math.ceil((box.x1 - this.x0) / PLAN));
        this.rows = Math.max(1, Math.ceil((box.z1 - this.z0) / PLAN));
        this.tops = new Float32Array(parts.length * this.columns * this.rows).fill(-Infinity);
        forEachTriangle(model, scale, rest, findRange(model.def, '', 'core'), (part) => {
            // Large triangles lie along the walls, so the rectangle around them is good enough.
            const x0 = Math.min(corners[0], corners[3], corners[6]), x1 = Math.max(corners[0], corners[3], corners[6]);
            const z0 = Math.min(corners[2], corners[5], corners[8]), z1 = Math.max(corners[2], corners[5], corners[8]);
            this.raise(part, x0, z0, x1, z1, Math.max(corners[1], corners[4], corners[7]));
        });
    }
    /** -Infinity where there is nothing of this part. */
    at(part: number, x: number, z: number): number {
        const column = Math.floor((x - this.x0) / PLAN), row = Math.floor((z - this.z0) / PLAN);
        return column < 0 || row < 0 || column >= this.columns || row >= this.rows ? -Infinity : this.tops[(part * this.rows + row) * this.columns + column];
    }
    /** Half of what there is of a part is not higher. */
    findLevel(part: number): number {
        const size = this.columns * this.rows, tops = this.tops.slice(part * size, (part + 1) * size).filter((top) => top > -Infinity).sort();
        return tops.length ? tops[tops.length >> 1] : 0;
    }
    /** Share of the ground below a part that its largest piece covers: a set of loose things has many small ones. */
    findUnity(part: number): number {
        const { columns, rows, tops } = this, size = columns * rows, start = part * size, waiting: number[] = [], seen = new Uint8Array(size);
        let all = 0, largest = 0;
        for (let first = 0; first < size; first++) {
            if (seen[first] || tops[start + first] === -Infinity) {
                continue;
            }
            let count = 0;
            seen[first] = 1;
            waiting.push(first);
            while (waiting.length) {
                const at = waiting.pop()!, column = at % columns, row = (at - column) / columns;
                count++;
                for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r++) {
                    for (let c = Math.max(0, column - 1); c <= Math.min(columns - 1, column + 1); c++) {
                        const next = r * columns + c;
                        if (!seen[next] && tops[start + next] !== -Infinity) {
                            seen[next] = 1;
                            waiting.push(next);
                        }
                    }
                }
            }
            all += count;
            largest = Math.max(largest, count);
        }
        return all ? largest / all : 1;
    }
    private raise(part: number, x0: number, z0: number, x1: number, z1: number, top: number): void {
        const { columns, rows, tops } = this, find = (v: number, from: number, count: number): number => Math.max(0, Math.min(count - 1, Math.floor((v - from) / PLAN)));
        // What reaches only a hand into a square does not stand in it.
        const left = find(Math.min(x0 + 3, x1), this.x0, columns), right = find(Math.max(x1 - 3, x0), this.x0, columns);
        const front = find(Math.min(z0 + 3, z1), this.z0, rows), back = find(Math.max(z1 - 3, z0), this.z0, rows);
        for (let row = front; row <= back; row++) {
            for (let at = (part * rows + row) * columns + left, end = at + right - left; at <= end; at++) {
                if (top > tops[at]) {
                    tops[at] = top;
                }
            }
        }
    }
}
/** How high something is, seen from above, and at which heights there are walls: one bit for every layer of `layer` world units. */
export class HeightField {
    readonly columns: number;
    readonly rows: number;
    readonly step = SQUARE;
    private readonly tops: Float32Array;
    private readonly walls: Uint32Array;
    /** Layers in which a square lies behind walls on all sides, and those in which it is a wall or lies behind one. */
    private inside?: Uint32Array;
    private solid?: Uint32Array;
    private readonly x0: number;
    private readonly y0: number;
    private readonly y1: number;
    private readonly z0: number;
    private readonly layer: number;
    constructor({ x0, y0, z0, x1, y1, z1 }: Box) {
        this.x0 = Math.floor(x0 / SQUARE) * SQUARE;
        this.y0 = y0;
        this.y1 = y1;
        this.z0 = Math.floor(z0 / SQUARE) * SQUARE;
        this.columns = Math.max(1, Math.ceil((x1 - this.x0 + 0.1) / SQUARE));
        this.rows = Math.max(1, Math.ceil((z1 - this.z0 + 0.1) / SQUARE));
        this.layer = Math.max(LAYER, (y1 - y0 + 0.1) / 32);
        this.tops = new Float32Array(this.columns * this.rows).fill(-Infinity);
        this.walls = new Uint32Array(this.columns * this.rows);
    }
    add(x: number, y: number, z: number): void {
        const at = this.find(x, z);
        if (at >= 0) {
            this.tops[at] = Math.max(this.tops[at], y);
            this.walls[at] |= this.bit(y);
        }
    }
    /** Finds out what lies behind walls, when all points are known. Everything below counts on it. */
    enclose(): void {
        const { columns, rows, walls } = this, count = columns * rows, sides = [0, 1, 2, 3].map(() => new Uint32Array(count));
        const look = (side: Uint32Array, first: number, step: number, length: number): void => {
            for (let i = 0, at = first, seen = 0; i < length; i++, at += step) {
                side[at] = seen;
                seen |= walls[at];
            }
        };
        for (let row = 0; row < rows; row++) {
            look(sides[0], row * columns, 1, columns);
            look(sides[1], (row + 1) * columns - 1, -1, columns);
        }
        for (let column = 0; column < columns; column++) {
            look(sides[2], column, columns, rows);
            look(sides[3], (rows - 1) * columns + column, -columns, rows);
        }
        const [left, right, front, back] = sides;
        this.inside = walls.map((wall, at) => {
            // One side may be open: that is a gate. But a wall with nothing in front of it is the outer one.
            const width = left[at] & right[at], depth = front[at] & back[at];
            return wall & width & depth | ~wall & (width & (front[at] | back[at]) | depth & (left[at] | right[at]));
        });
        this.solid = walls.map((wall, at) => wall | this.inside![at]);
        // The roof of some houses is a part of its own. Then its place is known from the walls.
        this.inside.forEach((mask, at) => {
            const high = this.y0 + (32 - Math.clz32(mask)) * this.layer;
            if (mask && high > NO_ROOF && !(this.tops[at] > high - NO_ROOF)) {
                this.tops[at] = Math.min(this.y1, high);
            }
        });
    }
    /** How high a post may be that stands at this place on `floor`, with the house all around it. */
    findRoom(x: number, z: number, floor: number): number {
        let room = ~0;
        for (let dx = -SQUARE; dx <= SQUARE; dx += SQUARE) {
            for (let dz = -SQUARE; dz <= SQUARE; dz += SQUARE) {
                const at = this.find(x + dx, z + dz);
                room &= at < 0 ? 0 : dx || dz ? this.solid![at] : this.inside![at];
            }
        }
        let number = Math.max(0, Math.floor((floor + this.layer * 1.5 - this.y0) / this.layer));
        while (number < 32 && room & 1 << number) {
            number++;
        }
        return this.y0 + number * this.layer;
    }
    /** Is a point behind walls? */
    hides(x: number, y: number, z: number): boolean {
        const at = this.find(x, z);
        return at >= 0 && (this.solid![at] & this.bit(y)) !== 0;
    }
    /**
     * How high it is without what sticks out of its roof, and how much of its box it fills: 1 = a plain block, a tower that gets narrower
     * or a frame made of poles much less.
     */
    describe(floor: number): { roof: number; cover: number; fill: number } {
        const tops = this.tops.filter((top) => top > floor + 4).sort();
        if (!tops.length) {
            return { roof: floor, cover: 0, fill: 0 };
        }
        const roof = tops[Math.floor((tops.length - 1) * 0.95)], cover = tops.length / this.tops.length;
        let sum = 0;
        for (const top of tops) {
            sum += Math.min(top, roof) - floor;
        }
        return { roof, cover, fill: cover * sum / tops.length / (roof - floor) };
    }
    /** -Infinity where there is nothing. */
    at(x: number, z: number): number {
        const at = this.find(x, z);
        return at < 0 ? -Infinity : this.tops[at];
    }
    /** The lowest place around a point, so that what stays below it does not stick out. */
    lowest(x: number, z: number): number {
        let low = Infinity;
        for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
                const top = this.at(x + dx * SQUARE * 0.8, z + dz * SQUARE * 0.8);
                low = Math.min(low, top === -Infinity ? low : top);
            }
        }
        return low === Infinity ? -Infinity : low;
    }
    /** Points around everything that is higher than `over`, seen from above. */
    findOutline(over: number): [x: number, z: number][] {
        const { tops, columns, rows, x0, z0 } = this, points: [number, number][] = [];
        for (let row = 0; row < rows; row++) {
            let first = -1, last = -1;
            for (let column = 0; column < columns; column++) {
                if (tops[row * columns + column] > over) {
                    first = first < 0 ? column : first;
                    last = column;
                }
            }
            if (first >= 0) {
                const z = z0 + row * SQUARE;
                points.push([x0 + first * SQUARE, z], [x0 + (last + 1) * SQUARE, z], [x0 + first * SQUARE, z + SQUARE], [x0 + (last + 1) * SQUARE, z + SQUARE]);
            }
        }
        return points;
    }
    private bit(y: number): number {
        return 1 << Math.max(0, Math.min(31, Math.floor((y - this.y0) / this.layer)));
    }
    private find(x: number, z: number): number {
        const column = Math.floor((x - this.x0) / SQUARE), row = Math.floor((z - this.z0) / SQUARE);
        return column < 0 || row < 0 || column >= this.columns || row >= this.rows ? -1 : row * this.columns + column;
    }
}
interface Cell {
    /** Sums of all points. */
    x: number; y: number; z: number;
    /** Direction it looks to, both sides of a thin thing counted as one, and how many more points look to the one side than to the other. */
    nx: number; ny: number; nz: number;
    sense: number;
    /** The nearest and the farthest surface in that direction, from the corner of the block. */
    near: number;
    far: number;
    /** Corners of all points. */
    x0: number; y0: number; z0: number;
    x1: number; y1: number; z1: number;
    /** Corner of the block. */
    left: number; low: number; front: number;
    moment: number;
    paint: number;
    count: number;
    /** Points that are holes. */
    holes: number;
    /** How often its colour was seen, less all others. */
    votes: number;
}
/** Collects the blocks that the surface of some parts consists of. */
export class BlockList {
    private readonly cells = new Map<number, Cell>();
    /** @param x @param z The middle of the parts: walls look away from it */
    constructor(private readonly courses: Courses, private readonly x: number, private readonly z: number) { }
    /** @param paint 0 = there is a hole */
    add(x: number, y: number, z: number, nx: number, ny: number, nz: number, paint: number): void {
        const { courses } = this, { long, high } = courses, course = Math.floor((y + BLOCK_OFFSET) / high), shift = bond(course);
        const column = Math.floor((x + BLOCK_OFFSET) / long + shift), row = Math.floor((z + BLOCK_OFFSET) / long + shift);
        // A block of a wall, one of a roof: not the same one, even if both are in one cell.
        const side = Math.abs(ny) > STEEP ? 2 : Math.abs(nx) > Math.abs(nz) ? 1 : 0;
        const key = (((course + 64) * 512 + column + 256) * 512 + row + 256) * 3 + side;
        let cell = this.cells.get(key);
        if (!cell) {
            this.cells.set(key, (cell = {
                x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, sense: 0, near: Infinity, far: -Infinity, x0: x, y0: y, z0: z, x1: x, y1: y, z1: z, moment: findMoment(courses, column, course, row), paint, count: 0, holes: 0, votes: 0,
                left: (column - shift) * long - BLOCK_OFFSET, low: course * high - BLOCK_OFFSET, front: (row - shift) * long - BLOCK_OFFSET,
            }));
        }
        if (!paint) {
            cell.holes++;
            return;
        }
        const sense = (side === 2 ? ny : side ? nx : nz) < 0 ? -1 : 1, away = ((x - cell.left) * nx + (y - cell.low) * ny + (z - cell.front) * nz) * sense;
        cell.x += x;
        cell.y += y;
        cell.z += z;
        cell.nx += nx * sense;
        cell.ny += ny * sense;
        cell.nz += nz * sense;
        cell.sense += sense;
        cell.near = Math.min(cell.near, away);
        cell.far = Math.max(cell.far, away);
        include(cell, x, y, z);
        cell.count++;
        cell.votes += cell.paint === paint ? 1 : -1;
        if (cell.votes < 0) {
            cell.paint = paint;
            cell.votes = 1;
        }
    }
    /** The first ones come first. What is only a corner of a block is left out. */
    finish(): Block[] {
        const blocks: Block[] = [], { long, high } = this.courses;
        for (const cell of this.cells.values()) {
            const { nx, ny, nz, x0, y0, z0, x1, y1, z1, count, left, low, front } = cell, size = Math.sqrt(nx * nx + ny * ny + nz * nz);
            if (count < 4 || size < count * 0.4) {
                continue;
            }
            const isFlat = Math.abs(ny) > STEEP * size, thick = Math.min(cell.far - cell.near, isFlat ? y1 - y0 : Math.abs(nx) > Math.abs(nz) ? x1 - x0 : z1 - z0);
            // Both sides of it are in this cell: a post, a beam or a plate. Walls of finer models have two sides in one place.
            const isDouble = Math.abs(cell.sense) < count * 0.4, isThin = isDouble && thick >= THIN;
            const isBack = isDouble ? !isFlat && (nx * ((x0 + x1) / 2 - this.x) + nz * ((z0 + z1) / 2 - this.z) < 0) : cell.sense < 0, way = (isBack ? -1 : 1) / size;
            if (isThin) {
                cell.x = (x0 + x1) / 2 * count;
                cell.y = (y0 + y1) / 2 * count;
                cell.z = (z0 + z1) / 2 * count;
            }
            fill(cell, 'x0', 'x1', left, left + long);
            fill(cell, 'y0', 'y1', low, low + high);
            fill(cell, 'z0', 'z1', front, front + long);
            const block = createBlock(cell, nx * way, ny * way, nz * way, long, high, isThin ? thick : 0);
            if (block) {
                blocks.push(block);
            }
        }
        return blocks.sort((a, b) => a.moment - b.moment);
    }
}
/** Points lie so far apart: what comes that close to the edge of a block reaches it. */
function fill(cell: Cell, from: 'x0' | 'y0' | 'z0', to: 'x1' | 'y1' | 'z1', low: number, high: number): void {
    cell[from] = cell[from] - low < SPACING ? low : cell[from];
    cell[to] = high - cell[to] < SPACING ? high : cell[to];
}
/** Slope from which on a surface is a wall, not a roof. */
const STEEP = 0.6;
/** Thickness of a wall, of what lies on a roof or a floor, and of the thinnest thing that has two sides of its own. */
const WALL = 13;
const PLATE = 7;
const THIN = 4;
/** So far below the surface of the model: it covers the block when it is there. */
const BELOW_SURFACE = 1.4;
/** A block is not smaller than that. Less than this in both directions is not worth one. */
const SMALLEST = 5;
const TINY = 9;
/**
 * A block as large as what is there of the surface in its cell.
 * @param nx @param ny @param nz Direction it looks to
 * @param thick Thickness of something that has both its sides in this cell, otherwise 0
 */
function createBlock({ x, y, z, x0, y0, z0, x1, y1, z1, count, holes, moment, paint }: Cell, nx: number, ny: number, nz: number, long: number, high: number, thick: number): Block | undefined {
    const isUpright = Math.abs(ny) <= STEEP, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    let qx: number, qy: number, qz: number, qw: number, wide: number, tall: number;
    if (isUpright) {
        const turn = Math.atan2(nx, nz) / 2, lean = -Math.asin(Math.max(-1, Math.min(1, ny))) / 2, flat = Math.hypot(nx, nz);
        const sy = Math.sin(turn), cy = Math.cos(turn), sx = Math.sin(lean), cx = Math.cos(lean);
        qx = cy * sx;
        qy = sy * cx;
        qz = -sy * sx;
        qw = cy * cx;
        wide = (Math.abs(nz) * dx + Math.abs(nx) * dz) / flat;
        tall = dy / flat;
    }
    else {
        // Its thickness points along the normal.
        const up = Math.abs(ny), scale = 1 / Math.sqrt(nx * nx + nz * nz + (1 + up) * (1 + up)), side = ny < 0 ? -1 : 1;
        qx = nz * scale * side;
        qy = 0;
        qz = -nx * scale * side;
        qw = (1 + up) * scale;
        wide = Math.hypot(dx, Math.min(dy, dx * Math.abs(nx) / up));
        tall = Math.hypot(dz, Math.min(dy, dz * Math.abs(nz) / up));
    }
    if (wide < TINY && tall < TINY) {
        return undefined;
    }
    const most = isUpright ? high : long, deep = thick ? Math.max(2, thick - BELOW_SURFACE * 2) : Math.min(isUpright ? WALL : PLATE, high * 0.7), along = Math.max(SMALLEST, Math.min(long, wide) - 1.5), across = Math.max(SMALLEST, Math.min(most, tall) - 1);
    // Its middle lies in the middle of what is seen, at the depth of most of the points.
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, back = (x / count - cx) * nx + (y / count - cy) * ny + (z / count - cz) * nz - (thick ? 0 : deep / 2 + BELOW_SURFACE);
    return {
        x: cx + nx * back, y: cy + ny * back, z: cz + nz * back, qx, qy, qz, qw, moment, paint, isUpright, isLattice: holes > count * 0.3,
        long: along, high: isUpright ? across : deep, deep: isUpright ? deep : across,
    };
}
