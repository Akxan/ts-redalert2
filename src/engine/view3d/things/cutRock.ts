import { type Corner, CornerList, joinCorners, NORMAL, SWAY, TEXEL } from '@/engine/vfx/core/pieces/CornerList';
import { findPivots } from '@/engine/vfx/core/pieces/PieceShape';
import { markPiece, Surface } from '@/engine/vfx/wreck/skin/SkinModel';
import { Coat, createStone, cutStone, type Stone, weighStone } from '@/engine/vfx/breach/fall/Stone';
import type { LoadedModel } from '../model/ModelLibrary';
import { MaterialKind, POSITION_STEP, Surface as Fabric, SURFACE_SHIFT } from '../model/ModelPack';
import { hash } from './hash';
type Vector = readonly [x: number, y: number, z: number];
/** What a boulder falls into. Lengths in world units, in the space of its model. */
export interface RockPiece {
    /** The edge on the ground around which it leans over. */
    readonly foot: Vector;
    /** Way along the ground out of the boulder, of length 1. Pebbles beside it have none. */
    readonly outX: number;
    readonly outZ: number;
    /** A stone without hollows that is about as large, its broken sides are `Coat.Fresh`. */
    readonly body: Stone;
    readonly volume: number;
}
export interface SplitRock {
    /** Every piece is a part of it, with the number that it has in `pieces`. At rest it looks like the whole boulder with fissures. */
    readonly model: LoadedModel;
    readonly pieces: readonly RockPiece[];
    /** First colour of the ramp that most of it is painted with. */
    readonly ramp: number;
}
/** Lumps of a boulder that reach so far are split once or twice, in world units. */
const SPLIT_ONCE = 74, SPLIT_TWICE = 130;
/** What has fewer triangles is a pebble. */
const PEBBLE = 20;
/** The bumps in the middle of a broken side, as a share of its size, and where they are on the way to its middle. */
const BUMP = 0.17, INNER = 0.52;
/** Half the width of a fissure where it is widest, in world units, how far it lies above the rock, and between two places where it can be wide or narrow. */
const FISSURE = 5.4, ABOVE = 0.7, FISSURE_STEP = 9;
/** Share of the edges of a fissure where another one begins, and how long they have to be. */
const BRANCHES = 0.42, BRANCH_FROM = 9;
/** Tones of a ramp: of the deepest fissures, and of broken rock. */
const DARKEST = 0, FRESH = [4, 5, 6] as const;
const RAMP = 8;
const FRESH_KIND = MaterialKind.Masonry | Fabric.Stone << SURFACE_SHIFT;
/** Closer than that to a plane is on it. */
const ON_PLANE = 0.01;
interface Plane {
    readonly normal: Vector;
    readonly distance: number;
}
interface Face {
    readonly corners: readonly Corner[];
    readonly kind: number;
}
interface Lump {
    faces: Face[];
    /** Where it was split, with the normal out of what is left. */
    readonly cuts: Plane[];
    readonly isPebble: boolean;
}
/** Paint of a texel anywhere in the picture of the model. */
type Paints = Record<'dark', readonly [number, number]> & { fresh: readonly (readonly [number, number])[]; ramp: number };
const known = new WeakMap<LoadedModel, Map<number, SplitRock>>();
/**
 * Splits a boulder along fissures that go right through it. It is done at once and only the first time.
 * @param sort Boulders of the same model with different numbers split differently
 */
export function cutRock(model: LoadedModel, sort = 0): SplitRock {
    let sorts = known.get(model);
    if (!sorts) {
        known.set(model, (sorts = new Map()));
    }
    let rock = sorts.get(sort);
    if (!rock) {
        sorts.set(sort, (rock = cut(model, sort)));
    }
    return rock;
}
function cut(model: LoadedModel, sort: number): SplitRock {
    const { def, source, name } = model, paints = findPaints(model), pieces: RockPiece[] = [], lists: CornerList[] = [];
    for (const [number, whole] of findLumps(model).entries()) {
        const draw = (kind: number) => hash(number * 7 + sort * 101, name.length * 13 + name.charCodeAt(name.length - 1), kind);
        const { x0, x1, z0, z1 } = measure(whole.faces), reach = Math.max(x1 - x0, z1 - z0), list = () => new CornerList();
        const angle = Math.atan2(z1 - z0, x1 - x0) * (draw(0) < 0.5 ? 1 : -1) + (draw(1) - 0.5) * 0.8;
        let parts = [{ lump: whole, list: list() }];
        const splitAll = (index: number, turn: number, kind: number) => {
            const { lump, list: old } = parts[index], [near, far] = halve(lump, turn, draw, kind);
            if (near && far) {
                const other = list();
                paintBreak(near, far, old, other, paints, draw, kind);
                parts.splice(index, 1, { lump: near, list: old }, { lump: far, list: other });
            }
        };
        if (!whole.isPebble && reach > SPLIT_ONCE) {
            splitAll(0, angle, 10);
            if (reach > SPLIT_TWICE && parts.length > 1) {
                const [a, b] = parts.map(({ lump }) => spanOf(lump));
                splitAll(a > b ? 0 : 1, angle + Math.PI / 2 + (draw(2) - 0.5) * 0.7, 20);
            }
        }
        const middle = middleOf(whole.faces);
        for (const { lump, list: corners } of parts) {
            for (const { corners: face, kind } of lump.faces) {
                corners.add(face, kind, markPiece(Surface.Clean, 0));
            }
            pieces.push(describe(lump, middle));
            lists.push(corners);
        }
    }
    lists.forEach((list, part) => {
        const { foot } = pieces[part];
        for (let i = 0; i < list.count; i++) {
            list.marks[i * 4] = part;
            foot.forEach((value, axis) => (list.places[i * 3 + axis] -= value));
        }
    });
    const count = lists.reduce((sum, list) => sum + list.count, 0);
    return {
        model: {
            name: `${name}/${sort}`, source: joinCorners(source, lists), tops: Float32Array.from(lists, ({ top }) => top), clip: () => undefined, range: () => [0, count],
            def: { kind: def.kind, range: [0, count], bounds: def.bounds, parts: pieces.map(({ foot }, i) => ({ name: `piece${i}`, parent: -1, pivot: [...foot] })) },
        },
        pieces, ramp: paints.ramp,
    };
}
/** Triangles that hang together, the largest lumps first. */
export function findLumps({ def, source: { attributes, index }, range }: LoadedModel): Lump[] {
    const pivots = findPivots(def.parts), [first, count] = range('', 'detail'), { position, aPart, aNormal, aTexel } = attributes;
    const leaders = new Map<string, string>(), faces: (Face & { key: string })[] = [];
    const find = (key: string): string => {
        let leader = key;
        while (leaders.get(leader) !== leader) {
            leader = leaders.get(leader)!;
        }
        return leader;
    };
    for (let i = first; i < first + count; i += 3) {
        const corners = [0, 1, 2].map((k): Corner => {
            const vertex = index.array[i + k], part = aPart.array[vertex * 4] * 3;
            return [
                ...[0, 1, 2].map((axis) => position.array[vertex * 4 + axis] * POSITION_STEP + pivots[part + axis]), ...[0, 1, 2].map((axis) => aNormal.array[vertex * 4 + axis]),
                aTexel.array[vertex * 2], aTexel.array[vertex * 2 + 1], aPart.array[vertex * 4 + SWAY - TEXEL],
            ];
        });
        const keys = corners.map(([x, y, z]) => `${Math.round(x)},${Math.round(y)},${Math.round(z)}`);
        keys.forEach((key) => leaders.has(key) || leaders.set(key, key));
        leaders.set(find(keys[1]), find(keys[0]));
        leaders.set(find(keys[2]), find(keys[0]));
        faces.push({ corners, kind: aPart.array[index.array[i] * 4 + 1], key: keys[0] });
    }
    const lumps = new Map<string, Face[]>();
    for (const { key, ...face } of faces) {
        const leader = find(key), lump = lumps.get(leader);
        lump ? lump.push(face) : lumps.set(leader, [face]);
    }
    const sorted = [...lumps.values()].sort((a, b) => b.length - a.length);
    return sorted.map((own): Lump => ({ faces: own, cuts: [], isPebble: own.length < PEBBLE }));
}
/** Splits a lump along an almost upright plane through its middle. @returns What is behind the plane and what is in front of it */
export function halve({ faces, cuts, isPebble }: Lump, angle: number, draw: (kind: number) => number, kind: number): [Lump, Lump] | [undefined, undefined] {
    const lean = (draw(kind + 1) - 0.5) * 0.5, normal: Vector = [Math.cos(angle) * Math.cos(lean), Math.sin(lean), Math.sin(angle) * Math.cos(lean)];
    const [x, y, z] = middleOf(faces), reach = spanOf({ faces, cuts, isPebble }) * 0.1;
    const distance = normal[0] * x + normal[1] * y + normal[2] * z + (draw(kind + 2) - 0.5) * reach;
    const near = clipAll(faces, normal, distance), other: Vector = [-normal[0], -normal[1], -normal[2]], far = clipAll(faces, other, -distance);
    return near.length > 3 && far.length > 3
        ? [{ faces: near, cuts: [...cuts, { normal, distance }], isPebble }, { faces: far, cuts: [...cuts, { normal: other, distance: -distance }], isPebble }]
        : [undefined, undefined];
}
/** What of all faces lies behind a plane. */
function clipAll(faces: readonly Face[], normal: Vector, distance: number): Face[] {
    return faces.flatMap(({ corners, kind }): Face[] => {
        const rest: Corner[] = [];
        corners.forEach((a, i) => {
            const b = corners[(i + 1) % corners.length], isIn = above(a, normal, distance) <= 0;
            if (isIn) {
                rest.push(a);
            }
            if (isIn !== above(b, normal, distance) <= 0) {
                // The same numbers on both sides of the plane, or there would be gaps.
                const [low, high] = isIn ? [a, b] : [b, a], from = above(low, normal, distance), share = from / (from - above(high, normal, distance));
                rest.push(low.map((value, n) => value + (high[n] - value) * share));
            }
        });
        return rest.length > 2 ? [{ corners: rest, kind }] : [];
    });
}
const above = ([x, y, z]: Corner, [nx, ny, nz]: Vector, distance: number): number => x * nx + y * ny + z * nz - distance;
/** Closes both sides of a break with the same bumps, so that they fit together, and draws the fissure on the outside. */
function paintBreak(near: Lump, far: Lump, nearList: CornerList, farList: CornerList, { dark, fresh }: Paints, draw: (kind: number) => number, kind: number): void {
    const { normal, distance } = near.cuts[near.cuts.length - 1], mark = markPiece(Surface.Clean, 0), ring = findRing(near, normal, distance);
    if (ring.length < 3) {
        return;
    }
    const middle = [0, 1, 2].map((axis) => ring.reduce((sum, point) => sum + point[axis], 0) / ring.length), size = ring.reduce((sum, point) => sum + distanceOf(point, middle), 0) / ring.length;
    const lift = (point: readonly number[], bump: number) => point.map((value, axis) => value + normal[axis] * bump * size * BUMP);
    const inner = ring.map((point, i) => lift(point.map((value, axis) => middle[axis] + (value - middle[axis]) * (INNER + 0.24 * (draw(kind + 40 + i) - 0.5))), (draw(kind + 70 + i) - 0.5) * 2));
    const top = lift(middle, (draw(kind + 3) - 0.5) * 1.6);
    const paint = (number: number) => fresh[Math.floor(draw(kind + 100 + number) * fresh.length)];
    ring.forEach((point, i) => {
        const next = (i + 1) % ring.length, tones = [paint(i * 3), paint(i * 3 + 1), paint(i * 3 + 2)];
        [[point, ring[next], inner[next]], [point, inner[next], inner[i]], [inner[i], inner[next], top]].forEach((face, n) => {
            const corners = face.map(([x, y, z]): Corner => [x, y, z, 0, 0, 0, ...tones[n], 0]), looksOut = facing(face, normal) > 0;
            nearList.addFlat(looksOut ? corners : [...corners].reverse(), FRESH_KIND, mark);
            farList.addFlat(looksOut ? [...corners].reverse() : corners, FRESH_KIND, mark);
        });
    });
    // Uneven, and in most places too fine to be seen from afar.
    const widthAt = ([x, y, z]: Corner) => {
        const luck = hash(Math.round(x / 3), Math.round(z / 3) + Math.round(y / 3) * 31, kind);
        return FISSURE * (0.16 + 0.84 * luck * luck);
    };
    for (const [{ faces }, list, side] of [[near, nearList, -1], [far, farList, 1]] as const) {
        for (const { corners } of faces) {
            const edge = findEdge(corners, normal, distance);
            if (!edge) {
                continue;
            }
            const [a, b] = edge, n = normalOf(corners), along = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], length = Math.hypot(...along), away = unit(cross(n, along));
            const way = dot(away, normal) > 0 === side > 0 ? 1 : -1;
            const put = (face: readonly (readonly [point: readonly number[], out: number])[]) => {
                const quad = face.map(([point, out]): Corner => [...[0, 1, 2].map((axis) => point[axis] + n[axis] * ABOVE + away[axis] * way * out), ...n.map((value) => value * 127), ...dark, 0]);
                list.add(facing(quad, n) > 0 ? quad : quad.reverse(), FRESH_KIND, mark);
            };
            const steps = Math.max(1, Math.round(length / FISSURE_STEP)), at = (step: number) => a.map((value, axis) => value + (b[axis] - value) * step / steps);
            for (let i = 0; i < steps; i++) {
                const from = at(i), to = at(i + 1);
                put([[from, 0], [to, 0], [to, widthAt(to)], [from, widthAt(from)]]);
            }
            // Now and then a finer one runs off into the rock.
            const tip = corners.find((corner) => !edge.includes(corner)), luck = hash(Math.round(a[0] + b[0]), Math.round(a[2] + b[2]) + Math.round(a[1]) * 31, kind + side);
            if (tip && length > BRANCH_FROM && luck < BRANCHES) {
                const middle = at(steps * (0.3 + luck)), share = 0.45 + luck, half = 1.6 / length;
                const end = tip.slice(0, NORMAL).map((value, axis) => middle[axis] + (value - middle[axis]) * Math.min(1, share));
                put([[middle.map((value, axis) => value - along[axis] * half), 0], [middle.map((value, axis) => value + along[axis] * half), 0], [end, 0]]);
            }
        }
    }
}
/** The corners around a break in order, each of them once. */
function findRing({ faces }: Lump, normal: Vector, distance: number): number[][] {
    const points: number[][] = [];
    for (const { corners } of faces) {
        for (const corner of findEdge(corners, normal, distance) ?? []) {
            if (!points.some((point) => distanceOf(point, corner) < 0.6)) {
                points.push(corner.slice(0, NORMAL));
            }
        }
    }
    const middle = [0, 1, 2].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / Math.max(1, points.length));
    const u = unit(cross([0, 1, 0], normal)), v = cross(normal, u);
    const angle = (point: readonly number[]) => Math.atan2(dot(point, v) - dot(middle, v), dot(point, u) - dot(middle, u));
    return points.sort((a, b) => angle(a) - angle(b));
}
/** The edge of a face that lies in a plane. */
function findEdge(corners: readonly Corner[], normal: Vector, distance: number): [Corner, Corner] | undefined {
    const on = corners.filter((corner) => Math.abs(above(corner, normal, distance)) < ON_PLANE);
    return on.length === 2 ? [on[0], on[1]] : undefined;
}
function describe({ faces, cuts, isPebble }: Lump, [x, , z]: Vector): RockPiece {
    const body = wrap(faces, cuts), { volume, x: ownX, z: ownZ } = weighStone(body), wayX = ownX - x, wayZ = ownZ - z, way = Math.hypot(wayX, wayZ);
    const isLoose = !isPebble && cuts.length > 0 && way > 1, outX = isLoose ? wayX / way : 0, outZ = isLoose ? wayZ / way : 0;
    // It turns around the outermost place where it touches the ground, a little inside of it.
    let reach = 0;
    for (const { corners } of faces) {
        for (const [px, py, pz] of corners) {
            reach = py < 14 ? Math.max(reach, (px - ownX) * outX + (pz - ownZ) * outZ) : reach;
        }
    }
    return { foot: [ownX + outX * reach * 0.72, 0, ownZ + outZ * reach * 0.72], outX, outZ, body, volume };
}
/** The smallest stone without hollows around all faces whose sides look into some directions. */
function wrap(faces: readonly Face[], cuts: readonly Plane[]): Stone {
    const { x0, x1, y0, y1, z0, z1 } = measure(faces);
    let stone = createStone({ x0, x1, y0: Math.max(y0, -6), y1, z0, z1 }, Array(6).fill(Coat.Old));
    const press = (nx: number, ny: number, nz: number) => {
        let most = -Infinity;
        for (const { corners } of faces) {
            for (const [x, y, z] of corners) {
                most = Math.max(most, x * nx + y * ny + z * nz);
            }
        }
        // A little into it: the corners of the boulder are not that sharp.
        stone = cutStone(stone, nx, ny, nz, most - 1.5, Coat.Old) ?? stone;
    };
    for (let i = 0; i < 8; i++) {
        const angle = (i + 0.5) * Math.PI / 4;
        press(Math.cos(angle), 0, Math.sin(angle));
        press(Math.cos(angle) * 0.76, 0.65, Math.sin(angle) * 0.76);
    }
    for (const { normal: [nx, ny, nz], distance } of cuts) {
        stone = cutStone(stone, nx, ny, nz, distance, Coat.Fresh) ?? stone;
    }
    return stone;
}
/** Looks for the ramp that most of a boulder has, and for places of its picture with the tones that are needed. */
function findPaints({ source: { attributes: { aTexel }, index, finest, pack }, range }: LoadedModel): Paints {
    // The picture itself lies on the graphics card alone by now, and may be a smaller one than the texels are counted in.
    const { data, width } = finest!, share = width / pack.index.atlas[0], [first, count] = range('', 'detail'), places = new Map<number, readonly [number, number]>(), sums = new Map<number, number>();
    for (let i = first; i < first + count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => [aTexel.array[index.array[i + k] * 2], aTexel.array[index.array[i + k] * 2 + 1]]);
        for (let u = 0.08; u < 1; u += 0.12) {
            for (let v = 0.08; u + v < 1; v += 0.12) {
                const x = Math.floor(a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v), y = Math.floor(a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v), color = data[(Math.floor(y * share) * width + Math.floor(x * share)) * 2];
                const ramp = Math.floor(color / RAMP) * RAMP;
                places.has(color) || places.set(color, [x + 0.5, y + 0.5]);
                sums.set(ramp, (sums.get(ramp) ?? 0) + 1);
            }
        }
    }
    const [ramp] = [...sums].reduce((best, next) => (next[1] > best[1] ? next : best), [0, 0]);
    // The nearest tone that there is.
    const find = (tone: number) => [...places].reduce((best, next) => (rate(next[0], tone) < rate(best[0], tone) ? next : best))[1];
    const rate = (color: number, tone: number) => Math.abs(color - ramp - tone) + (color < ramp || color >= ramp + RAMP ? 100 : 0);
    return { ramp, dark: find(DARKEST), fresh: FRESH.map(find) };
}
interface Bounds {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    z0: number;
    z1: number;
}
function measure(faces: readonly Face[]): Bounds {
    const bounds: Bounds = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
    for (const { corners } of faces) {
        for (const [x, y, z] of corners) {
            bounds.x0 = Math.min(bounds.x0, x);
            bounds.x1 = Math.max(bounds.x1, x);
            bounds.y0 = Math.min(bounds.y0, y);
            bounds.y1 = Math.max(bounds.y1, y);
            bounds.z0 = Math.min(bounds.z0, z);
            bounds.z1 = Math.max(bounds.z1, z);
        }
    }
    return bounds;
}
function middleOf(faces: readonly Face[]): Vector {
    const { x0, x1, y0, y1, z0, z1 } = measure(faces);
    return [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
}
/** Longest way along the ground. */
function spanOf({ faces }: Lump): number {
    const { x0, x1, z0, z1 } = measure(faces);
    return Math.max(x1 - x0, z1 - z0);
}
const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: readonly number[], b: readonly number[]): number[] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const distanceOf = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function unit(a: readonly number[]): number[] {
    const length = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / length, a[1] / length, a[2] / length];
}
function normalOf([a, b, c]: readonly (readonly number[])[]): number[] {
    return unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
}
const facing = (face: readonly (readonly number[])[], normal: readonly number[]): number => dot(normalOf(face), normal);
