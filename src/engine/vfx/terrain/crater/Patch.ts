import type { CellBox } from "../PageWork";
import type { TerrainGrid } from "../TerrainGrid";
import { CELL, PAGE, STRIDE, type TerrainPage } from "../TerrainPage";
/** A rectangle of cells that is copied out of all pages it touches, to work on it as one piece. Counts cells of the map. */
export class Patch {
    /** Its part of the page that is visited. */
    private static readonly box: CellBox = { left: 0, right: 0, top: 0, bottom: 0 };
    readonly width: number;
    readonly height: number;
    constructor(readonly left: number, readonly top: number, right: number, bottom: number) {
        this.width = right - left + 1;
        this.height = bottom - top + 1;
    }
    static around(x: number, z: number, reach: number): Patch {
        return new Patch(Math.floor((x - reach) / CELL), Math.floor((z - reach) / CELL), Math.floor((x + reach) / CELL), Math.floor((z + reach) / CELL));
    }
    get size(): number {
        return this.width * this.height;
    }
    contains(x: number, z: number): boolean {
        const column = Math.floor(x / CELL) - this.left;
        const row = Math.floor(z / CELL) - this.top;
        return column >= 0 && row >= 0 && column < this.width && row < this.height;
    }
    overlaps({ left, top, width, height }: Patch): boolean {
        return left < this.left + this.width && this.left < left + width && top < this.top + this.height && this.top < top + height;
    }
    /** The smallest patch that holds both. */
    joinedWith({ left, top, width, height }: Patch): Patch {
        return new Patch(
            Math.min(left, this.left), Math.min(top, this.top),
            Math.max(left + width, this.left + this.width) - 1, Math.max(top + height, this.top + this.height) - 1,
        );
    }
    /** The part that both have, empty if there is none. */
    sharedWith({ left, top, width, height }: Patch): Patch {
        return new Patch(
            Math.max(left, this.left), Math.max(top, this.top),
            Math.min(left + width, this.left + this.width) - 1, Math.min(top + height, this.top + this.height) - 1,
        );
    }
    /** @param otherwise Value of cells without a page */
    load(grid: TerrainGrid, field: (page: TerrainPage) => Float32Array | Uint8Array, target: Float32Array | Uint8Array, otherwise: number = 0): void {
        target.fill(otherwise, 0, this.size);
        this.forPages(grid, (page, box) => {
            const source = field(page);
            const at = this.getShift(page);
            for (let row = box.top; row <= box.bottom; row++) {
                const shift = at + row * (this.width - STRIDE);
                for (let i = box.left + row * STRIDE; i <= box.right + row * STRIDE; i++) {
                    target[i + shift] = source[i];
                }
            }
        });
    }
    store(grid: TerrainGrid, field: (page: TerrainPage) => Float32Array, source: Float32Array): void {
        this.forPages(grid, (page, box) => {
            const target = field(page);
            const at = this.getShift(page);
            for (let row = box.top; row <= box.bottom; row++) {
                const shift = at + row * (this.width - STRIDE);
                for (let i = box.left + row * STRIDE; i <= box.right + row * STRIDE; i++) {
                    target[i] = source[i + shift];
                }
            }
        });
    }
    /** What has to be added to the number of a cell in row 0 of a page to get its number here. */
    private getShift(page: TerrainPage): number {
        return page.px * PAGE - 1 - this.left + (page.pz * PAGE - 1 - this.top) * this.width;
    }
    /** @param visit Gets the cells of the page that lie in the patch too, only for this call */
    forPages(grid: TerrainGrid, visit: (page: TerrainPage, box: CellBox) => void): void {
        const right = Math.floor((this.left + this.width - 1) / PAGE);
        const bottom = Math.floor((this.top + this.height - 1) / PAGE);
        for (let pz = Math.floor(this.top / PAGE); pz <= bottom; pz++) {
            for (let px = Math.floor(this.left / PAGE); px <= right; px++) {
                const page = grid.pageAt((px + 0.5) * PAGE * CELL, (pz + 0.5) * PAGE * CELL);
                if (page) {
                    const { box } = Patch;
                    box.left = Math.max(1, this.left - px * PAGE + 1);
                    box.right = Math.min(PAGE, this.left + this.width - px * PAGE);
                    box.top = Math.max(1, this.top - pz * PAGE + 1);
                    box.bottom = Math.min(PAGE, this.top + this.height - pz * PAGE);
                    visit(page, box);
                }
            }
        }
    }
    /** Calls `visit` with the part of each row that lies in one page: its first cell there, its length and its first cell here. */
    forRows(grid: TerrainGrid, visit: (page: TerrainPage, from: number, count: number, at: number) => void): void {
        this.forPages(grid, (page) => {
            const column = Math.max(0, page.px * PAGE - this.left);
            const count = Math.min(this.width, (page.px + 1) * PAGE - this.left) - column;
            const last = count > 0 ? Math.min(this.height, (page.pz + 1) * PAGE - this.top) : 0;
            const first = this.left + column - page.px * PAGE + 1;
            for (let row = Math.max(0, page.pz * PAGE - this.top); row < last; row++) {
                visit(page, first + (this.top + row - page.pz * PAGE + 1) * STRIDE, count, column + row * this.width);
            }
        });
    }
}
