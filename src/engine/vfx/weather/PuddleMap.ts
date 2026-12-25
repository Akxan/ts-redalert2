import * as THREE from "three";
import type { TerrainSurface } from "../core/Terrain";
import { viewFrame } from "../core/ViewFrame";
import type { ViewWindow } from "../core/ViewWindow";
import { toClassicPlace } from "./places";
/** Cells along an edge. A power of two, enough for a 4K screen. */
export const PUDDLE_CELLS = 512;
/** Size of a cell in map pixels. */
export const PUDDLE_CELL_WIDTH = 8;
export const PUDDLE_CELL_HEIGHT = 4;
/** Steps of the texture for a world unit of depth. The film on wet ground, thinner than one unit, does not count. */
export const PUDDLE_STEPS = 12;
/** Water that is deep enough for ripples, in world units above that film. */
export const RIPPLE_DEPTH = 0.3;
/** Water that is deep enough for rings, as a value of the texture from 0 to 1. */
export const RING_DEPTH = PUDDLE_STEPS / 255;
/** Values of the second channel: untouched ground and bare earth. Pits are lower by their depth in world units, in the 3D view by that of what is seen in them: the bottom or a pool. */
export const UNTOUCHED = 255;
export const BARE = 200;
/** Ground this much lower than its surroundings is a pit: one looks into it from the side and sees what is further back. */
export const PIT_DEPTH = 6;
/** World units that a line of sight goes back along both ground axes while it sinks by one. */
const SLANT = Math.sqrt(1.5);
/** World units from one look into a pit to the next deeper one. */
const LOOK_STEP = 10;
const UPLOAD_SECONDS = 0.12;
/** Cells along the edge of a block, and blocks along the edge of the table of those that have water in or next to them. */
const BLOCK_SHIFT = 3;
export const PUDDLE_BLOCK = 1 << BLOCK_SHIFT;
export const PUDDLE_BLOCKS = PUDDLE_CELLS >> BLOCK_SHIFT;
const CELL_BITS = Math.log2(PUDDLE_CELLS), BLOCK_BITS = Math.log2(PUDDLE_BLOCKS);
/** So many blocks to each side count as next to it: a tile reaches into its neighbours, and one looks into a pit from the side. */
const NEXT_X = 1, NEXT_Y = 2;
/** Cells that come into the view are looked up at once. When there are more than this, the whole view is gone through faster. */
const FRESH_CELLS = 2600;
const HURRY = 7;
const place = { x: 0, z: 0 };
/**
 * How deep the water is that one sees in the view, and how the ground is dug up there, looked up little by
 * little for the shaders. A cell keeps its texel while the view moves, the next one that shares it is `PUDDLE_CELLS` away.
 */
export class PuddleMap {
    readonly texture: THREE.DataTexture;
    /** 255 where ripples can be seen, one texel for each block of cells: what is drawn for them leaves out the rest of the view. */
    readonly wetBlocks: THREE.DataTexture;
    private readonly wetCells = new Uint8Array(PUDDLE_BLOCKS * PUDDLE_BLOCKS);
    private haveBlocksChanged = false;
    /** The cell in the upper left corner of what the texture shows. */
    readonly corner = new THREE.Vector2();
    private cells = new Uint8Array(PUDDLE_CELLS * PUDDLE_CELLS * 2);
    private left = 0;
    private top = 0;
    private cursor = 0;
    /** Cells to go through until everything in the view is known again. */
    private unknown = 0;
    private size = 0;
    private clock = 0;
    private changed = false;
    /** Cells with water that is deep enough for ripples. */
    private wet = 0;
    /** @param highest Height of the highest ground in pixels */
    constructor(private terrain: Pick<TerrainSurface, "waterAt" | "reliefAt" | "soilAt">, private view: ViewWindow, private highest: number) {
        this.wetBlocks = new THREE.DataTexture(new Uint8Array(PUDDLE_BLOCKS * PUDDLE_BLOCKS), PUDDLE_BLOCKS, PUDDLE_BLOCKS, THREE.RedFormat, THREE.UnsignedByteType);
        this.wetBlocks.colorSpace = THREE.NoColorSpace;
        this.wetBlocks.needsUpdate = true;
        for (let index = 0; index < PUDDLE_CELLS * PUDDLE_CELLS; index++) {
            this.put(index, 0, UNTOUCHED);
        }
        this.texture = new THREE.DataTexture(this.cells, PUDDLE_CELLS, PUDDLE_CELLS, THREE.RGFormat, THREE.UnsignedByteType);
        this.texture.colorSpace = THREE.NoColorSpace;
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping;
        this.texture.needsUpdate = true;
    }
    get isWet(): boolean {
        return this.wet > 0;
    }
    /** The ground has changed so much that everything in the view has to be looked up again soon. */
    hurry(): void {
        this.unknown = this.size;
    }
    /** @param lookups Number of cells to look up now */
    update(seconds: number, lookups: number): void {
        const view = this.view.classicBox;
        const columns = Math.min(PUDDLE_CELLS, Math.ceil((view.halfWidth * 2) / PUDDLE_CELL_WIDTH) + 1);
        const rows = Math.min(PUDDLE_CELLS, Math.ceil((view.halfHeight * 2 + this.highest) / PUDDLE_CELL_HEIGHT) + 1);
        const { left, top } = this;
        // From some sides more is seen than there is room for, then the middle counts.
        const across = Math.min(view.halfWidth, (PUDDLE_CELLS * PUDDLE_CELL_WIDTH) / 2), down = Math.min(view.halfHeight, (PUDDLE_CELLS * PUDDLE_CELL_HEIGHT) / 2);
        this.moveTo(Math.floor((view.centerX - across) / PUDDLE_CELL_WIDTH), Math.floor((view.centerY - down) / PUDDLE_CELL_HEIGHT));
        this.welcome(this.left - left, this.top - top, columns, rows);
        const count = this.unknown > 0 ? lookups * HURRY : lookups;
        this.unknown -= count;
        for (let i = 0; i < count; i++) {
            this.cursor = (this.cursor + 1) % (columns * rows);
            this.lookUp(this.left + (this.cursor % columns), this.top + Math.floor(this.cursor / columns));
        }
        this.clock += seconds;
        if (this.changed && this.clock > UPLOAD_SECONDS) {
            this.clock = 0;
            this.changed = false;
            this.corner.set(this.left, this.top);
            this.texture.needsUpdate = true;
            this.writeBlocks();
        }
    }
    dispose(): void {
        this.wetBlocks.dispose();
        this.texture.dispose();
    }
    private lookUp(column: number, row: number): void {
        const { x, z } = toClassicPlace((column + 0.5) * PUDDLE_CELL_WIDTH, (row + 0.5) * PUDDLE_CELL_HEIGHT, place);
        const { terrain } = this, { isSolid } = viewFrame;
        const relief = terrain.reliefAt(x, z);
        const isPit = relief < -PIT_DEPTH;
        // The 3D view shows a pit from every side: there the table holds what is at the place itself.
        const depth = isPit && !isSolid ? this.lookInto(x, z) : terrain.waterAt(x, z);
        const level = isSolid ? Math.min(relief + depth, -PIT_DEPTH - 1) : relief;
        const ground = isPit ? BARE + level : UNTOUCHED + (BARE - UNTOUCHED) * terrain.soilAt(x, z);
        this.put((column & (PUDDLE_CELLS - 1)) + (row & (PUDDLE_CELLS - 1)) * PUDDLE_CELLS, toByte((depth - 1) * PUDDLE_STEPS), toByte(ground));
    }
    /** Depth of the pool that is seen in a pit at this place, 0 where it is the wall. */
    private lookInto(x: number, z: number): number {
        for (let depth = LOOK_STEP; depth < BARE; depth += LOOK_STEP) {
            x -= SLANT * LOOK_STEP;
            z -= SLANT * LOOK_STEP;
            const water = this.terrain.waterAt(x, z);
            if (this.terrain.reliefAt(x, z) + water > -depth) {
                return water;
            }
        }
        return 0;
    }
    private put(index: number, depth: number, ground: number): void {
        const { cells } = this;
        if (cells[index * 2] !== depth || cells[index * 2 + 1] !== ground) {
            const more = Number(isRippled(depth)) - Number(isRippled(cells[index * 2]));
            if (more) {
                const block = ((index & (PUDDLE_CELLS - 1)) >> BLOCK_SHIFT) + (index >> CELL_BITS >> BLOCK_SHIFT) * PUDDLE_BLOCKS;
                this.wet += more;
                this.wetCells[block] += more;
                this.haveBlocksChanged = true;
            }
            cells[index * 2] = depth;
            cells[index * 2 + 1] = ground;
            this.changed = true;
        }
    }
    private writeBlocks(): void {
        if (!this.haveBlocksChanged) {
            return;
        }
        this.haveBlocksChanged = false;
        const { wetCells } = this, data = this.wetBlocks.image.data as Uint8Array, last = PUDDLE_BLOCKS - 1;
        data.fill(0);
        for (let block = 0; block < wetCells.length; block++) {
            for (let y = -NEXT_Y; wetCells[block] && y <= NEXT_Y; y++) {
                for (let x = -NEXT_X; x <= NEXT_X; x++) {
                    data[((block + x) & last) + (((block >> BLOCK_BITS) + y) & last) * PUDDLE_BLOCKS] = 255;
                }
            }
        }
        this.wetBlocks.needsUpdate = true;
    }
    /** Looks at the cells that have just come into the view. */
    private welcome(across: number, down: number, columns: number, rows: number): void {
        const { left, top } = this;
        const size = columns * rows;
        if (size !== this.size || Math.abs(across) * rows + Math.abs(down) * columns > FRESH_CELLS) {
            this.size = size;
            this.unknown = size;
            return;
        }
        for (let i = 0; i < Math.abs(across); i++) {
            for (let row = 0; row < rows; row++) {
                this.lookUp(across > 0 ? left + columns - 1 - i : left + i, top + row);
            }
        }
        for (let i = 0; i < Math.abs(down); i++) {
            for (let column = 0; column < columns; column++) {
                this.lookUp(left + column, down > 0 ? top + rows - 1 - i : top + i);
            }
        }
    }
    /** Forgets the cells that leave the texture, others come to their texels. */
    private moveTo(left: number, top: number): void {
        const across = left - this.left;
        const down = top - this.top;
        if (!across && !down) {
            return;
        }
        for (let i = Math.min(PUDDLE_CELLS, Math.abs(across)); i > 0; i--) {
            const column = (across > 0 ? left - i : left + i - 1) & (PUDDLE_CELLS - 1);
            for (let row = 0; row < PUDDLE_CELLS; row++) {
                this.put(column + row * PUDDLE_CELLS, 0, UNTOUCHED);
            }
        }
        for (let i = Math.min(PUDDLE_CELLS, Math.abs(down)); i > 0; i--) {
            const start = ((down > 0 ? top - i : top + i - 1) & (PUDDLE_CELLS - 1)) * PUDDLE_CELLS;
            for (let column = 0; column < PUDDLE_CELLS; column++) {
                this.put(start + column, 0, UNTOUCHED);
            }
        }
        this.left = left;
        this.top = top;
        this.changed = true;
    }
}
function isRippled(depth: number): boolean {
    return depth > RIPPLE_DEPTH * PUDDLE_STEPS;
}
function toByte(value: number): number {
    return Math.max(0, Math.min(255, Math.round(value)));
}
