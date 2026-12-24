import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { MaterialKind } from "@/engine/view3d/model/ModelPack";
import { CornerList, joinCorners, SWAY, TEXEL, type Corner } from "../../core/pieces/CornerList";
import { findPivots } from "../../core/pieces/PieceShape";
import { cutTree, readCorner, type Trunk } from "./cutTree";
import { markPiece, Surface } from "./SkinModel";
/** A tree that was torn apart from its top down to its stump. Both halves keep the origin of the whole one. */
export interface SplitTree {
    /** One half and the stump. */
    readonly rest: LoadedModel;
    readonly torn: LoadedModel;
}
/** The tear ends so many world units above the place at which the trunk breaks, for that has to go through all of it. */
const SEAT = 2;
/** The inside of the trunk is looked at every so many world units. */
const SLICE = 15;
/** A place belongs to the trunk if it is not farther from its middle than so many times its half width. */
const REACH = 1.75;
/** World units that a trunk is wide at least. */
const THIN = 3;
/** Where the broken wood changes its depth, as shares of the width, and by how much of the half width it does. */
const COLUMNS = [0, 0.27, 0.6, 1] as const;
const ROUGH = 0.42;
/** Bark that is nearer to the tear than this share of the radius is burnt black. */
const SCORCHED = 0.75;
/** A crown is empty inside: its own leaves close it, turned over and as flat as this. */
const FOLD = 0.3;
/** What a plane does to a polygon. */
interface Clipped {
    front: Corner[];
    rear: Corner[];
    edge?: [Corner, Corner];
}
/** An edge of the tear: to the side and upwards from the foot of the trunk, twice, and what it is made of. */
interface Edge {
    readonly ends: readonly [number, number, number, number];
    readonly corner: Corner;
}
/** One look at the inside of the trunk. */
interface Slice {
    readonly y: number;
    readonly from: number;
    readonly to: number;
}
/** The trunk or one branch: a tree is built of tubes that stick in each other. */
interface Tube {
    readonly faces: (readonly Corner[])[];
    /** Middles of its lower end, of its upper end, and of all its corners. */
    readonly root: Spot;
    readonly tip: Spot;
    readonly middle: Spot;
}
type Spot = readonly [number, number, number];
/**
 * Tears a tree apart along its trunk, every branch stays with the half that it grows out of. Takes a few milliseconds.
 * @param dirX, dirZ Unit vector along the ground to the side of the half that keeps the stump, in the space of the model
 * @param x, z Of a group the tree is meant that is nearest to this
 * @returns Undefined for what has no trunk
 */
export function splitTree(model: LoadedModel, dirX: number, dirZ: number, x: number, z: number): SplitTree | undefined {
    const { breaksAt, trunks, height } = cutTree(model), nearestTo = (px: number, pz: number) => trunks.reduce((best, other) => (away(other, px, pz) < away(best, px, pz) ? other : best));
    if (!trunks.length || !breaksAt) {
        return undefined;
    }
    const trunk = nearestTo(x, z), level = breaksAt + SEAT, { def, source, source: { attributes, index } } = model, pivots = findPivots(def.parts), marks = attributes.aPart.array;
    const side = (corner: Corner) => (corner[0] - trunk.x) * dirX + (corner[2] - trunk.z) * dirZ, above = (corner: Corner) => corner[1] - level;
    /** The half to which something belongs that is not torn itself: 0 keeps the stump. */
    const halfOf = (place: Corner) => (side(place) > 0 ? 0 : 1);
    const halves = [new CornerList(), new CornerList()] as const, edges: Edge[] = [], wood: { corners: Corner[]; kind: number }[] = [], leaf = markPiece(Surface.Clean, 120);
    const [first, count] = model.range("", 'detail');
    for (let i = first; i < first + count; i += 3) {
        const corners = [0, 1, 2].map((k) => readCorner(attributes, pivots, index.array[i + k])), kind = marks[index.array[i] * 4 + 1];
        if (kind !== MaterialKind.None) {
            wood.push({ corners, kind });
            continue;
        }
        const own = nearestTo((corners[0][0] + corners[1][0] + corners[2][0]) / 3, (corners[0][2] + corners[1][2] + corners[2][2]) / 3);
        if (own !== trunk) {
            halves[halfOf([own.x, 0, own.z])].add(corners, kind, leaf);
            continue;
        }
        const { front, rear } = clip(corners, side);
        [front, rear].forEach((part, n) => {
            halves[n].add(part, kind, leaf);
            halves[n].add(part.map((corner) => fold(corner, side(corner), dirX, dirZ)).reverse(), kind, leaf);
        });
    }
    const kind = wood[0]?.kind ?? MaterialKind.Wood, tubes = findTubes(wood.map(({ corners }) => corners)), stem = findStem(tubes, trunk, level);
    const sorted = sortTubes(tubes, stem, (tube) => {
        const own = nearestTo(tube.root[0], tube.root[2]);
        return own === trunk && tube.root[1] > level * 0.5 ? undefined : halfOf([own.x, 0, own.z]);
    }, side, trunk.radius);
    for (const tube of tubes) {
        const half = sorted.get(tube)!;
        tube.faces.forEach((corners, i) => {
            const { front: high, rear: low } = clip(corners, above);
            halves[0].add(low, kind, markPiece(Surface.Clean, 0));
            if (tube !== stem) {
                halves[half].add(high, kind, markPiece(Surface.Clean, 60 * luck(i)));
                return;
            }
            const { front, rear, edge } = clip(high, side), isScorched = Math.abs(side(corners[0]) + side(corners[1]) + side(corners[2])) / 3 < trunk.radius * SCORCHED;
            [front, rear].forEach((part, n) => halves[n].add(part, kind, isScorched ? markPiece(Surface.Charred, 90 + 90 * luck(i)) : markPiece(Surface.Clean, 60 * luck(i))));
            if (edge) {
                const [a, b] = edge, along = (corner: Corner) => (corner[2] - trunk.z) * dirX - (corner[0] - trunk.x) * dirZ;
                edges.push({ ends: [along(a), a[1], along(b), b[1]], corner: a });
            }
        });
    }
    closeTrunk(findCore(edges, trunk.radius, level, height), edges[0]?.corner, trunk, dirX, dirZ, halves);
    const [rest, torn] = halves.map((list): LoadedModel => ({
        name: model.name, source: joinCorners(source, [list]), tops: Float32Array.of(height), clip: () => undefined, range: () => [0, list.count],
        def: { kind: def.kind, range: [0, list.count], bounds: def.bounds, parts: [{ name: "body", parent: -1, pivot: [0, 0, 0] }] },
    }));
    return { rest, torn };
}
function away(trunk: Trunk, x: number, z: number): number {
    return Math.hypot(trunk.x - x, trunk.z - z);
}
/** Triangles that share corners belong together. The lowest tubes come first. */
function findTubes(faces: readonly (readonly Corner[])[]): Tube[] {
    const numbers = new Map<string, number>(), parent: number[] = [];
    const find = (a: number): number => {
        while (parent[a] !== a) {
            a = parent[a] = parent[parent[a]];
        }
        return a;
    };
    const ids = faces.map((corners) => corners.map(([x, y, z]) => {
        const key = `${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`, id = numbers.get(key) ?? parent.push(parent.length) - 1;
        numbers.set(key, id);
        return id;
    }));
    ids.forEach(([a, b, c]) => {
        parent[find(b)] = find(a);
        parent[find(c)] = find(a);
    });
    const groups = new Map<number, (readonly Corner[])[]>();
    faces.forEach((corners, i) => {
        const id = find(ids[i][0]), group = groups.get(id);
        group ? group.push(corners) : groups.set(id, [corners]);
    });
    return [...groups.values()].map((own): Tube => {
        const corners = own.flat(), low = corners.reduce((least, corner) => Math.min(least, corner[1]), Infinity), high = corners.reduce((most, corner) => Math.max(most, corner[1]), -Infinity);
        return { faces: own, root: findMiddle(corners.filter((corner) => corner[1] < low + 3)), tip: findMiddle(corners.filter((corner) => corner[1] > high - 3)), middle: findMiddle(corners) };
    }).sort((a, b) => a.root[1] - b.root[1]);
}
function findMiddle(corners: readonly Corner[]): Spot {
    return [0, 1, 2].map((axis) => corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length) as [number, number, number];
}
/** The trunk itself goes through the place where the tear ends. */
function findStem(tubes: readonly Tube[], trunk: Trunk, level: number): Tube | undefined {
    return tubes.filter(({ root, tip }) => root[1] < level && tip[1] > level).reduce<Tube | undefined>((best, tube) => (best && away(trunk, best.root[0], best.root[2]) <= away(trunk, tube.root[0], tube.root[2]) ? best : tube), undefined);
}
/**
 * To which half every tube goes. A branch goes with the one that it grows out of, or to the side to which it grows if that is the trunk.
 * @param decide For what does not belong to the tree that is torn
 */
function sortTubes(tubes: readonly Tube[], stem: Tube | undefined, decide: (tube: Tube) => number | undefined, side: (corner: Corner) => number, radius: number): Map<Tube, number> {
    const parents = new Map<Tube, Tube | undefined>(), halves = new Map<Tube, number>(), limbs: Tube[] = [];
    for (const tube of tubes) {
        const half = tube === stem ? 0 : decide(tube), parent = half !== undefined ? undefined : stem && isWithin(tube, stem, radius) ? stem : findParent(tube, [...parents.keys()]);
        parents.set(tube, parent);
        half !== undefined && halves.set(tube, half);
        parent && parent === stem && limbs.push(tube);
    }
    // Neither half stays without a branch.
    limbs.sort((a, b) => side(b.middle) - side(a.middle)).forEach((tube, i) => halves.set(tube, i === 0 && limbs.length > 1 || side(tube.middle) > 0 && (i < limbs.length - 1 || !i) ? 0 : 1));
    for (const tube of tubes) {
        const parent = parents.get(tube);
        halves.has(tube) || halves.set(tube, parent && halves.get(parent) !== undefined ? halves.get(parent)! : side(tube.middle) > 0 ? 0 : 1);
    }
    return halves;
}
/** Does it begin inside the trunk? Where many branches leave it they are nearer to each other than to its bark. */
function isWithin({ root: [x, y, z] }: Tube, { root, tip }: Tube, radius: number): boolean {
    const share = (y - root[1]) / Math.max(1, tip[1] - root[1]);
    return share < 1.05 && Math.hypot(root[0] + (tip[0] - root[0]) * share - x, root[2] + (tip[2] - root[2]) * share - z) < radius * 1.3;
}
/** What a branch sticks in: the lower tube that is nearest to its root. */
function findParent({ root: [x, y, z] }: Tube, lower: readonly Tube[]): Tube | undefined {
    let nearest = Infinity, found: Tube | undefined;
    for (const tube of lower) {
        for (const corners of tube.faces) {
            for (let k = 0; k < 3; k++) {
                const a = corners[k], b = corners[(k + 1) % 3];
                for (const share of [0, 0.25, 0.5, 0.75]) {
                    const far = Math.hypot(a[0] + (b[0] - a[0]) * share - x, a[1] + (b[1] - a[1]) * share - y, a[2] + (b[2] - a[2]) * share - z);
                    if (far < nearest) {
                        nearest = far;
                        found = tube;
                    }
                }
            }
        }
    }
    return found;
}
/** 0 to 1, always the same for the same number. */
function luck(number: number): number {
    return (Math.imul(number + 23, 0x9e3779b1) >>> 0) / 0xffffffff;
}
/** Cuts a polygon in two. @param away How far a corner is in front of the plane */
function clip(polygon: readonly Corner[], away: (corner: Corner) => number): Clipped {
    const front: Corner[] = [], rear: Corner[] = [];
    let end: Corner | undefined, start: Corner | undefined;
    polygon.forEach((a, i) => {
        const b = polygon[(i + 1) % polygon.length], da = away(a), db = away(b);
        (da > 0 ? front : rear).push(a);
        if (da > 0 !== db > 0) {
            // The same numbers for the triangle on the other side of the edge.
            const [from, to, share] = da > 0 ? [b, a, db / (db - da)] : [a, b, da / (da - db)], middle = from.map((value, n) => value + (to[n] - value) * share);
            front.push(middle);
            rear.push(middle);
            if (da > 0) {
                end = middle;
            }
            else {
                start = middle;
            }
        }
    });
    return { front, rear, edge: end && start && [end, start] };
}
/** The same corner on the other side of the tear. */
function fold(corner: Corner, side: number, dirX: number, dirZ: number): Corner {
    const [x, y, z, nx, ny, nz] = corner, across = nx * dirX + nz * dirZ, back = side * (1 + FOLD), more = across / FOLD + across;
    const px = nx - dirX * more, pz = nz - dirZ * more, size = Math.hypot(nx, ny, nz) / (Math.hypot(px, ny, pz) || 1);
    return [x - dirX * back, y, z - dirZ * back, px * size, ny * size, pz * size, ...corner.slice(TEXEL)];
}
/** Follows the trunk upwards from its foot, between both sides of the tear. */
function findCore(edges: readonly Edge[], radius: number, level: number, height: number): Slice[] {
    const slices: Slice[] = [];
    // At its very end one would see nothing of it.
    for (let y = level + 0.5, middle = 0, half = radius; y < height; y += SLICE) {
        let from = Infinity, to = -Infinity;
        for (const { ends: [u0, y0, u1, y1] } of edges) {
            if (y0 !== y1 && Math.min(y0, y1) <= y && Math.max(y0, y1) >= y) {
                const u = u0 + ((u1 - u0) * (y - y0)) / (y1 - y0);
                if (Math.abs(u - middle) < half * REACH + THIN) {
                    from = Math.min(from, u);
                    to = Math.max(to, u);
                }
            }
        }
        if (to - from < THIN) {
            break;
        }
        middle = (from + to) / 2;
        half = (to - from) / 2;
        slices.push({ y, from, to });
    }
    return slices;
}
/** Both sides of the tear show the same broken wood, what sticks out of one is missing in the other. */
function closeTrunk(slices: readonly Slice[], sample: Corner | undefined, { x, z }: Trunk, dirX: number, dirZ: number, [rest, torn]: readonly [CornerList, CornerList]): void {
    const place = ({ y, from, to }: Slice, i: number, k: number): Corner => {
        const u = from + (to - from) * COLUMNS[k], isInner = k > 0 && k < COLUMNS.length - 1, deep = isInner ? (luck(i * 7 + k * 3) - 0.5) * 2 * ROUGH * (to - from) / 2 : 0;
        return [x - dirZ * u + dirX * deep, y + (isInner ? (luck(i * 5 + k) - 0.5) * SLICE * 0.7 : 0), z + dirX * u + dirZ * deep, 0, 0, 0, sample![TEXEL], sample![TEXEL + 1], sample![SWAY]];
    };
    for (let i = 1; sample && i < slices.length; i++) {
        for (let k = 1; k < COLUMNS.length; k++) {
            const a = place(slices[i - 1], i - 1, k - 1), b = place(slices[i - 1], i - 1, k), c = place(slices[i], i, k), d = place(slices[i], i, k - 1);
            const mark = markPiece(Surface.Broken, 120 + 135 * luck(i * 3 + k * 11));
            rest.addFlat([a, b, c], MaterialKind.Wood, mark);
            rest.addFlat([a, c, d], MaterialKind.Wood, mark);
            torn.addFlat([c, b, a], MaterialKind.Wood, mark);
            torn.addFlat([d, c, a], MaterialKind.Wood, mark);
        }
    }
}
