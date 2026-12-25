import * as THREE from 'three';
import { chanceAt } from './BankTraits';
import { Find, FIND_VALUES } from './growthPlan';
/** Corners of the outline of a floe. */
const FLOE_CORNERS = 9;
/** World units that a floe is thick, and how far it looks out of the water. */
const FLOE_THICK = 7, FLOE_ABOVE = 2.4;
/** Rings and sides of a piece of driftwood. */
const RINGS = 7, ROUND = 6;
/** Shapes of stones, so that no two next to each other look the same. */
const STONES = 5;
interface Shape {
    corners: number[];
    normals: number[];
    faces: number[];
    /** Large faces over some of the corners: nobody sees in a shadow of a few pixels how round a stone is. */
    shadow: number[];
}
/** First index and number of indices of what is drawn, and of what throws the shadow. */
export interface FindRanges {
    seen: [first: number, count: number];
    shadow: [first: number, count: number];
}
/** Twelve corners of an icosahedron, each side divided once: round enough for something as large as a stone. */
function createStone(salt: number): Shape {
    const ball = new THREE.IcosahedronGeometry(1, 1).getAttribute('position'), corners: number[] = [], faces: number[] = [], known = new Map<string, number>();
    const keyOf = (from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number): string => [from.getX(i), from.getY(i), from.getZ(i)].map((v) => (v + 0).toFixed(2).replace('-0.00', '0.00')).join();
    for (let i = 0; i < ball.count; i++) {
        const x = ball.getX(i), y = ball.getY(i), z = ball.getZ(i), key = keyOf(ball, i);
        let at = known.get(key);
        if (at === undefined) {
            known.set(key, at = corners.length / 3);
            // A few flat faces and one broken corner make it a stone.
            const lump = 0.86 + 0.3 * chanceAt(Math.round(x * 90), Math.round(z * 90) + Math.round(y * 9) * 317, salt), long = 0.82 + 0.4 * chanceAt(salt, 1, 5);
            corners.push(Math.max(-0.86, Math.min(0.88, x * lump)) * long, y * lump * (0.62 + 0.2 * chanceAt(salt, 2, 5)), z * lump * (1.9 - long));
        }
        faces.push(at);
    }
    const rough = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');
    return { ...withNormals(corners, faces), shadow: Array.from({ length: rough.count }, (_, i) => known.get(keyOf(rough, i))!) };
}
function withNormals(corners: number[], faces: number[]): Omit<Shape, 'shadow'> {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    return { corners, faces, normals: [...geometry.getAttribute('normal').array] };
}
/** All things in one piece of the map: `position`, `aNormal`, `aRoot` (middle of the thing and its size), `aLook` (kind, two random numbers, number for its outline), `aPart` (place on the thing). */
class FindBuilder {
    readonly positions: number[] = [];
    readonly normals: number[] = [];
    readonly roots: number[] = [];
    readonly looks: number[] = [];
    readonly parts: number[] = [];
    readonly indices: number[] = [];
    readonly shadows: number[] = [];
    corner(root: readonly number[], look: readonly number[], x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): void {
        this.positions.push(x, y, z);
        this.normals.push(nx, ny, nz);
        this.roots.push(...root);
        this.looks.push(...look);
        this.parts.push(u, v);
    }
    get next(): number {
        return this.positions.length / 3;
    }
    build(): THREE.BufferGeometry | undefined {
        if (!this.indices.length) {
            return undefined;
        }
        const geometry = new THREE.BufferGeometry(), set = (name: string, values: number[], size: number) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
        set('position', this.positions, 3);
        set('aNormal', this.normals, 3);
        set('aRoot', this.roots, 4);
        set('aLook', this.looks, 4);
        set('aPart', this.parts, 2);
        geometry.setIndex([...this.indices, ...this.shadows]);
        geometry.userData.ranges = { seen: [0, this.indices.length], shadow: [this.indices.length, this.shadows.length] } satisfies FindRanges;
        return geometry;
    }
}
let stones: Shape[] | undefined;
/** @param finds See `FIND_VALUES`, @param first Numbers of those that belong to this piece */
export function createFindGeometry(finds: readonly number[], chosen: readonly number[]): THREE.BufferGeometry | undefined {
    stones ??= Array.from({ length: STONES }, (_, i) => createStone(i + 1));
    const builder = new FindBuilder();
    for (const number of chosen) {
        const [x, y, z, size, turn, kind, one, two] = finds.slice(number * FIND_VALUES, (number + 1) * FIND_VALUES), first = builder.next, start = builder.indices.length;
        const root = [x, y, z, size], look = [kind, one, two, 1 + (number * 67) % 251], cos = Math.cos(turn), sin = Math.sin(turn);
        const put = (px: number, py: number, pz: number, nx: number, ny: number, nz: number, u: number, v: number) =>
            builder.corner(root, look, x + px * cos + pz * sin, y + py, z - px * sin + pz * cos, nx * cos + nz * sin, ny, -nx * sin + nz * cos, u, v);
        if (kind === Find.Stone) {
            const { corners, normals, faces, shadow } = stones[Math.floor(one * STONES) % STONES];
            for (let i = 0; i < corners.length; i += 3) {
                put(corners[i] * size, corners[i + 1] * size, corners[i + 2] * size, normals[i], normals[i + 1], normals[i + 2], corners[i], corners[i + 2]);
            }
            faces.forEach((face) => builder.indices.push(first + face));
            shadow.forEach((face) => builder.shadows.push(first + face));
            continue;
        }
        if (kind === Find.Wood) {
            trunk(builder, put, size, one, two);
        }
        else if (kind === Find.Floe) {
            floe(builder, put, size, number);
        }
        else {
            const up = kind === Find.Flower ? 3.2 : 0.9;
            [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v]) => put(u * size, up, v * size, 0, 1, 0, u, v));
            builder.indices.push(first, first + 2, first + 1, first, first + 3, first + 2);
        }
        for (let i = start; i < builder.indices.length; i++) {
            builder.shadows.push(builder.indices[i]);
        }
    }
    return builder.build();
}
type Put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) => void;
/** A trunk that the water has worn smooth, bent, thinner at one end, with the stump of a branch. */
function trunk(builder: FindBuilder, put: Put, size: number, one: number, two: number): void {
    const tube = (rings: number, at: (t: number) => [number, number, number, number], start: number) => {
        const first = builder.next;
        for (let ring = 0; ring < rings; ring++) {
            const t = ring / (rings - 1), [x, y, z, radius] = at(t), [bx, , bz] = at(Math.max(0, t - 0.1)), [ax, , az] = at(Math.min(1, t + 0.1)), length = Math.hypot(ax - bx, az - bz), aheadX = (ax - bx) / length, aheadZ = (az - bz) / length;
            for (let side = 0; side < ROUND; side++) {
                const angle = side / ROUND * Math.PI * 2, out = Math.cos(angle), up = Math.sin(angle);
                put(x - aheadZ * out * radius, y + up * radius, z + aheadX * out * radius, -aheadZ * out, up, aheadX * out, start + t * size * 2, side / ROUND);
            }
            for (let side = 0; ring && side < ROUND; side++) {
                const a = first + (ring - 1) * ROUND + side, b = first + (ring - 1) * ROUND + (side + 1) % ROUND;
                builder.indices.push(a, b, b + ROUND, a, b + ROUND, a + ROUND);
            }
        }
        // Both ends are closed.
        for (let side = 2; side < ROUND; side++) {
            const end = first + (rings - 1) * ROUND;
            builder.indices.push(first, first + side, first + side - 1, end, end + side - 1, end + side);
        }
    };
    const thick = size * (0.1 + 0.05 * one), bend = (two - 0.5) * 0.7 * size;
    const middle = (t: number): [number, number, number, number] => [(t * 2 - 1) * size, thick * 0.55 * (1 - 0.4 * t), bend * (t * 2 - 1) ** 2, thick * (1 - 0.62 * t) * (t < 0.02 || t > 0.98 ? 0.7 : 1)];
    tube(RINGS, middle, 0);
    const from = 0.3 + 0.35 * one, [sx, sy, sz] = middle(from), aside = two > 0.5 ? 1 : -1;
    tube(3, (t) => [sx + t * size * 0.24, sy + t * size * 0.16, sz + aside * t * size * 0.3, thick * 0.42 * (1 - 0.6 * t)], 90);
}
/** A sheet of ice that has broken off: flat, with sharp corners. */
function floe(builder: FindBuilder, put: Put, size: number, salt: number): void {
    const first = builder.next, rim = Array.from({ length: FLOE_CORNERS }, (_, i) => {
        const angle = (i + 0.75 * (chanceAt(salt, i, 71) - 0.5)) / FLOE_CORNERS * Math.PI * 2, away = size * (0.68 + 0.42 * chanceAt(salt, i, 72));
        return [Math.cos(angle) * away * 1.15, Math.sin(angle) * away * 0.9, Math.cos(angle), Math.sin(angle)];
    });
    put(0, FLOE_ABOVE, 0, 0, 1, 0, 0, 0);
    rim.forEach(([x, z]) => put(x, FLOE_ABOVE, z, 0, 1, 0, 1, 0));
    rim.forEach(([x, z, nx, nz]) => put(x, FLOE_ABOVE, z, nx, 0, nz, 1, 0));
    rim.forEach(([x, z, nx, nz]) => put(x * 0.94, FLOE_ABOVE - FLOE_THICK, z * 0.94, nx, 0, nz, 1, 1));
    for (let i = 0; i < FLOE_CORNERS; i++) {
        const j = (i + 1) % FLOE_CORNERS, top = first + 1, upper = top + FLOE_CORNERS, lower = upper + FLOE_CORNERS;
        builder.indices.push(first, top + j, top + i, upper + i, upper + j, lower + j, upper + i, lower + j, lower + i);
    }
}
