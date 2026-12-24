import type { Place } from "../solid/Solid";
/** Empty cells around everything, so that each cell has neighbours. */
export const MARGIN = 3;
/** Voxels that something may reach into the ground. */
const DEPTH = 3;
/** Cells around the place on the ground where something stands, 0 = empty. One cell is one voxel. */
export class VoxelGrid {
    readonly cells: Uint8Array;
    /** Cells from one row and from one layer to the next. */
    readonly row: number;
    readonly layer: number;
    /** Neighbours of a cell within two cells of it, and the nearest 6 and 26 of them. */
    readonly near: readonly number[];
    readonly sides: readonly number[];
    readonly around: readonly number[];
    private middle: number;
    constructor(readonly radius: number, readonly height: number) {
        this.middle = radius + MARGIN;
        this.row = this.middle * 2 + 1;
        this.layer = this.row * this.row;
        this.cells = new Uint8Array(this.layer * (height + DEPTH + MARGIN * 2));
        this.near = this.getBall(4);
        this.around = this.getBall(3);
        this.sides = this.getBall(1);
    }
    /** Lowest layer that can be filled. */
    get bottom(): number {
        return -DEPTH;
    }
    find(x: number, y: number, z: number): number {
        return x + this.middle + (y + this.middle) * this.row + (z + DEPTH + MARGIN) * this.layer;
    }
    locate(cell: number): Place {
        const { row, layer, middle } = this;
        return { x: (cell % row) - middle, y: Math.floor((cell % layer) / row) - middle, z: Math.floor(cell / layer) - DEPTH - MARGIN };
    }
    /** Steps to all cells whose distance is not larger than the root of `reach`. */
    getBall(reach: number): number[] {
        const steps: number[] = [];
        const most = Math.floor(Math.sqrt(reach));
        for (let z = -most; z <= most; z++) {
            for (let y = -most; y <= most; y++) {
                for (let x = -most; x <= most; x++) {
                    const distance = x * x + y * y + z * z;
                    if (distance && distance <= reach) {
                        steps.push(x + y * this.row + z * this.layer);
                    }
                }
            }
        }
        return steps;
    }
    /** Cells for which `isPart` is true and that touch each other, with gaps of one cell at most. The largest group comes first. */
    findGroups(cells: readonly number[], isPart: (cell: number) => boolean): number[][] {
        const seen = new Set<number>();
        const groups: number[][] = [];
        for (const start of cells) {
            if (seen.has(start) || !isPart(start)) {
                continue;
            }
            const group = [start];
            seen.add(start);
            for (let n = 0; n < group.length; n++) {
                for (const step of this.near) {
                    const next = group[n] + step;
                    if (!seen.has(next) && isPart(next)) {
                        seen.add(next);
                        group.push(next);
                    }
                }
            }
            groups.push(group);
        }
        return groups.sort((a, b) => b.length - a.length);
    }
}
