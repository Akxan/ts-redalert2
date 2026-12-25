import type { Bones } from "./bones";
import { FRAME } from "./Skeleton";
import { rotate } from "./turns";
/** Numbers of a solid piece: both ends of its core, x, y, z each, and how thick it is around it. 0 = it is not there. */
export const PIECE = 7;
/** Somebody through whom nobody else falls. */
export interface Solid {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** He lies there, and he will not be gone in a moment. */
    readonly isSolid: boolean;
    /** World units, by the numbers of his bones. */
    readonly pieces: Float64Array;
}
/** Cores that point into almost the same direction touch in their middle, or the place would jump from end to end. */
const PARALLEL = 0.05;
const TINY = 1e-6;
const end = new Float64Array(3);
/** Where a body is and how it is drawn there. */
interface Posed {
    readonly frames: Float32Array;
    readonly isMissing: Uint8Array;
    readonly slope: { readonly x: number; readonly y: number };
    readonly place: { readonly x: number; readonly y: number; readonly z: number };
    readonly scale: number;
}
/** Finds where the solid pieces of a body are. */
export function findPieces({ bones }: Bones, { frames, isMissing, slope, place, scale }: Posed, out: Float64Array): void {
    bones.forEach(({ part, core, thickness }, i) => {
        const at = part * FRAME, to = i * PIECE;
        out[to + 6] = isMissing[part] ? 0 : thickness * scale;
        for (let side = 0; side < 6 && out[to + 6]; side += 3) {
            rotate(frames, at + 3, core[side], core[side + 1], core[side + 2], end, 0);
            const x = end[0] + frames[at], y = end[1] + frames[at + 1], z = end[2] + frames[at + 2];
            out[to + side] = place.x + x * scale;
            out[to + side + 1] = place.y + (y + slope.x * x + slope.y * z) * scale;
            out[to + side + 2] = place.z + z * scale;
        }
    });
}
const clamp = (share: number) => share < 0 ? 0 : share > 1 ? 1 : share;
/**
 * The shortest way between two pieces.
 * @param out Direction from the second one to the first one
 * @returns World units between them, less than 0 if one is in the other
 */
export function measureWay(a: Float64Array, i: number, b: Float64Array, n: number, out: Float64Array): number {
    const ux = a[i + 3] - a[i], uy = a[i + 4] - a[i + 1], uz = a[i + 5] - a[i + 2];
    const vx = b[n + 3] - b[n], vy = b[n + 4] - b[n + 1], vz = b[n + 5] - b[n + 2];
    const wx = a[i] - b[n], wy = a[i + 1] - b[n + 1], wz = a[i + 2] - b[n + 2];
    const uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz, uv = ux * vx + uy * vy + uz * vz;
    const uw = ux * wx + uy * wy + uz * wz, vw = vx * wx + vy * wy + vz * wz, turned = uu * vv - uv * uv;
    let s = turned > PARALLEL * uu * vv ? clamp((uv * vw - uw * vv) / turned) : 0.5, t = vv > TINY ? (uv * s + vw) / vv : 0;
    if (t < 0 || t > 1 || vv <= TINY) {
        t = clamp(t);
        s = uu > TINY ? clamp((uv * t - uw) / uu) : 0;
    }
    const x = wx + ux * s - vx * t, y = wy + uy * s - vy * t, z = wz + uz * s - vz * t, way = Math.sqrt(x * x + y * y + z * z);
    out[0] = way > TINY ? x / way : 0;
    out[1] = way > TINY ? y / way : 1;
    out[2] = way > TINY ? z / way : 0;
    return way - a[i + 6] - b[n + 6];
}
/** The pieces of others that `findClose` has found last: whose they are, and where their numbers begin. */
export const closeSolids: Solid[] = [];
export const closePieces: number[] = [];
/**
 * Finds the pieces of other bodies that may be this close to any piece of a body, so that nobody has to compare all with all.
 * @returns How many there are
 */
export function findClose(own: Float64Array, others: readonly Solid[], distance: number): number {
    closeSolids.length = closePieces.length = 0;
    if (!others.length) {
        return 0;
    }
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < own.length; i += PIECE) {
        const reach = own[i + 6] + distance;
        if (own[i + 6]) {
            x0 = Math.min(x0, own[i] - reach, own[i + 3] - reach);
            y0 = Math.min(y0, own[i + 1] - reach, own[i + 4] - reach);
            z0 = Math.min(z0, own[i + 2] - reach, own[i + 5] - reach);
            x1 = Math.max(x1, own[i] + reach, own[i + 3] + reach);
            y1 = Math.max(y1, own[i + 1] + reach, own[i + 4] + reach);
            z1 = Math.max(z1, own[i + 2] + reach, own[i + 5] + reach);
        }
    }
    for (const other of others) {
        const { pieces } = other;
        for (let n = 0; n < pieces.length; n += PIECE) {
            const r = pieces[n + 6];
            if (r && Math.max(pieces[n], pieces[n + 3]) + r > x0 && Math.min(pieces[n], pieces[n + 3]) - r < x1 && Math.max(pieces[n + 1], pieces[n + 4]) + r > y0 &&
                Math.min(pieces[n + 1], pieces[n + 4]) - r < y1 && Math.max(pieces[n + 2], pieces[n + 5]) + r > z0 && Math.min(pieces[n + 2], pieces[n + 5]) - r < z1) {
                closeSolids.push(other);
                closePieces.push(n);
            }
        }
    }
    return closeSolids.length;
}
/** Told by the boxes around them: two pieces are certainly not closer than this to each other. */
export function isApart(a: Float64Array, i: number, b: Float64Array, n: number, distance: number): boolean {
    const reach = a[i + 6] + b[n + 6] + distance;
    for (let axis = 0; axis < 3; axis++) {
        const a0 = a[i + axis], a1 = a[i + axis + 3], b0 = b[n + axis], b1 = b[n + axis + 3];
        if (Math.min(a0, a1) - Math.max(b0, b1) >= reach || Math.min(b0, b1) - Math.max(a0, a1) >= reach) {
            return true;
        }
    }
    return false;
}
