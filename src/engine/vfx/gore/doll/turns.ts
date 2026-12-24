/** Arithmetic with turns: quaternions x, y, z, w that lie one after the other in larger arrays. */
export type Numbers = Float32Array | Float64Array | number[];
/** out = a, then b before it: b is turned along with a. */
export function multiply(a: Numbers, i: number, b: Numbers, j: number, out: Numbers, o: number): void {
    const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3];
    const bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3];
    out[o] = aw * bx + ax * bw + ay * bz - az * by;
    out[o + 1] = aw * by - ax * bz + ay * bw + az * bx;
    out[o + 2] = aw * bz + ax * by - ay * bx + az * bw;
    out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** Turns a vector. */
export function rotate(q: Numbers, i: number, x: number, y: number, z: number, out: Numbers, o: number): void {
    const qx = q[i], qy = q[i + 1], qz = q[i + 2], qw = q[i + 3];
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    out[o] = x + qw * tx + qy * tz - qz * ty;
    out[o + 1] = y + qw * ty + qz * tx - qx * tz;
    out[o + 2] = z + qw * tz + qx * ty - qy * tx;
}
/** Turns a vector back. */
export function rotateBack(q: Numbers, i: number, x: number, y: number, z: number, out: Numbers, o: number): void {
    const qx = -q[i], qy = -q[i + 1], qz = -q[i + 2], qw = q[i + 3];
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    out[o] = x + qw * tx + qy * tz - qz * ty;
    out[o + 1] = y + qw * ty + qz * tx - qx * tz;
    out[o + 2] = z + qw * tz + qx * ty - qy * tx;
}
/** The turn from b to a, as b sees it: b * out = a. */
export function relate(b: Numbers, j: number, a: Numbers, i: number, out: Numbers, o: number): void {
    const bx = -b[j], by = -b[j + 1], bz = -b[j + 2], bw = b[j + 3];
    const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3];
    out[o] = bw * ax + bx * aw + by * az - bz * ay;
    out[o + 1] = bw * ay - bx * az + by * aw + bz * ax;
    out[o + 2] = bw * az + bx * ay - by * ax + bz * aw;
    out[o + 3] = bw * aw - bx * ax - by * ay - bz * az;
}
/** @param x, y, z Axis of unit length, @param angle Radians, counter-clockwise seen from its tip */
export function setAxisAngle(out: Numbers, o: number, x: number, y: number, z: number, angle: number): void {
    const sin = Math.sin(angle / 2);
    out[o] = x * sin;
    out[o + 1] = y * sin;
    out[o + 2] = z * sin;
    out[o + 3] = Math.cos(angle / 2);
}
export function normalise(q: Numbers, i: number): void {
    const length = Math.hypot(q[i], q[i + 1], q[i + 2], q[i + 3]);
    if (!(length > 1e-9)) {
        q[i] = q[i + 1] = q[i + 2] = 0;
        q[i + 3] = 1;
        return;
    }
    for (let n = 0; n < 4; n++) {
        q[i + n] /= length;
    }
}
/** On the shortest way from a (share 0) to b (share 1). */
export function mix(a: Numbers, i: number, b: Numbers, j: number, share: number, out: Numbers, o: number): void {
    const sign = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -share : share;
    for (let n = 0; n < 4; n++) {
        out[o + n] = a[i + n] * (1 - share) + b[j + n] * sign;
    }
    normalise(out, o);
}
/** The shortest turn from one direction to another, both of unit length. */
export function setFromTo(out: Numbers, o: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
    const w = 1 + ax * bx + ay * by + az * bz;
    if (w < 1e-4) {
        // Half a turn: any axis across will do.
        const isFlat = Math.abs(ax) > 0.7;
        const x = isFlat ? -ay : 0, y = isFlat ? ax : -az, z = isFlat ? 0 : ay, length = Math.hypot(x, y, z);
        out[o] = x / length;
        out[o + 1] = y / length;
        out[o + 2] = z / length;
        out[o + 3] = 0;
        return;
    }
    out[o] = ay * bz - az * by;
    out[o + 1] = az * bx - ax * bz;
    out[o + 2] = ax * by - ay * bx;
    out[o + 3] = w;
    normalise(out, o);
}
/** The turn that carries the axes x, y, z to three directions of unit length that stand upright on each other. */
export function setFromAxes(out: Numbers, o: number, x: readonly number[], y: readonly number[], z: readonly number[]): void {
    const trace = x[0] + y[1] + z[2];
    if (trace > 0) {
        const s = 0.5 / Math.sqrt(trace + 1);
        out[o] = (y[2] - z[1]) * s;
        out[o + 1] = (z[0] - x[2]) * s;
        out[o + 2] = (x[1] - y[0]) * s;
        out[o + 3] = 0.25 / s;
    }
    else if (x[0] > y[1] && x[0] > z[2]) {
        const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]);
        out[o] = 0.25 * s;
        out[o + 1] = (y[0] + x[1]) / s;
        out[o + 2] = (z[0] + x[2]) / s;
        out[o + 3] = (y[2] - z[1]) / s;
    }
    else if (y[1] > z[2]) {
        const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]);
        out[o] = (y[0] + x[1]) / s;
        out[o + 1] = 0.25 * s;
        out[o + 2] = (z[1] + y[2]) / s;
        out[o + 3] = (z[0] - x[2]) / s;
    }
    else {
        const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]);
        out[o] = (z[0] + x[2]) / s;
        out[o + 1] = (z[1] + y[2]) / s;
        out[o + 2] = 0.25 * s;
        out[o + 3] = (x[1] - y[0]) / s;
    }
    normalise(out, o);
}
