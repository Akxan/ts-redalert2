import { listCorners, type Stone, weighStone } from './Stone';
/** Corners that a body touches the ground with, at most. */
export const MOST_CORNERS = 18;
/** Directions in which the outermost corners are looked for. */
const LOOKS: readonly (readonly [number, number, number])[] = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
    ...[-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z] as const))),
    [1, 0.3, 0.4], [-1, 0.3, -0.4], [0.4, -0.3, 1], [-0.4, -0.3, -1], [0.5, 1, 0.2], [-0.5, -1, -0.2],
];
export interface PlacedStone {
    readonly stone: Stone;
    /** Under which the graphics card knows it. */
    number: number;
}
/** Everything about a stone that moves, or about several ones that still hold together. Lengths in world units. */
export class StoneBody {
    /** Middle of its mass, now and where it was in the rock. */
    x: number;
    y: number;
    z: number;
    readonly homeX: number;
    readonly homeY: number;
    readonly homeZ: number;
    /** Turn since it left the rock. */
    qx = 0;
    qy = 0;
    qz = 0;
    qw = 1;
    vx = 0;
    vy = 0;
    vz = 0;
    /** Spin around the axes of the world, radians per second. */
    wx = 0;
    wy = 0;
    wz = 0;
    /** What lies on it, 0..1. */
    soot = 0;
    dust = 0;
    snow = 0;
    readonly volume: number;
    /** From the middle to the furthest corner, and how close another stone can come. */
    readonly reach: number;
    readonly inner: number;
    /** Outermost corners seen from the middle, in the axes that it had in the rock. */
    readonly corners: Float32Array;
    /** How easily a push of 1 turns it around these axes, for a mass of 1. */
    private readonly easeX: number;
    private readonly easeY: number;
    private readonly easeZ: number;
    constructor(readonly parts: readonly PlacedStone[]) {
        let volume = 0, x = 0, y = 0, z = 0;
        for (const { stone } of parts) {
            const own = weighStone(stone);
            volume += own.volume;
            x += own.x * own.volume;
            y += own.y * own.volume;
            z += own.z * own.volume;
        }
        this.volume = volume;
        this.x = this.homeX = x / volume;
        this.y = this.homeY = y / volume;
        this.z = this.homeZ = z / volume;
        const corners = parts.flatMap(({ stone }) => listCorners(stone));
        let reach = 0, sizeX = 0, sizeY = 0, sizeZ = 0;
        for (let i = 0; i < corners.length; i += 3) {
            corners[i] -= this.homeX;
            corners[i + 1] -= this.homeY;
            corners[i + 2] -= this.homeZ;
            reach = Math.max(reach, Math.hypot(corners[i], corners[i + 1], corners[i + 2]));
            sizeX = Math.max(sizeX, Math.abs(corners[i]));
            sizeY = Math.max(sizeY, Math.abs(corners[i + 1]));
            sizeZ = Math.max(sizeZ, Math.abs(corners[i + 2]));
        }
        this.reach = reach;
        this.inner = Math.cbrt(volume) * 0.42;
        this.corners = pickOuter(corners);
        // Like a box of 1.7 times these halves, because a stone has no mass in its corners.
        const share = 1.7 * 1.7 / 12;
        this.easeX = 1 / (share * (sizeY * sizeY + sizeZ * sizeZ));
        this.easeY = 1 / (share * (sizeX * sizeX + sizeZ * sizeZ));
        this.easeZ = 1 / (share * (sizeX * sizeX + sizeY * sizeY));
    }
    get speed(): number {
        return Math.hypot(this.vx, this.vy, this.vz);
    }
    get spin(): number {
        return Math.hypot(this.wx, this.wy, this.wz);
    }
    /** World units from its middle up to its highest corner, as it lies now. */
    get top(): number {
        let top = 0;
        for (let i = 0; i < this.corners.length; i += 3) {
            top = Math.max(top, this.cornerY(i));
        }
        return top;
    }
    /** Turns by its spin. */
    turn(dt: number): void {
        const { qx, qy, qz, qw } = this, x = this.wx * dt / 2, y = this.wy * dt / 2, z = this.wz * dt / 2;
        const nx = qx + x * qw + y * qz - z * qy, ny = qy + y * qw + z * qx - x * qz, nz = qz + z * qw + x * qy - y * qx, nw = qw - x * qx - y * qy - z * qz;
        const size = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw);
        this.qx = nx * size;
        this.qy = ny * size;
        this.qz = nz * size;
        this.qw = nw * size;
    }
    /** A corner, seen from the middle, in the axes of the world. */
    cornerX(i: number): number {
        const { corners: c, qx, qy, qz, qw } = this, x = c[i], y = c[i + 1], z = c[i + 2];
        return x + 2 * (qy * (qx * y - qy * x + qw * z) - qz * (qz * x - qx * z + qw * y));
    }
    cornerY(i: number): number {
        const { corners: c, qx, qy, qz, qw } = this, x = c[i], y = c[i + 1], z = c[i + 2];
        return y + 2 * (qz * (qy * z - qz * y + qw * x) - qx * (qx * y - qy * x + qw * z));
    }
    cornerZ(i: number): number {
        const { corners: c, qx, qy, qz, qw } = this, x = c[i], y = c[i + 1], z = c[i + 2];
        return z + 2 * (qx * (qz * x - qx * z + qw * y) - qy * (qy * z - qz * y + qw * x));
    }
    /**
     * Pushes it, for a mass of 1.
     * @param rx Where, seen from its middle
     */
    push(jx: number, jy: number, jz: number, rx: number, ry: number, rz: number): void {
        this.vx += jx;
        this.vy += jy;
        this.vz += jz;
        this.twist(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx);
        this.wx += turned[0];
        this.wy += turned[1];
        this.wz += turned[2];
    }
    /** How much speed along a direction a push of 1 gives to the place where it hits. */
    yieldAt(nx: number, ny: number, nz: number, rx: number, ry: number, rz: number): number {
        this.twist(ry * nz - rz * ny, rz * nx - rx * nz, rx * ny - ry * nx);
        const [tx, ty, tz] = turned;
        return 1 + (ty * rz - tz * ry) * nx + (tz * rx - tx * rz) * ny + (tx * ry - ty * rx) * nz;
    }
    /** The spin that a turning push gives, into `turned`. */
    private twist(x: number, y: number, z: number): void {
        const { qx, qy, qz, qw } = this;
        // Into the axes of the stone, where every axis has an ease of its own, and back.
        const ax = 2 * (qy * z - qz * y), ay = 2 * (qz * x - qx * z), az = 2 * (qx * y - qy * x);
        const bx = (x - qw * ax + qy * az - qz * ay) * this.easeX, by = (y - qw * ay + qz * ax - qx * az) * this.easeY, bz = (z - qw * az + qx * ay - qy * ax) * this.easeZ;
        const cx = 2 * (qy * bz - qz * by), cy = 2 * (qz * bx - qx * bz), cz = 2 * (qx * by - qy * bx);
        turned[0] = bx + qw * cx + qy * cz - qz * cy;
        turned[1] = by + qw * cy + qz * cx - qx * cz;
        turned[2] = bz + qw * cz + qx * cy - qy * cx;
    }
}
/** Working memory of `twist`. */
const turned = new Float64Array(3);
function pickOuter(corners: readonly number[]): Float32Array {
    const count = corners.length / 3;
    if (count <= MOST_CORNERS) {
        return Float32Array.from(corners);
    }
    const chosen = new Set<number>();
    for (const [x, y, z] of LOOKS) {
        let best = 0, most = -Infinity;
        for (let i = 0; i < count; i++) {
            const far = corners[i * 3] * x + corners[i * 3 + 1] * y + corners[i * 3 + 2] * z;
            if (far > most) {
                most = far;
                best = i;
            }
        }
        chosen.add(best);
    }
    return Float32Array.from([...chosen].flatMap((i) => [corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2]]));
}
