import * as THREE from 'three';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import { heightIn, OUTLINE, type RockRim, TILE } from './RockRim';
import { StepWatch } from './StepWatch';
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
    /** What `RockRim.outline` tells about all vertices of the fans. */
    private readonly points: number[] = [];
    /** The first of a cell in `points`. */
    private readonly starts = new Map<number, number>();
    private rims?: Float32Array;
    private readonly steps = new StepWatch();
    private readonly beyond = [0, 0, 0, 0];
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
        points.push((rx + 0.5) * TILE, (ry + 0.5) * TILE, 0, 0, ...ring);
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
    move(ground: GroundModel, index: number, heights: readonly number[], corner: number, position: THREE.BufferAttribute, slope: THREE.BufferAttribute): number {
        const count = this.counts.get(index);
        if (!count) {
            return 0;
        }
        const { points, rims, steps } = this, start = this.starts.get(index)!, isMoving = steps.look(ground, index);
        const rx = Math.floor(points[start * OUTLINE] / TILE), ry = Math.floor(points[start * OUTLINE + 1] / TILE);
        for (let i = 0; i < count; i++) {
            const at = (start + i) * OUTLINE, x = points[at], z = points[at + 1], own = corner + CORNERS + i;
            const u = Math.min(1, Math.max(0, x / TILE - rx)), v = Math.min(1, Math.max(0, z / TILE - ry));
            const mean = (axis: 0 | 1) => {
                const [near, back, right, front] = [0, 1, 2, 3].map((k) => slope.array[2 * (corner + k) + axis]);
                return (back * (1 - u) + right * u) * (1 - v) + (near * (1 - u) + front * u) * v;
            };
            position.setXYZ(own, x, heightIn(heights, u, v) + this.riseBeyond(ground, x, z, rx + u, ry + v), z);
            slope.setXY(own, mean(0), mean(1));
            // Turf is torn as far as the step beside it has opened, not at the moment in which the match says that it will.
            rims![own] = points[at + 2] * (isMoving ? steps.opened(points[at + 3], u, v) : 1);
        }
        return count;
    }
    /**
     * Below a wall the land goes on under the rock, into the cell above, and leans there as that one does. So nothing shows where the two
     * will part as long as they are equally high.
     * @param u Place at the border of its own cell, in cells
     * @returns World units by which the cell above is higher at a place than at the border
     */
    private riseBeyond(ground: GroundModel, x: number, z: number, u: number, v: number): number {
        const rx = Math.floor(x / TILE), ry = Math.floor(z / TILE);
        if ((Math.abs(x / TILE - u) < 1e-4 && Math.abs(z / TILE - v) < 1e-4) || rx < 0 || ry < 0 || rx >= ground.width || ry >= ground.height) {
            return 0;
        }
        ground.shownCorners(rx + ry * ground.width, this.beyond);
        return heightIn(this.beyond, x / TILE - rx, z / TILE - ry) - heightIn(this.beyond, u - rx, v - ry);
    }
}
