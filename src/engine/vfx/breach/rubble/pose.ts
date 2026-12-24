import type { StoneShape } from './stoneShapes';
/** A turn in space: x, y, z, w. */
export type Turn = [number, number, number, number];
export const STANDING: Readonly<Turn> = [0, 0, 0, 1];
/** @param x Axis of unit length @param angle Radians */
export function turnAround(x: number, y: number, z: number, angle: number, target: Turn = [0, 0, 0, 1]): Turn {
    const sin = Math.sin(angle / 2);
    target[0] = x * sin;
    target[1] = y * sin;
    target[2] = z * sin;
    target[3] = Math.cos(angle / 2);
    return target;
}
/** First `b`, then `a`. */
export function combine(a: Readonly<Turn>, b: Readonly<Turn>, target: Turn = [0, 0, 0, 1]): Turn {
    const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
    target[0] = aw * bx + ax * bw + ay * bz - az * by;
    target[1] = aw * by - ax * bz + ay * bw + az * bx;
    target[2] = aw * bz + ax * by - ay * bx + az * bw;
    target[3] = aw * bw - ax * bx - ay * by - az * bz;
    return target;
}
/** Leans something that stands upright until its top points along a slope with this rise per unit along x and z. */
export function leanWith(riseX: number, riseZ: number): Turn {
    const steep = Math.hypot(riseX, riseZ);
    return steep < 1e-4 ? [0, 0, 0, 1] : turnAround(-riseZ / steep, 0, riseX / steep, Math.atan(steep));
}
/** Lowest and highest point of a turned shape and how far it reaches out, for a size of 1. */
export interface Extent {
    low: number;
    high: number;
    reach: number;
}
export function measure({ corners }: StoneShape, [x, y, z, w]: Readonly<Turn>, target: Extent = { low: 0, high: 0, reach: 0 }): Extent {
    // The rows of the matrix of the turn.
    const xx = 1 - 2 * (y * y + z * z), xy = 2 * (x * y - z * w), xz = 2 * (x * z + y * w);
    const yx = 2 * (x * y + z * w), yy = 1 - 2 * (x * x + z * z), yz = 2 * (y * z - x * w);
    const zx = 2 * (x * z - y * w), zy = 2 * (y * z + x * w), zz = 1 - 2 * (x * x + y * y);
    let low = Infinity, high = -Infinity, reach = 0;
    for (let i = 0; i < corners.length; i += 3) {
        const a = corners[i], b = corners[i + 1], c = corners[i + 2], up = yx * a + yy * b + yz * c, side = xx * a + xy * b + xz * c, front = zx * a + zy * b + zz * c;
        low = Math.min(low, up);
        high = Math.max(high, up);
        reach = Math.max(reach, side * side + front * front);
    }
    target.low = low;
    target.high = high;
    target.reach = Math.sqrt(reach);
    return target;
}
