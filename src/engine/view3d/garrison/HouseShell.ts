import * as THREE from 'three';
import type { LoadedModel, LoadedPack } from '../model/ModelLibrary';
import { findRange, POSITION_STEP, type Level, type Levels, type ModelDef, type PartDef, type Range, type Vector } from '../model/ModelPack';
import type { HouseShape, Opening } from './openings';
/** A model of a house whose panes and doors are parts of their own. At rest it looks like the one it was made of. */
export interface HouseShell {
    readonly model: LoadedModel;
    /** Part of the pane of each window, or of the dark one looks into. */
    readonly panes: readonly number[];
    /** Parts of the leaves of each door: one, or the left and the right one for who looks at it. The dark of an open gate is one too. */
    readonly leaves: readonly (readonly number[])[];
}
/** What belongs to a pane may reach this far over its edge, and has its middle at least that far inside. */
const EDGE = 0.9;
/** World units before the wall in which something belongs to a door, and to a window. */
const LEAF_REACH = 9;
const PANE_REACH = 3;
/** World units behind the wall in which it is cut open too, where a round tower bends away. */
const THICKNESS = 14;
/** World units between the two sides of a leaf. */
const LEAF_THICKNESS = 2.2;
/** Doors at least this wide have two leaves. */
const TWO_LEAVES = 44;
const LEVELS: readonly Level[] = ['core', 'detail', 'fine'];
/** Corners that are looked at in one go. */
const STRETCH = 2400;
/** A hole in the frame of its wall. */
interface Hole extends Opening {
    /** Parts that its triangles go to, the left one first. */
    readonly parts: readonly number[];
    readonly isDoor: boolean;
    /** Must the wall be cut open? */
    readonly isShut: boolean;
}
/** The corners of a triangle, or of a piece of a wall, as a hole sees them. */
const across: number[] = [0, 0, 0], up: number[] = [0, 0, 0], out: number[] = [0, 0, 0];
const box = { left: 0, right: 0, low: 0, high: 0, near: 0, far: 0 };
/**
 * @param windows Whose panes one wants to take out
 * @param doors That one wants to open
 */
export function* openHouse(shape: HouseShape, windows: readonly Opening[], doors: readonly Opening[]): Generator<void, HouseShell> {
    const { model } = shape, { def } = model, parts: PartDef[] = [...def.parts];
    const addPart = (name: string, { part }: Opening, x: number, y: number, z: number): number => {
        const at: Vector = [x, y, z].map((v, axis) => Math.round((v - shape.origins[part * 3 + axis]) / POSITION_STEP) * POSITION_STEP) as Vector;
        return parts.push({ name, parent: part, pivot: at }) - 1;
    };
    const panes = windows.map((window, i) => addPart(`pane${i}`, window, window.x, window.y, window.z));
    const leaves = doors.map((door, i) => {
        // They turn around their outer edges, where their back meets the wall.
        const hinges = door.width > TWO_LEAVES && !door.isOpen ? [-0.5, 0.5] : [-0.5], wall = door.depth;
        return hinges.map((side, n) => addPart(`leaf${i}${n || ''}`, door, door.x + door.nz * door.width * side + door.nx * wall, door.y - door.height / 2, door.z - door.nx * door.width * side + door.nz * wall));
    });
    const holes: Hole[] = [
        ...windows.map((window, i) => ({ ...window, parts: [panes[i]], isDoor: false, isShut: window.depth < 1 })),
        ...doors.map((door, i) => ({ ...door, parts: leaves[i], isDoor: true, isShut: true })),
    ];
    const cutter = new Cutter(shape, parts, holes), shells: Record<string, Levels> = {};
    for (const state of ['', ...Object.keys(def.states ?? {})]) {
        // Soldiers furnish it themselves, and of a ruin there is nothing left to open.
        if (state !== 'occupied') {
            shells[state] = yield* cutter.cut(state, state !== 'ruin');
        }
    }
    const { '': levels, ...states } = shells;
    const own: ModelDef = { ...def, parts, range: levels.detail, core: undefined, levels, states: { ...states, ...def.states?.occupied && { occupied: levels } } };
    yield;
    return { model: createModel(model, own, cutter.finish(model.source)), panes, leaves };
}
function createModel(model: LoadedModel, def: ModelDef, source: LoadedPack): LoadedModel {
    let tops: Float32Array | undefined;
    return {
        name: model.name, def, source, whole: model,
        get tops() {
            if (!tops) {
                tops = new Float32Array(def.parts.length);
                tops.set(model.tops);
            }
            return tops;
        },
        clip: (name) => model.clip(name),
        range: (state, level) => findRange(def, state, level),
    };
}
/** Sorts the triangles of a model into the parts of a shell, and cuts holes where the wall is closed. */
class Cutter {
    private readonly indices: number[] = [];
    /** Corners that have been handed over, by number in the pack and part. */
    private readonly known = new Map<number, number>();
    private readonly from: number[] = [];
    private readonly places: number[] = [];
    private readonly texels: number[] = [];
    private readonly partOf: number[] = [];
    /** -1 for a corner that looks the other way than the one it was made of. */
    private readonly sides: number[] = [];
    private readonly origins: Float32Array;
    /** Two corners of the box around each hole: most of the house is nowhere near. */
    private readonly boxes: Float32Array;
    /** What a level that is the same as another one has got. */
    private readonly done = new Map<string, Range>();
    constructor(private readonly shape: HouseShape, parts: readonly PartDef[], private readonly holes: readonly Hole[]) {
        this.origins = new Float32Array(parts.length * 3);
        parts.forEach(({ parent, pivot }, i) => pivot.forEach((way, axis) => (this.origins[i * 3 + axis] = way + (parent < 0 ? 0 : this.origins[parent * 3 + axis]))));
        this.boxes = new Float32Array(holes.flatMap(({ x, y, z, nx, nz, width, height, depth }) => {
            const deep = Math.abs(depth) + THICKNESS + 2, wide = Math.abs(nz) * width / 2 + Math.abs(nx) * deep, long = Math.abs(nx) * width / 2 + Math.abs(nz) * deep;
            return [x - wide, y - height / 2, z - long, x + wide, y + height / 2, z + long];
        }));
    }
    *cut(state: string, hasHoles: boolean): Generator<void, Levels> {
        const { model } = this.shape, ranges: (Range | undefined)[] = [];
        for (const level of LEVELS) {
            const isOwn = level !== 'fine' || model.range(state, 'fine')[0] !== model.range(state, 'detail')[0];
            ranges.push(isOwn ? yield* this.copy(model.range(state, level), hasHoles) : undefined);
        }
        return { core: ranges[0]!, detail: ranges[1]!, ...ranges[2] && { fine: ranges[2] } };
    }
    finish(source: LoadedPack): LoadedPack {
        const { pack, picture, sizes, findColor, attributes } = source;
        const { from, places, texels, partOf, sides, indices } = this, count = from.length;
        const position = new Int16Array(count * 4), part = new Uint8Array(count * 4), normal = new Int8Array(count * 4);
        const oldPart = attributes.aPart.array, oldNormal = attributes.aNormal.array;
        for (let i = 0; i < count; i++) {
            const old = from[i] * 4;
            for (let axis = 0; axis < 3; axis++) {
                position[i * 4 + axis] = places[i * 3 + axis];
                part[i * 4 + 1 + axis] = oldPart[old + 1 + axis];
            }
            part[i * 4] = partOf[i];
            for (let axis = 0; axis < 4; axis++) {
                normal[i * 4 + axis] = oldNormal[old + axis] * sides[i];
            }
        }
        const parts = new THREE.BufferAttribute(part, 4);
        // Whole numbers in the shader.
        parts.gpuType = THREE.IntType;
        return {
            pack, picture, sizes, findColor, twin: source.twin ?? source, index: new THREE.BufferAttribute(count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices), 1),
            attributes: {
                position: new THREE.BufferAttribute(position, 4), aPart: parts, aNormal: new THREE.BufferAttribute(normal, 4, attributes.aNormal.normalized),
                aTexel: new THREE.BufferAttribute(new Float32Array(texels), 2),
            },
        };
    }
    private *copy(range: Range, hasHoles: boolean): Generator<void, Range> {
        const key = `${range.join()} ${hasHoles}`, before = this.done.get(key);
        if (before) {
            return before;
        }
        const { shape, indices } = this, list = shape.model.source.index.array, start = indices.length;
        for (let i = range[0]; i < range[0] + range[1]; i += 3) {
            const a = list[i], b = list[i + 1], c = list[i + 2];
            if ((i - range[0]) % STRETCH === STRETCH - 3) {
                yield;
            }
            if (!hasHoles || !this.offer(a, b, c)) {
                const part = shape.part(a);
                indices.push(this.keep(a, part), this.keep(b, part), this.keep(c, part));
            }
        }
        const own: Range = [start, indices.length - start];
        this.done.set(key, own);
        return own;
    }
    /** Shows a triangle to the holes that it is near to. @returns Whether one of them took it */
    private offer(a: number, b: number, c: number): boolean {
        const { shape, holes, boxes } = this;
        const x0 = Math.min(shape.get(a, 0), shape.get(b, 0), shape.get(c, 0)), x1 = Math.max(shape.get(a, 0), shape.get(b, 0), shape.get(c, 0));
        const y0 = Math.min(shape.get(a, 1), shape.get(b, 1), shape.get(c, 1)), y1 = Math.max(shape.get(a, 1), shape.get(b, 1), shape.get(c, 1));
        const z0 = Math.min(shape.get(a, 2), shape.get(b, 2), shape.get(c, 2)), z1 = Math.max(shape.get(a, 2), shape.get(b, 2), shape.get(c, 2));
        for (let i = 0, at = 0; i < holes.length; i++, at += 6) {
            if (x0 < boxes[at + 3] && x1 > boxes[at] && y0 < boxes[at + 4] && y1 > boxes[at + 1] && z0 < boxes[at + 5] && z1 > boxes[at + 2]
                && meets(shape, holes[i], a, b, c) && this.divide(i, a, b, c)) {
                return true;
            }
        }
        return false;
    }
    /** Gives a triangle to a hole, or what is left of it to the wall. @returns Whether that has been done */
    private divide(number: number, a: number, b: number, c: number): boolean {
        const hole = this.holes[number];
        const halfWidth = hole.width / 2, halfHeight = hole.height / 2, { isDoor, isShut, depth, parts } = hole;
        const { left, right, low, high, near, far } = frame(3);
        const isInside = left > -halfWidth - EDGE && right < halfWidth + EDGE && low > -halfHeight - EDGE && high < halfHeight + EDGE
            && Math.abs(left + right) / 2 < halfWidth - EDGE && Math.abs(low + high) / 2 < halfHeight - EDGE;
        const isOwn = isInside && (isDoor ? near > EDGE && near < LEAF_REACH && far > -EDGE : near < Math.max(0, -depth) + PANE_REACH && far > -Math.max(0, depth) - PANE_REACH && (!isShut || far > EDGE - 0.4));
        if (isOwn && parts.length) {
            this.hand(hole, a, b, c);
            return true;
        }
        if (isShut && facing(this.shape, hole, a, b, c) > 0.6 && isCut(hole)) {
            this.carve(number, this.corners(a, b, c), this.shape.part(a));
            return true;
        }
        return false;
    }
    /** What belongs to two leaves is cut in the middle. */
    private hand(hole: Hole, a: number, b: number, c: number): void {
        const { parts } = hole, { indices } = this, middle = (across[0] + across[1] + across[2]) / 3;
        if (parts.length === 1 || Math.max(across[0], across[1], across[2]) <= EDGE || Math.min(across[0], across[1], across[2]) >= -EDGE) {
            const part = parts.length > 1 && middle > 0 ? parts[1] : parts[0];
            indices.push(this.keep(a, part), this.keep(b, part), this.keep(c, part));
            this.line(this.corners(a, b, c), part, hole);
            return;
        }
        const whole = this.corners(a, b, c);
        [clip(whole, 0, -1, 0), clip(whole, 0, 1, 0)].forEach((half, i) => {
            this.add(half, parts[i]);
            this.line(half, parts[i], hole);
        });
    }
    /** A leaf that stands open shows its back, which looks like its front. */
    private line(polygon: readonly Corner[], part: number, { isDoor, isOpen, nx, nz }: Hole): void {
        if (isDoor && !isOpen && polygon.length > 2 && facing(this.shape, { nx, nz }, polygon[0].vertex, polygon[1].vertex, polygon[2].vertex) > 0.9) {
            const back = polygon.map((corner) => ({ ...corner, values: corner.values.map((value, i) => i === 0 ? value - nx * LEAF_THICKNESS : i === 2 ? value - nz * LEAF_THICKNESS : value) }));
            this.add(back.reverse(), part, -1);
        }
    }
    /** Keeps what of a wall lies around a hole. */
    private carve(number: number, wall: readonly Corner[], part: number): void {
        const { width, height } = this.holes[number];
        let rest = wall;
        for (const [axis, sign, edge] of [[0, -1, width / 2], [0, 1, width / 2], [1, -1, height / 2], [1, 1, height / 2]] as const) {
            // What lies beyond this edge stays, the remainder goes to the next one.
            this.leave(clip(rest, axis, sign, edge), part, number + 1);
            rest = clip(rest, axis, -sign, -edge);
        }
    }
    /** Adds a piece of a wall, unless another hole goes through it as well. */
    private leave(piece: readonly Corner[], part: number, next: number): void {
        for (let i = next; piece.length > 2 && i < this.holes.length; i++) {
            const hole = this.holes[i];
            if (hole.isShut) {
                piece.forEach(({ values }, k) => measure(hole, values[0], values[1], values[2], k));
                if (isCut(hole, piece.length)) {
                    this.carve(i, piece.map(({ vertex, values }, k) => ({ vertex, values, at: [across[k], up[k]] })), part);
                    return;
                }
            }
        }
        this.add(piece, part);
    }
    /** The corners of a triangle: along the wall, up, x, y, z, and its place in the picture. */
    private corners(a: number, b: number, c: number): Corner[] {
        const { shape } = this, { array } = shape.model.source.attributes.aTexel;
        return [a, b, c].map((vertex, i) => ({
            at: [across[i], up[i]], vertex, values: [shape.get(vertex, 0), shape.get(vertex, 1), shape.get(vertex, 2), array[vertex * 2], array[vertex * 2 + 1]],
        }));
    }
    private add(polygon: readonly Corner[], part: number, side: 1 | -1 = 1): void {
        const { indices, origins, from, places, texels, partOf, sides } = this;
        if (polygon.length < 3 || size(polygon) < 0.5) {
            return;
        }
        const numbers = polygon.map(({ vertex, values }) => {
            for (let axis = 0; axis < 3; axis++) {
                places.push(Math.round((values[axis] - origins[part * 3 + axis]) / POSITION_STEP));
            }
            texels.push(values[3], values[4]);
            partOf.push(part);
            sides.push(side);
            return from.push(vertex) - 1;
        });
        for (let i = 2; i < numbers.length; i++) {
            indices.push(numbers[0], numbers[i - 1], numbers[i]);
        }
    }
    /** @returns The number of a corner in the shell */
    private keep(vertex: number, part: number): number {
        const { shape, origins, known, from, places, texels, partOf, sides } = this, key = vertex * 256 + part;
        let number = known.get(key);
        if (number === undefined) {
            number = from.push(vertex) - 1;
            for (let axis = 0; axis < 3; axis++) {
                places.push(Math.round((shape.get(vertex, axis) - origins[part * 3 + axis]) / POSITION_STEP));
            }
            const { array } = shape.model.source.attributes.aTexel;
            texels.push(array[vertex * 2], array[vertex * 2 + 1]);
            partOf.push(part);
            sides.push(1);
            known.set(key, number);
        }
        return number;
    }
}
interface Corner {
    /** Along the wall and up, from the middle of the hole. */
    at: readonly number[];
    /** The corner of the model whose other values it has. */
    vertex: number;
    values: readonly number[];
}
/** Notes how a hole sees a corner. @returns World units that it is before the front of the wall */
function measure({ x, y, z, nx, nz, depth }: Hole, atX: number, atY: number, atZ: number, corner: number): number {
    const dx = atX - x, dz = atZ - z;
    across[corner] = dx * nz - dz * nx;
    up[corner] = atY - y;
    // Counted from its front, not from the pane.
    return out[corner] = dx * nx + dz * nz - depth;
}
/** The box around the corners that were measured last. */
function frame(count: number): Readonly<typeof box> {
    box.left = box.low = box.far = Infinity;
    box.right = box.high = box.near = -Infinity;
    for (let i = 0; i < count; i++) {
        box.left = Math.min(box.left, across[i]);
        box.right = Math.max(box.right, across[i]);
        box.low = Math.min(box.low, up[i]);
        box.high = Math.max(box.high, up[i]);
        box.near = Math.max(box.near, out[i]);
        box.far = Math.min(box.far, out[i]);
    }
    return box;
}
/** Does a hole go through the piece of a wall whose corners it has just measured? */
function isCut({ width, height }: Hole, count = 3): boolean {
    const { left, right, low, high, near, far } = frame(count);
    return near < EDGE && far > -THICKNESS && left < width / 2 - EDGE && right > EDGE - width / 2 && low < height / 2 - EDGE && high > EDGE - height / 2;
}
/** Is a triangle anywhere near a hole? Sets how the hole sees its corners. */
function meets(shape: HouseShape, hole: Hole, a: number, b: number, c: number): boolean {
    const { width, height, depth } = hole;
    const wall = Math.max(0, depth) + LEAF_REACH + 1, behind = Math.max(0, -depth) + THICKNESS + 2;
    let before = 0, after = 0, right = 0, left = 0, above = 0, below = 0;
    for (let i = 0; i < 3; i++) {
        const vertex = i === 0 ? a : i === 1 ? b : c, way = measure(hole, shape.get(vertex, 0), shape.get(vertex, 1), shape.get(vertex, 2), i) + depth;
        before += way > wall ? 1 : 0;
        after += way < -behind ? 1 : 0;
        right += across[i] > width / 2 ? 1 : 0;
        left += across[i] < -width / 2 ? 1 : 0;
        above += up[i] > height / 2 ? 1 : 0;
        below += up[i] < -height / 2 ? 1 : 0;
    }
    return before < 3 && after < 3 && right < 3 && left < 3 && above < 3 && below < 3;
}
/** How much a triangle looks the same way as a hole, 1 = just so. */
function facing(shape: HouseShape, { nx, nz }: Pick<Hole, 'nx' | 'nz'>, a: number, b: number, c: number): number {
    const ux = shape.get(b, 0) - shape.get(a, 0), uy = shape.get(b, 1) - shape.get(a, 1), uz = shape.get(b, 2) - shape.get(a, 2);
    const vx = shape.get(c, 0) - shape.get(a, 0), vy = shape.get(c, 1) - shape.get(a, 1), vz = shape.get(c, 2) - shape.get(a, 2);
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    return (fx * nx + fz * nz) / (Math.hypot(fx, fy, fz) || 1);
}
/** The part of a polygon for which `sign * at[axis]` is at least `edge`. */
function clip(polygon: readonly Corner[], axis: 0 | 1, sign: number, edge: number): Corner[] {
    const rest: Corner[] = [];
    for (let i = 0; i < polygon.length; i++) {
        const here = polygon[i], next = polygon[(i + 1) % polygon.length], a = here.at[axis] * sign - edge, b = next.at[axis] * sign - edge;
        if (a >= 0) {
            rest.push(here);
        }
        if (a >= 0 !== b >= 0) {
            // Always counted from the same end, so that both sides of an edge get the same corner.
            const share = a < 0 ? a / (a - b) : b / (b - a), [from, to] = a < 0 ? [here, next] : [next, here];
            rest.push({ vertex: here.vertex, at: mixAll(from.at, to.at, share), values: mixAll(from.values, to.values, share) });
        }
    }
    return rest;
}
function mixAll(from: readonly number[], to: readonly number[], share: number): number[] {
    return from.map((value, i) => value + (to[i] - value) * share);
}
/** Area of a polygon as the hole sees it. */
function size(polygon: readonly Corner[]): number {
    let sum = 0;
    for (let i = 2; i < polygon.length; i++) {
        const [ax, ay] = polygon[0].at, [bx, by] = polygon[i - 1].at, [cx, cy] = polygon[i].at;
        sum += Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2;
    }
    return sum;
}
