import type { PieceShape } from "../../core/pieces/PieceShape";
/** Points with which a thing can touch the ground at most, and how close together they may be, as a share of its radius. */
const MOST = 14;
const NEAR = 0.17;
/** Points around the rim of something round that stands upright. */
const RIM = 5;
/** Where a thing can touch something, seen from its centre in the size of its model. */
export interface Feet {
    /** Three numbers each. Those of a round thing are its two rims, `RIM` points each, for when it stands. */
    readonly points: Float32Array;
    /** Where the ends of something round are on its axis. The place where it touches is found anew at any moment, so it rolls smoothly. */
    readonly ends?: readonly [from: number, to: number];
}
const cache = new WeakMap<PieceShape, Feet>();
export function findFeet(shape: PieceShape): Feet {
    let feet = cache.get(shape);
    if (!feet) {
        cache.set(shape, (feet = shape.roll ? findRims(shape) : { points: spread(shape) }));
    }
    return feet;
}
/** Those of the outermost points that are farthest from each other. */
function spread({ support, radius }: PieceShape): Float32Array {
    const count = support.length / 3, distance = new Float32Array(count).fill(Infinity), chosen: number[] = [];
    let next = 0, most = 0;
    for (let i = 0; i < count; i++) {
        const length = Math.hypot(support[i * 3], support[i * 3 + 1], support[i * 3 + 2]);
        if (length > most) {
            most = length;
            next = i;
        }
    }
    while (chosen.length < Math.min(MOST, count)) {
        chosen.push(next);
        const at = next * 3;
        let far = 0;
        for (let i = 0; i < count; i++) {
            const way = Math.hypot(support[i * 3] - support[at], support[i * 3 + 1] - support[at + 1], support[i * 3 + 2] - support[at + 2]);
            distance[i] = Math.min(distance[i], way);
            if (distance[i] > far) {
                far = distance[i];
                next = i;
            }
        }
        if (far < NEAR * radius) {
            break;
        }
    }
    const points = new Float32Array(chosen.length * 3);
    chosen.forEach((index, i) => points.set(support.subarray(index * 3, index * 3 + 3), i * 3));
    return points;
}
function findRims({ support, roll }: PieceShape): Feet {
    const { axis, radius } = roll!, along = axis.x ? 0 : axis.y ? 1 : 2, u = (along + 1) % 3, v = (along + 2) % 3;
    let from = 0, to = 0;
    for (let i = along; i < support.length; i += 3) {
        from = Math.min(from, support[i]);
        to = Math.max(to, support[i]);
    }
    const points = new Float32Array(RIM * 2 * 3);
    for (let i = 0; i < RIM * 2; i++) {
        const angle = ((i % RIM) / RIM) * Math.PI * 2;
        points[i * 3 + along] = i < RIM ? from : to;
        points[i * 3 + u] = Math.cos(angle) * radius;
        points[i * 3 + v] = Math.sin(angle) * radius;
    }
    return { points, ends: [from, to] };
}
