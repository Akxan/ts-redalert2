import * as THREE from "three";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import { POSITION_STEP } from "@/engine/view3d/model/ModelPack";
/** One way in which a piece can lie. */
export interface Side {
    /** Unit vector to the ground, as the piece itself sees it. */
    readonly down: THREE.Vector3;
    /** Of the middle of the piece above the ground. */
    readonly height: number;
}
/** How a piece rolls. */
export interface Roll {
    /** Unit vector through the middle. */
    readonly axis: THREE.Vector3;
    readonly radius: number;
    /** Narrow: it falls over when it gets slow. */
    readonly isWheel: boolean;
}
/** Extremes in so many directions around every axis stand for the whole piece. */
const AROUND = 16;
/** Points closer to each other than this share of the radius count as one. */
const SAME = 0.04;
/** How far, as a share of the radius, the corners of one side may lie apart. */
const FLAT = 0.035;
/** Sides that look almost into the same direction are one. */
const SAME_SIDE = 0.985;
/** Reach across an axis may differ by this share, and it still rolls around it. */
const ROUND = 0.09;
/** Wheels are narrower than this share of their height. */
const NARROW = 0.85;
/** A piece does not stay on a side if lifting its middle by this share of its height is enough to tip it over. */
const FIRM = 0.08;
/** Ways from one side to the next that are looked at, and steps on each of them. */
const WAYS = 12;
const WAY_STEPS = 14;
/** Those ways, and how far over the piece is after every step: cosine and sine. */
const AROUND_WAYS = Array.from({ length: WAYS }, (_, i) => (i / WAYS) * Math.PI * 2).map((angle) => [Math.cos(angle), Math.sin(angle)] as const);
const TIPPED = Array.from({ length: WAY_STEPS }, (_, i) => ((i + 1) / WAY_STEPS) * Math.PI * 0.5).map((angle) => [Math.cos(angle), Math.sin(angle)] as const);
/** Straight on, across edges and across corners. */
const DIRECTIONS = createDirections();
const cache = new WeakMap<object, Map<string, PieceShape>>();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
/** What the movement of a thing needs to know about its shape. Lengths are those of the model. */
export class PieceShape {
    /** Of its mass, in the frame of the model. */
    readonly centre = new THREE.Vector3();
    /** Its outermost points, seen from the centre: three numbers each. */
    readonly support: Float32Array;
    readonly radius: number;
    /** Half its size along the three axes. */
    readonly half: THREE.Vector3;
    /** Resistance to being turned around its axes, for a mass of 1. */
    readonly inertia: THREE.Vector3;
    readonly sides: readonly Side[];
    readonly roll?: Roll;
    /**
     * @param corners Three numbers for every corner of every triangle
     * @param points The same without those that come again
     */
    constructor(corners: ArrayLike<number>, points = corners) {
        const { centre } = this;
        this.inertia = measure(corners, centre);
        this.support = findSupport(points, centre);
        this.radius = 1;
        this.half = new THREE.Vector3(1, 1, 1);
        let far = 1;
        const min = new THREE.Vector3(), max = new THREE.Vector3();
        for (let i = 0; i < this.support.length; i += 3) {
            a.fromArray(this.support, i);
            min.min(a);
            max.max(a);
            far = Math.max(far, a.length());
        }
        this.radius = far;
        this.half.subVectors(max, min).multiplyScalar(0.5);
        // A sheet without any thickness could not be turned around by its own edge.
        const least = far * far * 0.02;
        this.inertia.set(Math.max(least, this.inertia.x), Math.max(least, this.inertia.y), Math.max(least, this.inertia.z));
        this.roll = findRoll(this.support, this.half);
        this.sides = findFirmSides(this.support, far, this.roll);
    }
}
/** Measured once for every model and state. */
export function measureShape(model: LoadedModel, state = ""): PieceShape {
    let shapes = cache.get(model);
    if (!shapes) {
        cache.set(model, (shapes = new Map()));
    }
    let shape = shapes.get(state);
    if (!shape) {
        const corners = readCorners(model, state);
        shapes.set(state, (shape = new PieceShape(corners, dropRepeats(corners, model, state))));
    }
    return shape;
}
/** All triangles of a model with its parts at rest. */
export function readCorners({ def: { parts }, source: { attributes, index }, range }: LoadedModel, state = ""): Float32Array {
    const [first, count] = range(state, 'detail'), corners = new Float32Array(count * 3), { array: vertices } = index;
    const { position: { array: places }, aPart: { array: owners } } = attributes, pivots = findPivots(parts);
    for (let i = 0; i < count; i++) {
        const vertex = vertices[first + i] * 4, part = owners[vertex] * 3;
        corners[i * 3] = pivots[part] + places[vertex] * POSITION_STEP;
        corners[i * 3 + 1] = pivots[part + 1] + places[vertex + 1] * POSITION_STEP;
        corners[i * 3 + 2] = pivots[part + 2] + places[vertex + 2] * POSITION_STEP;
    }
    return corners;
}
/** Triangles share their corners. For the outermost ones it is enough to look at each once. */
function dropRepeats(corners: Float32Array, { source: { index: { array } }, range }: LoadedModel, state: string): Float32Array {
    const [first, count] = range(state, 'detail');
    let low = Infinity, high = 0, length = 0;
    for (let i = first; i < first + count; i++) {
        low = Math.min(low, array[i]);
        high = Math.max(high, array[i]);
    }
    const isKnown = new Uint8Array(count && high - low + 1), points = new Float32Array(corners.length);
    for (let i = 0; i < count; i++) {
        const vertex = array[first + i] - low;
        if (!isKnown[vertex]) {
            isKnown[vertex] = 1;
            points[length++] = corners[i * 3];
            points[length++] = corners[i * 3 + 1];
            points[length++] = corners[i * 3 + 2];
        }
    }
    return points.subarray(0, length);
}
/** Where the pivots of the parts are in the model, everything at rest. */
export function findPivots(parts: LoadedModel["def"]["parts"]): Float32Array {
    const pivots = new Float32Array(parts.length * 3);
    parts.forEach(({ parent, pivot }, i) => pivot.forEach((value, axis) => {
        pivots[i * 3 + axis] = value + (parent < 0 ? 0 : pivots[parent * 3 + axis]);
    }));
    return pivots;
}
/** Finds the centre of the surface, returns the inertia. What breaks is hollow or a lump, and for both this is close enough. */
function measure(corners: ArrayLike<number>, centre: THREE.Vector3): THREE.Vector3 {
    const { length } = corners, sums = [0, 0, 0], squares = [0, 0, 0];
    let area = 0;
    for (let i = 0; i + 8 < length; i += 9) {
        const x = corners[i], y = corners[i + 1], z = corners[i + 2];
        const ux = corners[i + 3] - x, uy = corners[i + 4] - y, uz = corners[i + 5] - z;
        const vx = corners[i + 6] - x, vy = corners[i + 7] - y, vz = corners[i + 8] - z;
        const share = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
        area += share;
        for (let axis = 0; axis < 3; axis++) {
            const p = corners[i + axis], q = corners[i + 3 + axis], r = corners[i + 6 + axis];
            sums[axis] += (share * (p + q + r)) / 3;
            squares[axis] += (share * (p * p + q * q + r * r)) / 3;
        }
    }
    if (!area) {
        centre.set(0, 0, 0);
        return new THREE.Vector3(1, 1, 1);
    }
    centre.fromArray(sums).divideScalar(area);
    const [x, y, z] = squares.map((square, axis) => Math.max(0, square / area - centre.getComponent(axis) ** 2));
    return new THREE.Vector3(y + z, x + z, x + y);
}
function createDirections(): THREE.Vector3[] {
    const directions: THREE.Vector3[] = [];
    for (let x = -1; x <= 1; x++) {
        for (let y = -1; y <= 1; y++) {
            for (let z = -1; z <= 1; z++) {
                if (x || y || z) {
                    directions.push(new THREE.Vector3(x, y, z).normalize());
                }
            }
        }
    }
    for (let i = 0; i < AROUND; i++) {
        const angle = ((i + 0.5) * Math.PI * 2) / AROUND, u = Math.cos(angle), v = Math.sin(angle);
        directions.push(new THREE.Vector3(0, u, v), new THREE.Vector3(u, 0, v), new THREE.Vector3(u, v, 0));
    }
    return directions;
}
function findSupport(corners: ArrayLike<number>, centre: THREE.Vector3): Float32Array {
    const found: THREE.Vector3[] = [], { length } = corners;
    let far = 1;
    for (const { x, y, z } of DIRECTIONS) {
        let best = -Infinity, at = 0;
        for (let i = 0; i < length; i += 3) {
            const reach = corners[i] * x + corners[i + 1] * y + corners[i + 2] * z;
            if (reach > best + 1e-4) {
                best = reach;
                at = i;
            }
        }
        const point = length ? new THREE.Vector3(corners[at], corners[at + 1], corners[at + 2]).sub(centre) : new THREE.Vector3(x, y, z);
        far = Math.max(far, point.length());
        found.push(point);
    }
    const kept: THREE.Vector3[] = [];
    for (const point of found) {
        if (kept.every((other) => other.distanceTo(point) > SAME * far)) {
            kept.push(point);
        }
    }
    const support = new Float32Array(kept.length * 3);
    kept.forEach((point, i) => point.toArray(support, i * 3));
    return support;
}
/** The sides on which the piece stays when it comes to rest, the lowest first. */
function findFirmSides(support: Float32Array, radius: number, roll?: Roll): Side[] {
    const sides = findSides(support, radius), firmness = sides.map((side) => findFirmness(support, side));
    const least = Math.min(FIRM, Math.max(...firmness) * 0.5);
    // A log lies on any strip of its round side, but a wheel that stands falls over.
    return sides.filter(({ down }, i) => firmness[i] >= least || (roll && !roll.isWheel && Math.abs(down.dot(roll.axis)) < 0.3));
}
/** How far, as a share of its height, the middle has to rise before the piece tips over to another side. */
function findFirmness(support: Float32Array, { down, height }: Side): number {
    const u = b.crossVectors(down, a.set(Math.abs(down.x) > 0.8 ? 0 : 1, Math.abs(down.x) > 0.8 ? 1 : 0, 0)).normalize(), v = c.crossVectors(down, u);
    let least = Infinity;
    for (const [towardsU, towardsV] of AROUND_WAYS) {
        let highest = height;
        for (const [upright, over] of TIPPED) {
            const x = down.x * upright + u.x * (over * towardsU) + v.x * (over * towardsV);
            const y = down.y * upright + u.y * (over * towardsU) + v.y * (over * towardsV);
            const z = down.z * upright + u.z * (over * towardsU) + v.z * (over * towardsV);
            let reach = 0;
            for (let at = 0; at < support.length; at += 3) {
                const height = support[at] * x + support[at + 1] * y + support[at + 2] * z;
                if (height > reach) {
                    reach = height;
                }
            }
            if (reach < highest) {
                break;
            }
            highest = reach;
        }
        least = Math.min(least, highest - height);
    }
    return least / Math.max(height, 1e-3);
}
/** The faces of the hull above which the centre is, the lowest first. */
function findSides(support: Float32Array, radius: number): Side[] {
    const { length } = support, points = Array.from({ length: length / 3 }, (_, i) => new THREE.Vector3().fromArray(support, i * 3));
    const sides: { down: THREE.Vector3; height: number }[] = [], near = FLAT * radius, smallest = radius * radius * 0.004;
    // Some ten thousand planes. A point that lies below one of them mostly lies below the next one too, so it is asked first.
    let deepest = 0;
    for (let i = 0; i < length; i += 3) {
        const x = support[i], y = support[i + 1], z = support[i + 2];
        for (let j = i + 3; j < length; j += 3) {
            const ux = support[j] - x, uy = support[j + 1] - y, uz = support[j + 2] - z;
            for (let k = j + 3; k < length; k += 3) {
                const vx = support[k] - x, vy = support[k + 1] - y, vz = support[k + 2] - z;
                let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
                const size = Math.sqrt(nx * nx + ny * ny + nz * nz);
                if (size < smallest) {
                    continue;
                }
                const share = 1 / size;
                nx *= share;
                ny *= share;
                nz *= share;
                let height = nx * x + ny * y + nz * z;
                if (height < 0) {
                    nx = -nx;
                    ny = -ny;
                    nz = -nz;
                    height = -height;
                }
                const ground = height + near;
                if (support[deepest] * nx + support[deepest + 1] * ny + support[deepest + 2] * nz > ground) {
                    continue;
                }
                let at = 0;
                while (at < length && !(support[at] * nx + support[at + 1] * ny + support[at + 2] * nz > ground)) {
                    at += 3;
                }
                if (at < length) {
                    deepest = at;
                    continue;
                }
                n.set(nx, ny, nz);
                const known = sides.find(({ down }) => down.dot(n) > SAME_SIDE);
                if (known ? height < known.height - near * 0.2 && isStable(points, n, height, near) : isStable(points, n, height, near)) {
                    if (known) {
                        known.down.copy(n);
                        known.height = height;
                    }
                    else {
                        sides.push({ down: n.clone(), height });
                    }
                }
            }
        }
    }
    if (!sides.length) {
        // A ball, or something that has no thickness at all.
        sides.push({ down: new THREE.Vector3(0, -1, 0), height: Math.max(0, ...points.map(({ y }) => -y)) });
    }
    return sides.sort((one, other) => one.height - other.height);
}
/** Is the centre above the points that touch the ground? */
function isStable(points: readonly THREE.Vector3[], down: THREE.Vector3, height: number, near: number): boolean {
    const touching = points.filter((point) => point.dot(down) > height - near);
    a.set(1, 0, 0);
    if (Math.abs(down.x) > 0.8) {
        a.set(0, 1, 0);
    }
    const u = b.crossVectors(down, a).normalize(), v = c.crossVectors(down, u);
    // The centre is at 0, 0. It is inside if no gap between the directions to the points is half a round or more.
    const angles = touching.map((point) => Math.atan2(point.dot(v), point.dot(u))).sort((one, other) => one - other);
    for (let i = 0; i < angles.length; i++) {
        const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2;
        if (next - angles[i] >= Math.PI - 0.02) {
            return false;
        }
    }
    return angles.length > 2;
}
function findRoll(support: Float32Array, half: THREE.Vector3): Roll | undefined {
    let best: Roll | undefined, least = ROUND;
    for (let axis = 0; axis < 3; axis++) {
        const u = (axis + 1) % 3, v = (axis + 2) % 3;
        let low = Infinity, high = 0;
        for (let i = 0; i < AROUND; i++) {
            const angle = ((i + 0.5) * Math.PI * 2) / AROUND, du = Math.cos(angle), dv = Math.sin(angle);
            let reach = 0;
            for (let at = 0; at < support.length; at += 3) {
                reach = Math.max(reach, support[at + u] * du + support[at + v] * dv);
            }
            low = Math.min(low, reach);
            high = Math.max(high, reach);
        }
        const uneven = (high - low) / high;
        if (uneven < least) {
            least = uneven;
            const radius = (high + low) / 2;
            best = { axis: new THREE.Vector3().setComponent(axis, 1), radius, isWheel: half.getComponent(axis) < NARROW * radius };
        }
    }
    return best;
}
