import type { LoadedModel, LoadedPack } from "@/engine/view3d/model/ModelLibrary";
import { MaterialKind, POSITION_STEP, type Range } from "@/engine/view3d/model/ModelPack";
import { CornerList, joinCorners, TEXEL, type Corner } from "../../core/pieces/CornerList";
import { findPivots } from "../../core/pieces/PieceShape";
import { markPiece, Surface } from "./SkinModel";
/** The parts of a tree that was cut, as states of its model. All of them have the origin of the whole one. */
export type TreePart =
    /** What stays in the ground. */
    | "stump"
    /** The wood above that. */
    | "trunk"
    | "leaves"
    /** Stump and trunk. */
    | "wood"
    /** The leaves of a crown that lies on the ground, closed below. */
    | "crown"
    /** Trunk and crown. */
    | "top";
/** Lengths in world units, for a scale of 1. */
export interface CutTree {
    readonly model: LoadedModel;
    /** Height at which the trunk breaks, and its radius there. 0 for poles, they give way at the foot. */
    readonly breaksAt: number;
    readonly radius: number;
    /** Where that is on the ground, one for each tree of a group. */
    readonly trunks: readonly Trunk[];
    /** From the ground to the top. */
    readonly height: number;
    /** What holds it up when it lies on the ground: its middle above the foot, and its radius. */
    readonly crown: { readonly height: number; readonly radius: number };
    /** Share of the height that its wood reaches. What has less loses its shape without its leaves. */
    readonly wood: number;
}
/** Trunks break above their roots. */
const HIGHEST_BREAK = 46;
const BREAK_SHARE = 0.16;
/** One that was hit breaks there: at one of a few heights, so many world units from each other, up to this share of its own. */
const STEP = 28;
const HIGHEST_SHARE = 0.55;
/** Signs give way below their board. */
const SIGN_SHARE = 0.4;
/** Of a crown the branches give way, of a bare tree there are fewer of them. */
const BARE_CROWN = 0.45;
/** From this share of the height on branches count as a crown. */
const CROWNED = 0.4;
/** The broken wood: a ring half way to the middle has splinters up to this share of the radius. */
const INNER = 0.62;
const SPLINTERS = 0.85;
const MOST_GLOW = 255;
/** Crowns are open below, which nobody sees as long as they are upright. Their own leaves upside down close them, so much flatter and narrower. */
const UNDER_DEPTH = 0.36, UNDER_WIDTH = 0.92;
/** Share of the height of a crown at which it is closed: there it is about as wide as it gets. */
const RIM = 0.2;
/** Crowns that begin below this share of their highest point are bushes, or have skirts like firs if they are higher than wide. */
const ROUND_FROM = 0.3;
/** Where a triangle was cut: along the upper side of what stays below. */
interface Rim {
    from: Corner;
    to: Corner;
    kind: number;
}
interface Leaf {
    corners: readonly Corner[];
    mark: number;
}
const known = new WeakMap<LoadedModel, Map<number, CutTree>>();
/**
 * Cuts through the trunk of a tree and tells its wood from its leaves. Signs and poles work too.
 * It is done at once and only the first time for each model and height.
 * @param struckAt Height at which it was hit, left out if it gives way at its foot
 */
export function cutTree(model: LoadedModel, struckAt?: number): CutTree {
    const breaksAt = struckAt === undefined ? findBreak(model) : Math.min(Math.floor((model.def.bounds[4] * (/SIGN/.test(model.name) ? SIGN_SHARE : HIGHEST_SHARE)) / STEP), Math.max(1, Math.round(struckAt / STEP))) * STEP;
    const trees = known.get(model) ?? new Map<number, CutTree>();
    let tree = trees.get(breaksAt);
    if (!tree) {
        known.set(model, trees.set(breaksAt, (tree = cut(model, breaksAt))));
    }
    return tree;
}
const POSTS = /POLE|SIGN|BOXES|TRFF|LAMP|LT/;
/** Trees leave a stump, but not a pole or a sign. */
function findBreak({ name, def: { bounds } }: LoadedModel): number {
    return POSTS.test(name) ? 0 : Math.min(HIGHEST_BREAK, bounds[4] * BREAK_SHARE);
}
function cut(model: LoadedModel, breaksAt: number): CutTree {
    const { name, def, source, source: { attributes, index } } = model;
    const height = def.bounds[4], pivots = findPivots(def.parts);
    // No corner of a model is exactly at this height.
    const level = breaksAt ? breaksAt + POSITION_STEP / 7 : -Infinity;
    const stump = new CornerList(), trunk = new CornerList(), leaves = new CornerList(), below = new CornerList(), rims: Rim[] = [], foliage: Leaf[] = [];
    const [first, count] = model.range("", 'detail'), marks = attributes.aPart.array;
    for (let i = first; i < first + count; i += 3) {
        const corners = [0, 1, 2].map((k) => readCorner(attributes, pivots, index.array[i + k])), kind = marks[index.array[i] * 4 + 1], glow = findGlow(i);
        // What was torn before stays as it is.
        const old = source.base ? marks[index.array[i] * 4 + 3] : 0;
        if (kind === MaterialKind.None) {
            const leaf = { corners, mark: old || markPiece(Surface.Clean, glow / 3) };
            leaves.add(corners, kind, leaf.mark);
            foliage.push(leaf);
            continue;
        }
        const rest = clip(corners, level, -1), mark = old || markPiece(Surface.Clean, glow);
        trunk.add(clip(corners, level, 1).corners, kind, mark);
        stump.add(rest.corners, kind, mark);
        rest.edge && rims.push({ from: rest.edge[0], to: rest.edge[1], kind });
    }
    const surface = /BURNT/.test(name) ? Surface.Charred : Surface.Broken;
    const { radius, trunks } = closeRings(rims, level, stump, trunk, surface);
    // The lamps of a traffic light are made of the same stuff as leaves, but they are no crown.
    if (!/PALM|CACTUS/.test(name) && !POSTS.test(name)) {
        closeCrowns(foliage, trunks, below);
    }
    const parts: Record<TreePart, Range> = {
        stump: [0, stump.count], trunk: [stump.count, trunk.count], leaves: [stump.count + trunk.count, leaves.count],
        wood: [0, stump.count + trunk.count],
        crown: [stump.count + trunk.count, leaves.count + below.count], top: [stump.count, trunk.count + leaves.count + below.count],
    };
    const whole: Range = [0, stump.count + trunk.count + leaves.count];
    return {
        model: {
            name, source: joinCorners(source, [stump, trunk, leaves, below]), tops: Float32Array.of(height), clip: () => undefined, range: (state) => parts[state as TreePart] ?? whole,
            def: { kind: def.kind, range: whole, states: parts, bounds: def.bounds, parts: [{ name: "body", parent: -1, pivot: [0, 0, 0] }] },
        },
        breaksAt, radius, trunks, height, crown: findCrown(leaves, trunk, height), wood: Math.max(trunk.top, stump.top) / height,
    };
}
/** Embers glow in some places of burning wood. */
function findGlow(number: number): number {
    const luck = (Math.imul(number + 11, 0x9e3779b1) >>> 0) / 0xffffffff;
    return luck > 0.45 ? MOST_GLOW * luck : 0;
}
export function readCorner({ position, aPart, aNormal, aTexel }: LoadedPack["attributes"], pivots: Float32Array, vertex: number): Corner {
    const part = aPart.array[vertex * 4] * 3;
    return [
        ...[0, 1, 2].map((axis) => position.array[vertex * 4 + axis] * POSITION_STEP + pivots[part + axis]), ...[0, 1, 2].map((axis) => aNormal.array[vertex * 4 + axis]),
        aTexel.array[vertex * 2], aTexel.array[vertex * 2 + 1], aPart.array[vertex * 4 + 2],
    ];
}
/** What of a triangle is above (1) or below (-1) a level, and its new edge there. */
function clip(triangle: readonly Corner[], level: number, side: 1 | -1): { corners: Corner[]; edge?: [Corner, Corner] } {
    const corners: Corner[] = [];
    let end: Corner | undefined, start: Corner | undefined;
    triangle.forEach((a, i) => {
        const b = triangle[(i + 1) % 3], isIn = (a[1] - level) * side > 0;
        if (isIn) {
            corners.push(a);
        }
        if (isIn !== (b[1] - level) * side > 0) {
            // The same numbers for the triangle on the other side of the edge.
            const [low, high] = a[1] < b[1] ? [a, b] : [b, a], share = (level - low[1]) / (high[1] - low[1]);
            const middle = low.map((value, n) => value + (high[n] - value) * share);
            corners.push(middle);
            if (isIn) {
                end = middle;
            }
            else {
                start = middle;
            }
        }
    });
    return { corners, edge: end && start && [end, start] };
}
/** Gives every crown an underside. A group of trees has several crowns, the leaves belong to the nearest trunk. */
function closeCrowns(foliage: readonly Leaf[], trunks: readonly Trunk[], below: CornerList): void {
    const crowns = new Map<Trunk | undefined, Leaf[]>();
    for (const leaf of foliage) {
        const [a, b, c] = leaf.corners, x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3;
        const away = (trunk: Trunk) => (trunk.x - x) ** 2 + (trunk.z - z) ** 2;
        const nearest = trunks.reduce<Trunk | undefined>((best, trunk) => (best && away(best) <= away(trunk) ? best : trunk), undefined);
        const crown = crowns.get(nearest);
        crown ? crown.push(leaf) : crowns.set(nearest, [leaf]);
    }
    for (const crown of crowns.values()) {
        let low = Infinity, high = -Infinity, width = 0, x = 0, z = 0;
        for (const { corners } of crown) {
            for (const corner of corners) {
                low = Math.min(low, corner[1]);
                high = Math.max(high, corner[1]);
                x += corner[0] / (crown.length * 3);
                z += corner[2] / (crown.length * 3);
            }
        }
        for (const { corners } of crown) {
            width = corners.reduce((most, corner) => Math.max(most, 2 * Math.hypot(corner[0] - x, corner[2] - z)), width);
        }
        if (low < high * ROUND_FROM && high - low > width) {
            continue;
        }
        const rim = low + (high - low) * RIM;
        for (const { corners, mark } of crown) {
            below.add(corners.map((corner) => turnDown(corner, x, rim, z)).reverse(), MaterialKind.None, mark);
        }
    }
}
/** The same corner below the rim of a crown around an axis. */
function turnDown([x, y, z, nx, ny, nz, ...rest]: Corner, middleX: number, rim: number, middleZ: number): Corner {
    const normal = [nx / UNDER_WIDTH, -ny / UNDER_DEPTH, nz / UNDER_WIDTH], length = Math.hypot(...normal) || 1;
    return [
        middleX + (x - middleX) * UNDER_WIDTH, rim - (y - rim) * UNDER_DEPTH, middleZ + (z - middleZ) * UNDER_WIDTH,
        ...normal.map((value) => (value / length) * Math.hypot(nx, ny, nz)), ...rest,
    ];
}
/** Where a trunk is cut. */
export interface Trunk {
    x: number;
    z: number;
    radius: number;
}
/** Closes the trunks on both sides of the cut with broken wood. Returns them and their average radius. */
function closeRings(rims: readonly Rim[], level: number, stump: CornerList, trunk: CornerList, surface: Surface): { radius: number; trunks: Trunk[] } {
    const keyOf = ([x, , z]: Corner) => `${x.toFixed(2)},${z.toFixed(2)}`;
    const open = new Map(rims.map((rim) => [keyOf(rim.from), rim]));
    const trunks: Trunk[] = [];
    while (open.size) {
        const ring: Rim[] = [];
        for (let rim: Rim | undefined = open.values().next().value; rim; rim = open.get(keyOf(rim.to))) {
            open.delete(keyOf(rim.from));
            ring.push(rim);
        }
        if (ring.length > 2) {
            trunks.push(closeRing(ring, level, stump, trunk, surface));
        }
    }
    return { radius: trunks.reduce((sum, { radius }) => sum + radius, 0) / Math.max(1, trunks.length), trunks };
}
function closeRing(ring: readonly Rim[], level: number, stump: CornerList, trunk: CornerList, surface: Surface): Trunk {
    const x = ring.reduce((sum, { from }) => sum + from[0], 0) / ring.length, z = ring.reduce((sum, { from }) => sum + from[2], 0) / ring.length;
    const radius = ring.reduce((sum, { from }) => sum + Math.hypot(from[0] - x, from[2] - z), 0) / ring.length;
    // The board of a sign is as wide as a trunk but thin: it has no long splinters.
    const thick = Math.max(...ring.map(({ from }) => Math.abs(from[0] - x))), deep = Math.max(...ring.map(({ from }) => Math.abs(from[2] - z))), sharp = Math.min(radius, thick * 1.5, deep * 1.5);
    // What sticks out of the stump is missing in the trunk only here and there: both are frayed.
    const inner = ({ from }: Rim, i: number, way: number) => {
        const luck = (Math.imul(i * 2 + (way > 0 ? 3 : 8), 0x9e3779b1) >>> 0) / 0xffffffff;
        return [x + (from[0] - x) * INNER, level + way * sharp * SPLINTERS * (i % 2 ? luck : luck * 0.35), z + (from[2] - z) * INNER, 0, 0, 0, from[TEXEL], from[TEXEL + 1], 0];
    };
    ring.forEach((rim, i) => {
        const { from: a, to: b, kind } = rim, next = (i + 1) % ring.length;
        for (const [way, piece] of [[1, stump], [-1, trunk]] as const) {
            const innerA = inner(rim, i, way), innerB = inner(ring[next], next, way), middle = [x, level + way * sharp * 0.3, z, 0, 0, 0, a[TEXEL], a[TEXEL + 1], 0];
            const faces = way > 0 ? [[b, a, innerA], [b, innerA, innerB], [innerB, innerA, middle]] : [[a, b, innerB], [a, innerB, innerA], [innerA, innerB, middle]];
            faces.forEach((face) => piece.addFlat(face, kind, markPiece(surface, 0)));
        }
    });
    return { x, z, radius };
}
/** What keeps the trunk off the ground when it lies there. */
function findCrown(leaves: CornerList, trunk: CornerList, height: number): CutTree["crown"] {
    const { places, share } = leaves.count ? { places: leaves.places, share: 1 } : { places: trunk.places, share: BARE_CROWN };
    let middle = 0, square = 0, count = 0;
    for (let i = 0; i < places.length; i += 3) {
        if (places[i + 1] > height * CROWNED) {
            middle += places[i + 1];
            square += places[i] ** 2 + places[i + 2] ** 2;
            count++;
        }
    }
    return count ? { height: middle / count, radius: Math.sqrt(square / count) * share } : { height: height * 0.6, radius: 0 };
}
