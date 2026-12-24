import { VfxRandom } from '../../core/VfxRandom';
import { type Block, createBox, cross, dot, type Face, move, type Point, split, StoneFace, turn, unit } from './splitStone';
/** What a shape is used for, from the largest pieces of a cliff to a handful of pebbles. */
export enum StoneSort {
    /** 1.5 to 3 metres. */
    Block = 0,
    /** Broken along two layers that were close to each other. */
    Slab = 1,
    /** 30 to 90 centimetres. */
    Rock = 2,
    /** Many small ones that lie together. */
    Heap = 3,
    /** Turf with its roots and the earth below it. */
    Sod = 4,
    /** A tree that came down, a plank and a piece of a road. */
    Trunk = 5,
    Plank = 6,
    Paving = 7
}
/** One broken stone. Its longest half is about 1, its middle lies in the origin, its layers lie flat. */
export interface StoneShape {
    readonly sort: StoneSort;
    /** Three numbers for every corner of every triangle. */
    readonly positions: Float32Array;
    readonly normals: Float32Array;
    /** Kind of the face, see `StoneFace`, and a number 0..1 that is another one for every face. */
    readonly faces: Float32Array;
    /** Every corner once, to find out how it lies. */
    readonly corners: Float32Array;
    readonly triangles: number;
}
/** How a block has broken out of the rock. All lengths are halves, compared with the longest one. */
interface Breakage {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Layers that broke off at different places. */
    readonly layers?: number;
    /** How far the layers stand out over each other. */
    readonly ledge?: number;
    /** Planes right through it that no layer has given. */
    readonly fractures?: number;
    /** Corners that broke off when it hit the ground. */
    readonly chips?: number;
    /** Sides that were the outside of the cliff before. */
    readonly old?: number;
    /** Its two halves have moved apart by this. */
    readonly gap?: number;
}
const supportOf = (block: Block, normal: Point): number => block.reduce((most, { points }) => points.reduce((m, point) => Math.max(m, dot(point, normal)), most), -Infinity);
const aside = (angle: number, lift = 0): Point => [Math.cos(angle) * Math.cos(lift), Math.sin(lift), Math.sin(angle) * Math.cos(lift)];
/** Cuts something off that reaches further out than a share of its room. */
function trim(block: Block, normal: Point, share: number, kind = StoneFace.Break): Block {
    return split(block, normal, supportOf(block, normal) * share, kind);
}
function chip(block: Block, random: VfxRandom, size: number): Block {
    const { points } = random.pick(block), corner = random.pick(points);
    const normal = unit([corner[0] + random.spread(0.35), corner[1] + random.spread(0.35), corner[2] + random.spread(0.35)]);
    return split(block, normal, dot(corner, normal) - size * random.range(0.5, 1.4), StoneFace.Break);
}
function breakBlock(random: VfxRandom, { x, y, z, layers = 1, ledge = 0.16, fractures = 1, chips = 2, old = 0, gap = 0 }: Breakage): Block[] {
    let block = createBox(x, y, z);
    // Joints run more or less upright through the layers, never quite square to each other.
    const twist = random.spread(0.2);
    for (let side = 0; side < 4; side++) {
        block = trim(block, aside(side * Math.PI / 2 + twist + random.spread(0.22), random.spread(0.2)), random.range(0.84, 0.97), side < old ? StoneFace.Old : StoneFace.Break);
    }
    for (let i = 0; i < fractures; i++) {
        const lift = random.sign() * random.range(0.35, 1);
        block = trim(block, aside(random.range(0, Math.PI * 2), lift), random.range(0.52, 0.8));
    }
    const parts: Block[] = [];
    let floor = -y;
    for (let i = 0; i < layers; i++) {
        const roof = i === layers - 1 ? y : floor + (2 * y / layers) * random.range(0.72, 1.28);
        const tilt: Point = unit([random.spread(0.05), 1, random.spread(0.05)]);
        let part = i ? split(block, [0, -1, 0], -floor, StoneFace.Layer) : block;
        part = i < layers - 1 ? split(part, tilt, roof, StoneFace.Layer) : part;
        if (layers > 1) {
            const cuts = random.int(2, 3), first = random.range(0, Math.PI * 2);
            for (let n = 0; n < cuts && part.length; n++) {
                part = trim(part, aside(first + n * 2 * Math.PI / cuts + random.spread(0.5), random.spread(0.25)), 1 - ledge * random.range(0.35, 1.6));
            }
        }
        for (let n = 0; n < chips && part.length; n++) {
            part = chip(part, random, 0.13);
        }
        if (part.length > 3) {
            parts.push(part);
        }
        floor = roof;
    }
    if (!gap) {
        return parts;
    }
    // One fissure through all layers, the halves lean away from each other.
    const across = aside(random.spread(0.5), random.spread(0.25)), back = across.map((value) => -value) as unknown as Point;
    return parts.flatMap((part) => [
        turn(move(split(part, across, -gap * 0.5, StoneFace.Break), back.map((value) => value * gap * 0.3) as unknown as Point), [0, 0, 1], gap * 0.35),
        turn(move(split(part, back, -gap * 0.5, StoneFace.Break), across.map((value) => value * gap * 0.3) as unknown as Point), [0, 0, 1], -gap * 0.5),
    ]).filter((part) => part.length > 3);
}
/** Pieces the size of fists and heads as they lie on the ground: nobody ever sees the lower side of them. */
function scatter(random: VfxRandom, count: number, flat: number): Block[] {
    const parts: Block[] = [];
    for (let i = 0; i < count; i++) {
        const far = Math.sqrt((i + 0.35) / count), angle = i * 2.4 + random.spread(0.7), size = random.range(0.1, 0.2) * (1.35 - 0.6 * far);
        let part = createBox(size * random.range(0.75, 1.25), size * random.range(0.45, 0.9), size * random.range(0.6, 1));
        for (let n = 0; n < 2; n++) {
            part = trim(part, aside(random.range(0, Math.PI * 2), random.range(0, 0.9)), random.range(0.5, 0.82));
        }
        part = turn(turn(part, [0, 1, 0], random.range(0, Math.PI * 2)), unit([random.spread(1), 0, random.spread(1)]), random.range(0, 0.7));
        const lift = supportOf(part, [0, -1, 0]) * random.range(0.35, 0.8);
        parts.push(move(part, [Math.cos(angle) * far * 0.86, lift - flat, Math.sin(angle) * far * 0.86]).filter(({ normal }) => normal[1] > -0.2));
    }
    return parts;
}
/** A root or a branch: three sides that run together in a point. */
function spike(from: Point, to: Point, thick: number, kind: StoneFace): Block {
    const way = unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
    const right = unit(cross(Math.abs(way[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], way)), up = cross(way, right);
    const ring = [0, 1, 2].map((i): Point => {
        const a = i * 2 * Math.PI / 3, side = Math.cos(a) * thick, rise = Math.sin(a) * thick;
        return [0, 1, 2].map((axis) => from[axis] + right[axis] * side + up[axis] * rise) as unknown as Point;
    });
    return ring.map((point, i): Face => {
        const next = ring[(i + 1) % 3], a: Point = [next[0] - point[0], next[1] - point[1], next[2] - point[2]];
        const b: Point = [to[0] - point[0], to[1] - point[1], to[2] - point[2]];
        return { points: [point, next, to], normal: unit(cross(a, b)), kind };
    });
}
/** A lump of meadow that slid over the edge, bent over the stones below it. */
function breakSod(random: VfxRandom, x: number, z: number): Block[] {
    let mat = createBox(x, 0.17, z, StoneFace.Skin, StoneFace.Turf);
    for (let i = 0; i < 6; i++) {
        mat = trim(mat, aside(i * Math.PI / 3 + random.spread(0.4), random.range(-0.5, -0.15)), random.range(0.72, 0.95), StoneFace.Skin);
    }
    const bend = random.spread(0.25), left = split(mat, aside(bend), 0.05, StoneFace.Skin), right = split(mat, aside(bend + Math.PI), 0.05, StoneFace.Skin);
    const parts = [turn(left, [0, 0, 1], random.range(0.12, 0.34)), turn(right, [0, 0, 1], -random.range(0.08, 0.26))];
    for (let i = 0; i < 6; i++) {
        const angle = random.range(0, Math.PI * 2), from: Point = [Math.cos(angle) * x * 0.7, -0.1, Math.sin(angle) * z * 0.7];
        const reach = random.range(1.2, 1.55);
        parts.push(spike(from, [from[0] * reach, random.range(-0.34, 0.02), from[2] * reach], 0.028, StoneFace.Core));
    }
    return parts;
}
/** The lower half of a tree with the plate of its roots, broken off above. */
function breakTrunk(random: VfxRandom, thick: number): Block[] {
    let stem = createBox(0.92, thick, thick, StoneFace.Core, StoneFace.Skin);
    for (let i = 0; i < 7; i++) {
        const a = i * 2 * Math.PI / 7;
        stem = split(stem, unit([0.045, Math.cos(a), Math.sin(a)]), thick * 0.88, StoneFace.Skin);
    }
    // Where it broke it is splintered.
    stem = split(split(stem, unit([1, 0.7, 0.35]), 0.62, StoneFace.Core), unit([1, -0.5, -0.6]), 0.64, StoneFace.Core);
    let plate = move(createBox(0.13, 0.36, 0.34, StoneFace.Skin, StoneFace.Skin), [-0.82, 0.02, 0]);
    for (let i = 0; i < 7; i++) {
        const a = i * 2 * Math.PI / 7 + random.spread(0.2);
        plate = split(plate, unit([random.spread(0.35), Math.cos(a), Math.sin(a)]), 0.3 * random.range(0.8, 1.1), StoneFace.Skin);
    }
    const parts = [stem, plate];
    for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + random.spread(0.3), out = random.range(0.42, 0.62);
        parts.push(spike([-0.82, Math.cos(a) * 0.2, Math.sin(a) * 0.2], [-0.9 - random.range(0, 0.16), Math.cos(a) * out, Math.sin(a) * out], 0.045, StoneFace.Skin));
    }
    for (let i = 0; i < 3; i++) {
        const a = random.range(-1.2, 1.2), at = random.range(-0.2, 0.55);
        parts.push(spike([at, Math.cos(a) * thick * 0.6, Math.sin(a) * thick * 0.6], [at + 0.2, Math.cos(a) * random.range(0.3, 0.44), Math.sin(a) * 0.4], thick * 0.36, StoneFace.Skin));
    }
    return parts;
}
function breakPlanks(random: VfxRandom): Block[] {
    const rail = (z: number, tilt: number, length: number) => {
        const board = split(createBox(length, 0.035, 0.075, StoneFace.Skin, StoneFace.Skin), unit([1, random.spread(0.4), random.spread(0.8)]), length * 0.82, StoneFace.Core);
        return move(turn(board, [0, 1, 0], tilt), [random.spread(0.15), 0, z]);
    };
    return [rail(-0.16, random.spread(0.25), 0.95), rail(0.14, random.spread(0.25), 0.8), move(turn(createBox(0.055, 0.055, 0.44, StoneFace.Skin, StoneFace.Skin), [0, 1, 0], random.spread(0.3)), [0.2, 0.07, 0])];
}
function breakPaving(random: VfxRandom): Block[] {
    let slab = createBox(1, 0.1, 0.8, StoneFace.Break, StoneFace.Skin);
    for (let i = 0; i < 6; i++) {
        slab = trim(slab, aside(i * Math.PI / 3 + random.spread(0.5), random.spread(0.3)), random.range(0.7, 0.98));
    }
    return [slab];
}
function toShape(sort: StoneSort, parts: readonly Block[], random: VfxRandom, keepsPlace = false): StoneShape {
    const points = parts.flatMap((part) => part.flatMap((face) => face.points));
    const reach = [0, 1, 2].map((axis) => [Math.min(...points.map((point) => point[axis])), Math.max(...points.map((point) => point[axis]))]);
    const middle = reach.map(([from, to], axis) => keepsPlace && axis === 1 ? 0 : (from + to) / 2);
    const size = Math.max(...points.map((point) => Math.hypot(point[0] - middle[0], point[2] - middle[2])));
    const positions: number[] = [], normals: number[] = [], faces: number[] = [], corners = new Map<string, Point>();
    for (const { points: ring, normal, kind } of parts.flat()) {
        const own = random.next(), placed = ring.map((point) => point.map((value, axis) => (value - middle[axis]) / size) as unknown as Point);
        placed.forEach((point) => corners.set(point.map((value) => value.toFixed(3)).join(), point));
        for (let i = 2; i < placed.length; i++) {
            for (const point of [placed[0], placed[i - 1], placed[i]]) {
                positions.push(...point);
                normals.push(...normal);
                faces.push(kind, own);
            }
        }
    }
    return {
        sort, positions: new Float32Array(positions), normals: new Float32Array(normals), faces: new Float32Array(faces),
        corners: new Float32Array([...corners.values()].flat()), triangles: positions.length / 9,
    };
}
/** Every block of a cliff has broken in its own way. Thirteen of them with their layers, then what is smaller, then what stood on the edge. */
const BLOCKS: readonly Breakage[] = [
    { x: 1, y: 0.66, z: 0.8, layers: 3, fractures: 1, chips: 2, old: 1 },
    { x: 1, y: 0.58, z: 0.72, layers: 2, fractures: 2, chips: 3 },
    { x: 0.8, y: 0.86, z: 0.74, layers: 4, fractures: 1, chips: 1, ledge: 0.2, old: 1 },
    { x: 1, y: 0.52, z: 0.66, layers: 2, fractures: 1, chips: 2, gap: 0.16 },
    { x: 0.94, y: 0.74, z: 0.7, layers: 2, fractures: 3, chips: 2 },
    { x: 1, y: 0.44, z: 0.86, layers: 3, fractures: 1, chips: 1, ledge: 0.24, old: 2 },
    { x: 1, y: 0.62, z: 0.58, layers: 1, fractures: 3, chips: 5 },
];
const SLABS: readonly Breakage[] = [
    { x: 1, y: 0.17, z: 0.78, layers: 1, fractures: 1, chips: 4 },
    { x: 1, y: 0.22, z: 0.6, layers: 2, fractures: 0, chips: 2, ledge: 0.26 },
    { x: 1, y: 0.13, z: 0.9, layers: 1, fractures: 2, chips: 3 },
];
const ROCKS: readonly Breakage[] = [
    { x: 1, y: 0.6, z: 0.74, fractures: 2, chips: 2 },
    { x: 1, y: 0.42, z: 0.8, fractures: 1, chips: 2 },
    { x: 0.9, y: 0.7, z: 0.7, fractures: 3, chips: 1 },
    { x: 1, y: 0.5, z: 0.55, layers: 2, fractures: 1, chips: 0, ledge: 0.3 },
];
let shapes: StoneShape[] | undefined;
/** All broken shapes, the same in every match. */
export function getStoneShapes(): readonly StoneShape[] {
    if (!shapes) {
        const random = new VfxRandom(7411);
        const list = (sort: StoneSort, breakages: readonly Breakage[]) => breakages.map((breakage) => toShape(sort, breakBlock(random, breakage), random));
        shapes = [
            ...list(StoneSort.Block, BLOCKS), ...list(StoneSort.Slab, SLABS), ...list(StoneSort.Rock, ROCKS),
            ...[13, 11, 9].map((count) => toShape(StoneSort.Heap, scatter(random, count, 0.05), random, true)),
            toShape(StoneSort.Sod, breakSod(random, 1, 0.66), random), toShape(StoneSort.Sod, breakSod(random, 0.9, 0.8), random),
            toShape(StoneSort.Trunk, breakTrunk(random, 0.12), random), toShape(StoneSort.Plank, breakPlanks(random), random),
            toShape(StoneSort.Paving, breakPaving(random), random),
        ];
    }
    return shapes;
}
/** Numbers of all shapes of one sort. */
export function listShapes(sort: StoneSort): readonly number[] {
    return getStoneShapes().flatMap((shape, index) => shape.sort === sort ? [index] : []);
}
