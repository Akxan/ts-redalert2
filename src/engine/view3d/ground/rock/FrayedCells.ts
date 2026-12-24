import * as THREE from 'three';
import { heightIn, OUTLINE, type RockRim, TILE } from './RockRim';
/** Vertices of a cell before those that are made here. */
const CORNERS = 4;
/**
 * Cells of the land beside a wall, above it and below it. Their outline there is the ragged edge of the rock: a fan around the middle
 * instead of two triangles. Both sides have the same line, so that ground which breaks off leaves no gap while it goes down.
 */
export class FrayedCells {
    private readonly ring: number[] = [];
    /** Vertices of the fan of a cell. */
    private readonly counts = new Map<number, number>();
    /** Along x and z and how close the edge is, for all vertices of the fans. */
    private readonly points: number[] = [];
    /** The first of a cell in `points`. */
    private readonly starts = new Map<number, number>();
    private rims?: Float32Array;
    constructor(private readonly rim: RockRim) {
    }
    /**
     * Adds a fan after the four corners of a cell.
     * @returns False if the cell is a simple square and nothing was added
     */
    add(index: number, tiles: number[], indices: number[]): boolean {
        const { ring, points } = this;
        if (!this.rim.outline(index, ring)) {
            return false;
        }
        const first = tiles.length / 2, rx = tiles[2 * first - 2], ry = tiles[2 * first - 1], count = ring.length / OUTLINE;
        this.starts.set(index, points.length / OUTLINE);
        this.counts.set(index, count + 1);
        // The cell is folded from its back corner to its front one, and its middle lies on this line.
        points.push((rx + 0.5) * TILE, (ry + 0.5) * TILE, 0, ...ring);
        tiles.push(rx, ry);
        for (let i = 0; i < count; i++) {
            tiles.push(rx, ry);
            indices.push(first, first + 1 + i, first + 1 + (i + 1) % count);
        }
        return true;
    }
    /** All cells are there. */
    finish(geometry: THREE.BufferGeometry): void {
        this.rims = new Float32Array(geometry.attributes.position.count);
        geometry.setAttribute('aRim', new THREE.BufferAttribute(this.rims, 1));
    }
    /**
     * Puts the fan of a cell on the ground.
     * @param heights Of its corners in the order of `GroundModel.corners`
     * @param corner Number of its first corner
     * @returns Vertices of the fan
     */
    move(index: number, heights: readonly number[], corner: number, position: THREE.BufferAttribute, slope: THREE.BufferAttribute): number {
        const count = this.counts.get(index);
        if (!count) {
            return 0;
        }
        const { points, rims } = this, start = this.starts.get(index)!;
        const rx = Math.floor(points[start * OUTLINE] / TILE), ry = Math.floor(points[start * OUTLINE + 1] / TILE);
        for (let i = 0; i < count; i++) {
            const at = (start + i) * OUTLINE, x = points[at], z = points[at + 1], own = corner + CORNERS + i;
            // Below a wall the land goes on under the rock, as high as it is at the border of its cell.
            const u = Math.min(1, Math.max(0, x / TILE - rx)), v = Math.min(1, Math.max(0, z / TILE - ry));
            const mean = (axis: 0 | 1) => {
                const [near, back, right, front] = [0, 1, 2, 3].map((k) => slope.array[2 * (corner + k) + axis]);
                return (back * (1 - u) + right * u) * (1 - v) + (near * (1 - u) + front * u) * v;
            };
            position.setXYZ(own, x, heightIn(heights, u, v), z);
            slope.setXY(own, mean(0), mean(1));
            rims![own] = points[at + 2];
        }
        return count;
    }
}
