import * as THREE from 'three';
/** Kinds of surface of a wall and of what belongs to it, for the shader. */
export enum Face {
    Rock = 0,
    /** The band of earth below the turf. */
    Soil = 1,
    /** What grows or lies on the upper ground. */
    Turf = 2,
    /** The fringe along the upper edge, with holes: blades that stand on it, turf and roots that hang down. */
    Fringe = 3,
    /** Fine stones at the foot. */
    Scree = 4,
    /** A stone of its own. */
    Stone = 5,
    /** What closes the gap between two cells while they go down at different times, see `aDrop` in the shader. */
    Gap = 6
}
/** Numbers per vertex in `marks`: how open it is to the sky, the number of its block, what it is, its height between the foot (0) and the edge (255). */
export const MARKS = 4;
/** Numbers per vertex in `sides`: the way out of the wall along x and z, how freshly it has broken, 0..127 each, and one to spare. */
export const SIDES_SIZE = 4;
const FIRST_SIZE = 4096;
function grow<T extends Float32Array | Uint8Array | Int8Array | Uint16Array | Uint32Array>(array: T, size: number): T {
    if (size <= array.length) {
        return array;
    }
    const larger = new (array.constructor as { new(length: number): T })(Math.max(size, array.length * 2));
    larger.set(array);
    return larger;
}
/** The numbers of finished walls. */
export interface FaceArrays {
    readonly positions: Float32Array;
    readonly marks: Uint8Array;
    readonly sides: Int8Array;
    readonly cells: Uint16Array;
    readonly indices: Uint16Array | Uint32Array;
}
/** The part of them that belongs to one wall. */
export interface Stretch {
    readonly vertex: number;
    readonly vertexCount: number;
    readonly index: number;
    readonly indexCount: number;
}
/** Collects the vertices and triangles of walls. */
export class FaceBuffer {
    positions = new Float32Array(3 * FIRST_SIZE);
    marks = new Uint8Array(MARKS * FIRST_SIZE);
    sides = new Int8Array(SIDES_SIZE * FIRST_SIZE);
    /** The upper cell of the wall. */
    cells = new Uint16Array(2 * FIRST_SIZE);
    indices = new Uint32Array(6 * FIRST_SIZE);
    vertexCount = 0;
    indexCount = 0;
    /** What all vertices share that follow. */
    rx = 0;
    ry = 0;
    outX = 0;
    outZ = 0;
    clear(): void {
        this.vertexCount = this.indexCount = 0;
    }
    private reserve(count: number): void {
        if (3 * count > this.positions.length) {
            this.positions = grow(this.positions, 3 * count);
            this.marks = grow(this.marks, MARKS * count);
            this.sides = grow(this.sides, SIDES_SIZE * count);
            this.cells = grow(this.cells, 2 * count);
        }
    }
    /** Adds a wall that was made before. */
    append({ positions, marks, sides, cells, indices }: FaceArrays, { vertex, vertexCount, index, indexCount }: Stretch): void {
        const first = this.vertexCount, end = vertex + vertexCount;
        this.reserve(first + vertexCount);
        this.positions.set(positions.subarray(3 * vertex, 3 * end), 3 * first);
        this.marks.set(marks.subarray(MARKS * vertex, MARKS * end), MARKS * first);
        this.sides.set(sides.subarray(SIDES_SIZE * vertex, SIDES_SIZE * end), SIDES_SIZE * first);
        this.cells.set(cells.subarray(2 * vertex, 2 * end), 2 * first);
        this.indices = grow(this.indices, this.indexCount + indexCount);
        for (let i = 0; i < indexCount; i++) {
            this.indices[this.indexCount + i] = indices[index + i] - vertex + first;
        }
        this.vertexCount += vertexCount;
        this.indexCount += indexCount;
    }
    /** Hands out what has been collected. */
    finish(): FaceArrays {
        const { vertexCount: count, indexCount } = this, index = this.indices.subarray(0, indexCount);
        return {
            positions: this.positions.slice(0, 3 * count), marks: this.marks.slice(0, MARKS * count), sides: this.sides.slice(0, SIDES_SIZE * count),
            cells: this.cells.slice(0, 2 * count), indices: count < 65536 ? Uint16Array.from(index) : index.slice(),
        };
    }
    /**
     * @param open 0 deep in a crack .. 1 free
     * @param block 0..1
     * @param rise 0 at the foot .. 1 at the upper edge
     * @param broken 0 as old as the map .. 1 broken in the match
     */
    vertex(x: number, y: number, z: number, open: number, block: number, face: Face, rise: number, broken: number): number {
        const at = this.vertexCount++;
        this.reserve(at + 1);
        const { positions, marks, sides, cells } = this;
        positions[3 * at] = x;
        positions[3 * at + 1] = y;
        positions[3 * at + 2] = z;
        marks[MARKS * at] = Math.min(1, Math.max(0, open)) * 255;
        marks[MARKS * at + 1] = block * 255;
        marks[MARKS * at + 2] = face;
        marks[MARKS * at + 3] = Math.min(1, Math.max(0, rise)) * 255;
        sides[SIDES_SIZE * at] = this.outX * 127;
        sides[SIDES_SIZE * at + 1] = this.outZ * 127;
        sides[SIDES_SIZE * at + 2] = broken * 127;
        cells[2 * at] = this.rx;
        cells[2 * at + 1] = this.ry;
        return at;
    }
    /** Four corners against the clock as seen from outside, also if they have no area yet. */
    quad(a: number, b: number, c: number, d: number): void {
        this.indices = grow(this.indices, this.indexCount + 6);
        this.indices.set([a, b, c, a, c, d], this.indexCount);
        this.indexCount += 6;
    }
    /** Counter-clockwise as seen from outside. What has no area is left out. */
    triangle(a: number, b: number, c: number): void {
        const { positions: p } = this, ia = 3 * a, ib = 3 * b, ic = 3 * c;
        const ux = p[ib] - p[ia], uy = p[ib + 1] - p[ia + 1], uz = p[ib + 2] - p[ia + 2], vx = p[ic] - p[ia], vy = p[ic + 1] - p[ia + 1], vz = p[ic + 2] - p[ia + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        if (nx * nx + ny * ny + nz * nz < 0.25) {
            return;
        }
        this.indices = grow(this.indices, this.indexCount + 3);
        this.indices[this.indexCount++] = a;
        this.indices[this.indexCount++] = b;
        this.indices[this.indexCount++] = c;
    }
}
export function createFaceGeometry({ positions, marks, sides, cells, indices }: FaceArrays): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aMark', new THREE.BufferAttribute(marks, MARKS, true));
    geometry.setAttribute('aSide', new THREE.BufferAttribute(sides, SIDES_SIZE, true));
    geometry.setAttribute('aCell', new THREE.BufferAttribute(cells, 2));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeBoundingSphere();
    return geometry;
}
