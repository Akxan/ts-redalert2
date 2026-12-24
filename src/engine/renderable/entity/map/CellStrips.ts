import * as THREE from "three";
import { getPictureRotation } from "@/engine/gfx/facing";
import { sendVertices } from "@/engine/gfx/sendVertices";
/** A strip is 480 pixels high: two or three of them cover the screen, each with one draw call. */
const STRIP_ROWS = 32;
/** The visible part of a strip is chosen in steps of 240 pixels, so scrolling rarely changes it. */
const BLOCK_COLUMNS = 8;
/** Covers the tenth of a pixel by which the world scene is shifted, and rounding. */
const VIEW_MARGIN = 16;
/** With more ranges than this a full upload is cheaper, and they cannot pile up while nothing is drawn. */
const MAX_UPLOAD_RANGES = 128;
export interface CellSource {
    /** `rx - ry` of every cell, in drawing order. */
    columns: ArrayLike<number>;
    /** `rx + ry` of every cell. */
    rows: ArrayLike<number>;
    /** World positions, the same number of vertices for every cell. */
    positions: Float32Array;
    /** Vertices of one cell that make its triangles. */
    triangles: readonly number[];
}
export interface CellStrip {
    readonly number: number;
    readonly mesh: THREE.Mesh;
    /** In drawing order. */
    readonly cells: Uint32Array;
    /** In memory order: cells that are close to each other on the screen are neighbours. */
    readonly cellAtSlot: Uint32Array;
    /** First slot of every block, plus the end. */
    readonly blockStart: Uint32Array;
    readonly index: THREE.BufferAttribute;
    bottom: number;
    top: number;
    isIndexStale: boolean;
}
interface SpriteVertices {
    getAttribute(name: string): { array: ArrayLike<number> };
}
/** The outer corners of a geometry made by `SpriteUtils.createSpriteGeometry`, without its fold in the middle. */
export function readSpriteCorners(geometry: SpriteVertices, name: string, itemSize: number): Float32Array {
    const { array } = geometry.getAttribute(name);
    return Float32Array.from([0, 5, 2, 7].flatMap((vertex) => Array.from({ length: itemSize }, (_, i) => array[vertex * itemSize + i])));
}
export const CORNER_TRIANGLES = [0, 2, 1, 2, 3, 1];
/** Per cell data. Only what changed is sent to the graphics card, and only when its strip is drawn. */
export class CellAttribute {
    private readonly parts: THREE.BufferAttribute[];
    private readonly needsAll: boolean[] = [];
    /** Values of one cell. */
    private readonly size: number;
    constructor(private readonly strips: CellStrips, name: string, itemSize: number) {
        this.size = strips.verticesPerCell * itemSize;
        this.parts = strips.strips.map(({ mesh, cells, number }) => {
            const part = new THREE.BufferAttribute(new Float32Array(cells.length * this.size), itemSize);
            part.setUsage(THREE.DynamicDrawUsage);
            part.onUpload(() => (this.needsAll[number] = false));
            mesh.geometry.setAttribute(name, part);
            this.needsAll.push(true);
            return part;
        });
    }
    /** Copies the values of all vertices of the cell. */
    set(cell: number, values: Float32Array, offset: number): void {
        const { size } = this, { array } = this.parts[this.strips.stripOf[cell]];
        const start = this.strips.slotOf[cell] * size;
        for (let i = 0; i < size; i++) {
            array[start + i] = values[offset + i];
        }
    }
    /** Gives all vertices of the cell the same colour. */
    fill(cell: number, r: number, g: number, b: number): void {
        const { size } = this, { array } = this.parts[this.strips.stripOf[cell]];
        const start = this.strips.slotOf[cell] * size;
        for (let i = start; i < start + size; i += 3) {
            array[i] = r;
            array[i + 1] = g;
            array[i + 2] = b;
        }
    }
    uploadCell(cell: number): void {
        this.upload(this.strips.stripOf[cell], this.strips.slotOf[cell], 1);
    }
    upload(strip: number, firstSlot: number, slots: number): void {
        const part = this.parts[strip];
        part.needsUpdate = true;
        if (this.needsAll[strip]) {
            return;
        }
        if (part.updateRanges.length >= MAX_UPLOAD_RANGES) {
            part.clearUpdateRanges();
            this.needsAll[strip] = true;
            return;
        }
        part.addUpdateRange(firstSlot * this.size, slots * this.size);
    }
}
/**
 * One sprite per map cell, cut into horizontal strips of the screen.
 * Draws only what the camera sees, always in the order of the source, so overlaps look the same as in one big mesh.
 */
export class CellStrips extends THREE.Object3D {
    readonly strips: CellStrip[];
    readonly verticesPerCell: number;
    readonly stripOf: Uint16Array;
    readonly slotOf: Uint32Array;
    /** Leaves out cells without visible pixels. Call `invalidateCell` when the answer changes. */
    isCellDrawn?: (cell: number) => boolean;
    /** Called before a strip is drawn with these blocks. */
    onShow?: (strip: CellStrip, firstBlock: number, lastBlock: number) => void;
    private readonly blockOf: Uint16Array;
    private readonly blockLeft: Float64Array;
    private readonly blockRight: Float64Array;
    private readonly triangles: readonly number[];
    private readonly axisX = new THREE.Vector3(1, 0, 0);
    private readonly axisY = new THREE.Vector3(0, 1, 0);
    private firstBlock = 0;
    private lastBlock = -1;
    private readonly view = { left: NaN, right: NaN, bottom: NaN, top: NaN };
    private isStale = true;
    constructor(private readonly camera: THREE.Camera, material: THREE.Material, renderOrder: number, source: CellSource) {
        super();
        this.matrixAutoUpdate = false;
        const rotation = getPictureRotation(camera);
        this.axisX.applyEuler(rotation);
        this.axisY.applyEuler(rotation);
        this.triangles = source.triangles;
        const count = source.columns.length;
        this.verticesPerCell = count ? source.positions.length / 3 / count : 0;
        this.stripOf = new Uint16Array(count);
        this.slotOf = new Uint32Array(count);
        this.blockOf = new Uint16Array(count);
        let minRow = Infinity, maxRow = -Infinity, minColumn = Infinity, maxColumn = -Infinity;
        for (let cell = 0; cell < count; cell++) {
            minRow = Math.min(minRow, source.rows[cell]);
            maxRow = Math.max(maxRow, source.rows[cell]);
            minColumn = Math.min(minColumn, source.columns[cell]);
            maxColumn = Math.max(maxColumn, source.columns[cell]);
        }
        const blockCount = count ? Math.floor((maxColumn - minColumn) / BLOCK_COLUMNS) + 1 : 0;
        this.blockLeft = new Float64Array(blockCount).fill(Infinity);
        this.blockRight = new Float64Array(blockCount).fill(-Infinity);
        const cellsByStrip: number[][] = Array.from({ length: count ? Math.floor((maxRow - minRow) / STRIP_ROWS) + 1 : 0 }, () => []);
        for (let cell = 0; cell < count; cell++) {
            this.blockOf[cell] = Math.floor((source.columns[cell] - minColumn) / BLOCK_COLUMNS);
            cellsByStrip[Math.floor((source.rows[cell] - minRow) / STRIP_ROWS)].push(cell);
        }
        this.strips = cellsByStrip.filter((cells) => cells.length).map((cells, number) => this.createStrip(cells, number, blockCount, material, renderOrder, source.positions));
    }
    getBlock(cell: number): number {
        return this.blockOf[cell];
    }
    invalidateCell(cell: number): void {
        this.strips[this.stripOf[cell]].isIndexStale = true;
        this.isStale = true;
    }
    /** Puts a cell somewhere else. Its strip and block grow with it and never shrink. */
    moveCell(cell: number, positions: ArrayLike<number>): void {
        const { axisX, axisY, verticesPerCell } = this, strip = this.strips[this.stripOf[cell]], block = this.blockOf[cell];
        const attribute = strip.mesh.geometry.getAttribute("position") as THREE.BufferAttribute, first = this.slotOf[cell] * verticesPerCell;
        for (let vertex = 0; vertex < verticesPerCell; vertex++) {
            const x = positions[vertex * 3], y = positions[vertex * 3 + 1], z = positions[vertex * 3 + 2];
            attribute.setXYZ(first + vertex, x, y, z);
            const screenX = x * axisX.x + y * axisX.y + z * axisX.z, screenY = x * axisY.x + y * axisY.y + z * axisY.z;
            this.blockLeft[block] = Math.min(this.blockLeft[block], screenX);
            this.blockRight[block] = Math.max(this.blockRight[block], screenX);
            strip.bottom = Math.min(strip.bottom, screenY);
            strip.top = Math.max(strip.top, screenY);
        }
        sendVertices(attribute, first, first + verticesPerCell);
        this.isStale = true;
    }
    /** Runs `onShow` again before the next frame. */
    invalidate(): void {
        this.isStale = true;
    }
    /** Three.js and WorldScene come here right after the camera has moved. */
    updateMatrixWorld(force?: boolean): void {
        super.updateMatrixWorld(force);
        if (this.updateView() || this.isStale) {
            this.isStale = false;
            this.showVisibleStrips();
        }
    }
    dispose(): void {
        for (const { mesh } of this.strips) {
            mesh.geometry.dispose();
        }
    }
    private createStrip(cells: number[], number: number, blockCount: number, material: THREE.Material, renderOrder: number, source: Float32Array): CellStrip {
        const blockStart = new Uint32Array(blockCount + 1);
        for (const cell of cells) {
            blockStart[this.blockOf[cell] + 1]++;
        }
        for (let block = 0; block < blockCount; block++) {
            blockStart[block + 1] += blockStart[block];
        }
        const nextSlot = blockStart.slice();
        const cellAtSlot = new Uint32Array(cells.length);
        const { axisX, axisY, verticesPerCell } = this;
        const positions = new Float32Array(cells.length * verticesPerCell * 3);
        let bottom = Infinity, top = -Infinity;
        for (const cell of cells) {
            const block = this.blockOf[cell], slot = nextSlot[block]++;
            this.stripOf[cell] = number;
            this.slotOf[cell] = slot;
            cellAtSlot[slot] = cell;
            for (let vertex = 0; vertex < verticesPerCell; vertex++) {
                const from = (cell * verticesPerCell + vertex) * 3, to = (slot * verticesPerCell + vertex) * 3;
                const x = positions[to] = source[from];
                const y = positions[to + 1] = source[from + 1];
                const z = positions[to + 2] = source[from + 2];
                const screenX = x * axisX.x + y * axisX.y + z * axisX.z;
                const screenY = x * axisY.x + y * axisY.y + z * axisY.z;
                this.blockLeft[block] = Math.min(this.blockLeft[block], screenX);
                this.blockRight[block] = Math.max(this.blockRight[block], screenX);
                bottom = Math.min(bottom, screenY);
                top = Math.max(top, screenY);
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        const IndexArray = cells.length * verticesPerCell > 65535 ? Uint32Array : Uint16Array;
        const index = new THREE.BufferAttribute(new IndexArray(cells.length * this.triangles.length), 1);
        index.setUsage(THREE.DynamicDrawUsage);
        geometry.setIndex(index);
        // Strips are sorted by their order alone, so nobody needs the real bounds.
        geometry.boundingSphere = new THREE.Sphere();
        const mesh = new THREE.Mesh(geometry, material);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.renderOrder = renderOrder + number * 1e-6;
        this.add(mesh);
        return { number, mesh, cells: Uint32Array.from(cells), cellAtSlot, blockStart, index, bottom, top, isIndexStale: true };
    }
    /** Returns true when the camera sees another part of the plane of the screen. */
    private updateView(): boolean {
        const { view, axisX, axisY } = this;
        const camera = this.camera as THREE.OrthographicCamera;
        const at = camera.matrixWorld.elements, own = this.matrixWorld.elements;
        let left = -Infinity, right = Infinity, bottom = -Infinity, top = Infinity;
        const isKnownAngle = camera.isOrthographicCamera &&
            Math.abs(at[0] - axisX.x) + Math.abs(at[1] - axisX.y) + Math.abs(at[2] - axisX.z) +
                Math.abs(at[4] - axisY.x) + Math.abs(at[5] - axisY.y) + Math.abs(at[6] - axisY.z) < 1e-5;
        if (isKnownAngle) {
            const x = at[12] - own[12], y = at[13] - own[13], z = at[14] - own[14];
            const centerX = x * axisX.x + y * axisX.y + z * axisX.z + (camera.left + camera.right) / 2;
            const centerY = x * axisY.x + y * axisY.y + z * axisY.z + (camera.top + camera.bottom) / 2;
            const halfWidth = (camera.right - camera.left) / 2 / camera.zoom + VIEW_MARGIN;
            const halfHeight = (camera.top - camera.bottom) / 2 / camera.zoom + VIEW_MARGIN;
            left = centerX - halfWidth;
            right = centerX + halfWidth;
            bottom = centerY - halfHeight;
            top = centerY + halfHeight;
        }
        if (left === view.left && right === view.right && bottom === view.bottom && top === view.top) {
            return false;
        }
        view.left = left;
        view.right = right;
        view.bottom = bottom;
        view.top = top;
        return true;
    }
    private showVisibleStrips(): void {
        const { view, blockLeft, blockRight } = this;
        let first = 0, last = blockLeft.length - 1;
        while (first <= last && blockRight[first] < view.left) {
            first++;
        }
        while (last >= first && blockLeft[last] > view.right) {
            last--;
        }
        const isWindowMoved = first !== this.firstBlock || last !== this.lastBlock;
        this.firstBlock = first;
        this.lastBlock = last;
        for (const strip of this.strips) {
            if (isWindowMoved) {
                strip.isIndexStale = true;
            }
            const isVisible = first <= last && strip.top >= view.bottom && strip.bottom <= view.top;
            if (isVisible) {
                this.onShow?.(strip, first, last);
                if (strip.isIndexStale) {
                    this.buildIndex(strip);
                }
            }
            strip.mesh.visible = isVisible && strip.mesh.geometry.drawRange.count > 0;
        }
    }
    private buildIndex(strip: CellStrip): void {
        const { triangles, blockOf, slotOf, firstBlock, lastBlock, verticesPerCell, isCellDrawn } = this;
        const { cells, index } = strip;
        const array = index.array as Uint16Array | Uint32Array;
        let length = 0;
        for (let i = 0; i < cells.length; i++) {
            const cell = cells[i], block = blockOf[cell];
            if (block < firstBlock || block > lastBlock || isCellDrawn && !isCellDrawn(cell)) {
                continue;
            }
            const base = slotOf[cell] * verticesPerCell;
            for (let k = 0; k < triangles.length; k++) {
                array[length++] = base + triangles[k];
            }
        }
        strip.isIndexStale = false;
        strip.mesh.geometry.setDrawRange(0, length);
        index.clearUpdateRanges();
        if (length) {
            index.addUpdateRange(0, length);
            index.needsUpdate = true;
        }
    }
}
