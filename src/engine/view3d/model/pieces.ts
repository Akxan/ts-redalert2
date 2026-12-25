import { findRange, POSITION_STEP, type Levels, type ModelDef, type Range, type Vector } from './ModelPack';
import type { PackData } from './readPack';
/** Triangles that hang together by their corners. Places are in steps of a stored position, from the joint of the part it belongs to. */
export interface Piece {
    readonly vertices: ReadonlySet<number>;
    readonly triangles: number;
    readonly low: Vector;
    readonly high: Vector;
}
/** Vertices of a pack are numbered in two bytes as long as there are not more than that. */
const SHORT_NUMBERS = 65536;
/** Of the numbers that a stored position can have. */
const WHOLE = 65536;
const HALF = 32768;
/**
 * Makes pieces of models parts of their own, so that they can move. Models of a pack share vertices, so those of a piece are copied.
 * Find all pieces of a model before the first one is hung up, and `finish()` when all models are done.
 */
export class PieceCutter {
    /** By new vertex: which one it is a copy of, its part, and the joint that it is seen from. */
    private readonly copies: { from: number; part: number; joint: readonly number[] }[] = [];
    constructor(readonly pack: PackData) { }
    /** All pieces of one part of a model. */
    find(def: ModelDef, number: number): Piece[] {
        const { position, part, indices } = this.pack, [first, count] = findRange(def, '', 'detail');
        const owner = new Map<number, number>(), corners = new Map<number, number[]>();
        // Sixteen bits for each axis.
        const keyOf = (vertex: number) => ((position[vertex * 4] + HALF) * WHOLE + position[vertex * 4 + 1] + HALF) * WHOLE + position[vertex * 4 + 2] + HALF;
        const find = (key: number): number => {
            let root = key;
            for (let next = owner.get(root); next !== undefined && next !== root; next = owner.get(root)) {
                root = next;
            }
            owner.set(key, root);
            return root;
        };
        const own: number[] = [];
        for (let i = first; i < first + count; i += 3) {
            if (part[indices[i] * 4] === number) {
                const root = find(keyOf(indices[i]));
                owner.set(find(keyOf(indices[i + 1])), root);
                owner.set(find(keyOf(indices[i + 2])), root);
                own.push(indices[i], indices[i + 1], indices[i + 2]);
            }
        }
        for (const vertex of own) {
            const root = find(keyOf(vertex)), list = corners.get(root);
            list ? list.push(vertex) : corners.set(root, [vertex]);
        }
        return [...corners.values()].map((list) => ({ vertices: new Set(list), triangles: list.length / 3, ...measure(position, list) }));
    }
    /**
     * Hangs vertices of a model on a joint of their own.
     * @param joint Around which they turn, in steps from the joint of the part they were on
     * @returns Number of the new part
     */
    hang(def: ModelDef, vertices: Iterable<number>, name: string, joint: readonly number[], parent: number): number {
        const { copies, pack: { indices, index } } = this, number = def.parts.length, place = joint.map(Math.round), changed = new Map<number, number>();
        for (const vertex of vertices) {
            changed.set(vertex, index.vertices + copies.length);
            copies.push({ from: vertex, part: number, joint: place });
        }
        if (indices instanceof Uint16Array && index.vertices + copies.length > SHORT_NUMBERS) {
            this.pack.indices = Uint32Array.from(indices);
        }
        const { indices: list } = this.pack;
        for (const [first, count] of listRanges(def)) {
            for (let i = first; i < first + count; i++) {
                list[i] = changed.get(list[i]) ?? list[i];
            }
        }
        def.parts = [...def.parts, { name, parent, pivot: place.map((at) => at * POSITION_STEP) as Vector }];
        return number;
    }
    finish(): void {
        const { pack, copies } = this, { index: { vertices: count } } = pack;
        if (!copies.length) {
            return;
        }
        const position = pack.position = lengthen(pack.position, copies.length * 4), part = pack.part = lengthen(pack.part, copies.length * 4);
        const normal = pack.normal = lengthen(pack.normal, copies.length * 4), texel = pack.texel = lengthen(pack.texel, copies.length * 2);
        copies.forEach(({ from, part: number, joint }, i) => {
            const to = count + i;
            for (const [list, size] of [[position, 4], [part, 4], [normal, 4], [texel, 2]] as const) {
                list.copyWithin(to * size, from * size, (from + 1) * size);
            }
            for (let axis = 0; axis < 3; axis++) {
                position[to * 4 + axis] -= joint[axis];
            }
            part[to * 4] = number;
        });
        pack.index.vertices = count + copies.length;
        copies.length = 0;
    }
}
/** Is this place in the middle of the piece? */
export function isAround({ low, high }: Piece, place: readonly number[]): boolean {
    return place.every((at, axis) => at >= low[axis] && at <= high[axis]);
}
/** All triangles of a model, in whatever state and from however near. None of them twice. */
function listRanges({ range, levels, states }: ModelDef): Range[] {
    const all = [range, ...[levels, ...Object.values(states ?? {})].flatMap((list?: Range | Levels) => !list ? [] : Array.isArray(list) ? [list] : [list.core, list.detail, ...list.fine ? [list.fine] : []])];
    // What was changed already has numbers that nobody else changes, so an overlap does no harm.
    return all.filter(([first, count], i) => !all.some(([other, more], j) => j < i && other <= first && other + more >= first + count));
}
function measure(position: Int16Array, vertices: readonly number[]): { low: Vector; high: Vector } {
    const low: Vector = [Infinity, Infinity, Infinity], high: Vector = [-Infinity, -Infinity, -Infinity];
    for (const vertex of vertices) {
        for (let axis = 0; axis < 3; axis++) {
            low[axis] = Math.min(low[axis], position[vertex * 4 + axis]);
            high[axis] = Math.max(high[axis], position[vertex * 4 + axis]);
        }
    }
    return { low, high };
}
function lengthen<T extends Int16Array | Uint8Array | Int8Array | Uint16Array>(list: T, more: number): T {
    const longer = new (list.constructor as new (length: number) => T)(list.length + more);
    longer.set(list);
    return longer;
}
