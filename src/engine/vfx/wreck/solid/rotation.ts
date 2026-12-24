/** Turns from the space of a thing to the world, row by row: x and z along the map, y up. The thing has x to its front, y to its left and z up. */
export type Rotation = Float32Array;
/** Upright on level ground. `direction` in degrees as in the match. */
export function fromDirection(direction: number): Rotation {
    const angle = (direction * Math.PI) / 180;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    return Float32Array.of(-sin, -cos, 0, 0, 0, 1, -cos, sin, 0);
}
/** The same for a machine that is shown as a model turned like this. Models look along x and have y up. */
export function fromTurn({ x, y, z, w }: { x: number; y: number; z: number; w: number }): Rotation {
    return Float32Array.of(
        1 - 2 * (y * y + z * z), -2 * (x * z + w * y), 2 * (x * y - w * z),
        2 * (x * y + w * z), -2 * (y * z - w * x), 1 - 2 * (x * x + z * z),
        2 * (x * z - w * y), 2 * (x * x + y * y) - 1, 2 * (y * z + w * x));
}
/** A vector of a thing in the world. */
export function turnVector(rotation: ArrayLike<number>, x: number, y: number, z: number): { x: number; y: number; z: number } {
    return {
        x: rotation[0] * x + rotation[1] * y + rotation[2] * z, y: rotation[3] * x + rotation[4] * y + rotation[5] * z,
        z: rotation[6] * x + rotation[7] * y + rotation[8] * z,
    };
}
/** Turns further around an axis of the world. The angle is the length of the vector, in radians. */
export function rotateBy(rotation: Rotation, x: number, y: number, z: number): void {
    const angle = Math.hypot(x, y, z);
    if (angle < 1e-6) {
        return;
    }
    const sin = Math.sin(angle);
    const rest = 1 - Math.cos(angle);
    const ax = x / angle;
    const ay = y / angle;
    const az = z / angle;
    for (let column = 0; column < 3; column++) {
        const vx = rotation[column];
        const vy = rotation[column + 3];
        const vz = rotation[column + 6];
        const along = (ax * vx + ay * vy + az * vz) * rest;
        const cos = 1 - rest;
        rotation[column] = vx * cos + (ay * vz - az * vy) * sin + ax * along;
        rotation[column + 3] = vy * cos + (az * vx - ax * vz) * sin + ay * along;
        rotation[column + 6] = vz * cos + (ax * vy - ay * vx) * sin + az * along;
    }
}
/** Rounding errors would shear it after some hundred turns. */
export function straighten(rotation: Rotation): void {
    normalizeColumn(rotation, 0);
    const [x0, , , x1, , , x2] = rotation;
    const dot = x0 * rotation[1] + x1 * rotation[4] + x2 * rotation[7];
    rotation[1] -= x0 * dot;
    rotation[4] -= x1 * dot;
    rotation[7] -= x2 * dot;
    normalizeColumn(rotation, 1);
    const [, y0, , , y1, , , y2] = rotation;
    rotation[2] = x1 * y2 - x2 * y1;
    rotation[5] = x2 * y0 - x0 * y2;
    rotation[8] = x0 * y1 - x1 * y0;
}
/** First `inner`, then `outer`. `inner` stays within the space of a thing. */
export function multiply(outer: Rotation, inner: ArrayLike<number>, target: Float32Array = new Float32Array(9)): Float32Array {
    for (let row = 0; row < 9; row += 3) {
        const a = outer[row];
        const b = outer[row + 1];
        const c = outer[row + 2];
        for (let column = 0; column < 3; column++) {
            target[row + column] = a * inner[column] + b * inner[column + 3] + c * inner[column + 6];
        }
    }
    return target;
}
/** Turns back what the other one has turned. */
export function invert([a, b, c, d, e, f, g, h, i]: Rotation): Rotation {
    return Float32Array.of(a, d, g, b, e, h, c, f, i);
}
/** Around the axis that points up from a thing, anticlockwise in degrees. */
export function yaw(degrees: number): Rotation {
    const angle = (degrees * Math.PI) / 180;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    return Float32Array.of(cos, -sin, 0, sin, cos, 0, 0, 0, 1);
}
/** Within the space of a thing: first to its right around the axis that points to its front, then nose down. In degrees. */
export function tilt(pitch: number, roll: number): Rotation {
    const nose = (pitch * Math.PI) / 180;
    const wing = (roll * Math.PI) / 180;
    const sp = Math.sin(nose);
    const cp = Math.cos(nose);
    const sr = Math.sin(wing);
    const cr = Math.cos(wing);
    return Float32Array.of(cp, sp * sr, sp * cr, 0, cr, -sr, -sp, cp * sr, cp * cr);
}
function normalizeColumn(rotation: Rotation, column: number): void {
    const length = Math.hypot(rotation[column], rotation[column + 3], rotation[column + 6]) || 1;
    rotation[column] /= length;
    rotation[column + 3] /= length;
    rotation[column + 6] /= length;
}
