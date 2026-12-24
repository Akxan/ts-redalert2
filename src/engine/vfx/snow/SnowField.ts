import * as THREE from "three";
import { TextureParts } from "@/engine/gfx/TextureParts";
import { Coords } from "@/game/Coords";
import type { GroundModel } from "../core/GroundModel";
/** Cells along the side of a tile, each a bit wider than a metre. */
export const SNOW_CELLS = 4;
export const SNOW_CELL = Coords.LEPTONS_PER_TILE / SNOW_CELLS;
/** Cells along the side of a block. A block is worked on as a whole or sleeps as a whole. */
export const BLOCK = 16;
export const BLOCK_SIZE = BLOCK * SNOW_CELL;
const CHANNELS = 4;
/** What the texture holds, see `SnowLand` for the shader's side of it. */
export enum Channel {
    /** 128 = as much snow as everywhere, 0 = all of it was blown away, 255 = a thick new layer. */
    Level = 0,
    /** 255 = just melted and wet, below 128 = frozen again to a crust that gets lost, 0 = nothing. */
    Melted = 1,
    /** The way of the air that did it (x, z), 128 = none. */
    WayX = 2,
    WayZ = 3
}
/** Steps of the texture for all the snow of a place. */
export const FULL = 127;
export const EVEN = 128;
const UPLOAD_SECONDS = 0.09;
/** Rows of the texture that are sent to the graphics card in a frame at most. The others wait for the next one. */
const MOST_ROWS = 120;
/**
 * What moving air has done to the snow on the ground, for the whole map: where it was blown away, where it was dropped again,
 * where heat has melted it. It is one picture that the land of the 3D view reads, and stays when the view moves on. The shader of
 * the land has no texture to spare, so the picture of the buildings lies in a strip below it, one value per tile.
 */
export class SnowField {
    readonly texture: THREE.DataTexture;
    readonly width: number;
    readonly height: number;
    /** Blocks along the map. */
    readonly columns: number;
    readonly rows: number;
    readonly data: Uint8Array;
    /** 1 for blocks that hold anything. */
    private readonly marked: Uint8Array;
    private markedCount = 0;
    private readonly parts: TextureParts;
    /** Columns of each row that have changed since the last upload. */
    private readonly from: Int16Array;
    private readonly to: Int16Array;
    private isChanged = false;
    private clock = 0;
    private sendRow = 0;
    /** Rounds steps that are smaller than one up now and then, so that slow changes are not lost. */
    private dither = 0;
    constructor(ground: GroundModel) {
        this.width = ground.width * SNOW_CELLS;
        this.height = ground.height * SNOW_CELLS;
        this.columns = Math.ceil(this.width / BLOCK);
        this.rows = Math.ceil(this.height / BLOCK);
        this.data = new Uint8Array(this.width * (this.height + ground.height) * CHANNELS);
        this.marked = new Uint8Array(this.columns * this.rows);
        this.from = new Int16Array(this.height).fill(this.width);
        this.to = new Int16Array(this.height).fill(-1);
        this.reset();
        this.texture = new THREE.DataTexture(this.data, this.width, this.height + ground.height, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        this.texture.colorSpace = THREE.NoColorSpace;
        this.parts = new TextureParts(this.texture);
    }
    /** Is there anything on it? */
    get isUsed(): boolean {
        return this.markedCount > 0;
    }
    isMarked(block: number): boolean {
        return this.marked[block] > 0;
    }
    /** Number of the cell at a place, -1 outside of the map. */
    cellAt(x: number, z: number): number {
        const column = Math.floor(x / SNOW_CELL), row = Math.floor(z / SNOW_CELL);
        return column < 0 || row < 0 || column >= this.width || row >= this.height ? -1 : column + row * this.width;
    }
    /** -1 = everything was blown away .. 0 = as everywhere .. 1 = a thick new layer. */
    levelAt(x: number, z: number): number {
        const cell = this.cellAt(x, z);
        return cell < 0 ? 0 : (this.data[cell * CHANNELS] - EVEN) / FULL;
    }
    /** Changes a value by a part of a step, up or down. @param cell From `cellAt` */
    nudge(cell: number, channel: Channel, value: number): void {
        this.dither = (this.dither + 0.618034) % 1;
        const next = Math.min(255, Math.max(0, Math.floor(value + this.dither))), i = cell * CHANNELS + channel;
        if (this.data[i] !== next) {
            this.data[i] = next;
            this.touch(cell);
        }
    }
    /** Air that ran this way (length 1 or less) took or brought the snow here. @param share How much of the old way it hides, 0..1 */
    point(cell: number, wayX: number, wayZ: number, share: number): void {
        const { data } = this, i = cell * CHANNELS;
        data[i + Channel.WayX] = Math.round(data[i + Channel.WayX] + (EVEN + wayX * FULL - data[i + Channel.WayX]) * share);
        data[i + Channel.WayZ] = Math.round(data[i + Channel.WayZ] + (EVEN + wayZ * FULL - data[i + Channel.WayZ]) * share);
        this.touch(cell);
    }
    /**
     * Snow comes down there, softly spread around the place.
     * @param amount Sum of what the cells get, 1 = one full cell
     */
    drop(x: number, z: number, radius: number, amount: number, most = 1): void {
        const { width, height, data } = this, reach = Math.max(1, radius / SNOW_CELL), middleX = x / SNOW_CELL - 0.5, middleZ = z / SNOW_CELL - 0.5;
        const each = amount * FULL * 3 / (Math.PI * reach * reach), top = EVEN + FULL * most;
        const lastRow = Math.min(height - 1, Math.floor(middleZ + reach)), lastColumn = Math.min(width - 1, Math.floor(middleX + reach));
        for (let row = Math.max(0, Math.ceil(middleZ - reach)); row <= lastRow; row++) {
            for (let column = Math.max(0, Math.ceil(middleX - reach)); column <= lastColumn; column++) {
                const near = 1 - Math.hypot(column - middleX, row - middleZ) / reach, cell = column + row * width, level = data[cell * CHANNELS];
                if (near > 0 && level < top) {
                    // The thicker it is already, the more of it finds no hold.
                    this.nudge(cell, Channel.Level, Math.min(top, level + each * near * Math.min(1, (top - level) / 60)));
                }
            }
        }
    }
    /** The opposite of `drop`: the wind scoops it out there. @param most Down to which level, 1 = to the bare ground. (wayX, wayZ) is the way of the wind */
    dig(x: number, z: number, radius: number, amount: number, most: number, wayX: number, wayZ: number): void {
        const { width, height, data } = this, reach = Math.max(1, radius / SNOW_CELL), middleX = x / SNOW_CELL - 0.5, middleZ = z / SNOW_CELL - 0.5;
        const each = amount * FULL * 3 / (Math.PI * reach * reach), floor = EVEN - FULL * most;
        const lastRow = Math.min(height - 1, Math.floor(middleZ + reach)), lastColumn = Math.min(width - 1, Math.floor(middleX + reach));
        for (let row = Math.max(0, Math.ceil(middleZ - reach)); row <= lastRow; row++) {
            for (let column = Math.max(0, Math.ceil(middleX - reach)); column <= lastColumn; column++) {
                const near = 1 - Math.hypot(column - middleX, row - middleZ) / reach, cell = column + row * width, level = data[cell * CHANNELS];
                if (near > 0 && level > floor) {
                    this.nudge(cell, Channel.Level, Math.max(floor, level - each * near));
                    this.point(cell, wayX, wayZ, 0.3);
                }
            }
        }
    }
    /** Goes through the cells of a block. @param visit Gets the cell and the middle of it in the world. @returns whether anything is left there */
    forBlock(block: number, visit: (cell: number, x: number, z: number, column: number, row: number) => void): void {
        const { width, height, columns } = this, left = (block % columns) * BLOCK, top = Math.floor(block / columns) * BLOCK;
        const right = Math.min(width, left + BLOCK), bottom = Math.min(height, top + BLOCK);
        for (let row = top; row < bottom; row++) {
            for (let column = left; column < right; column++) {
                visit(column + row * width, (column + 0.5) * SNOW_CELL, (row + 0.5) * SNOW_CELL, column - left, row - top);
            }
        }
    }
    /** The block may be as untouched ground again: it sleeps from now on. */
    release(block: number): void {
        if (this.marked[block]) {
            this.marked[block] = 0;
            this.markedCount--;
        }
    }
    /** How much of a tile a building covers, 0..255. Call `sendBuilt` after the last one. */
    setBuilt(tileX: number, tileZ: number, value: number): void {
        this.data[(tileX + (this.height + tileZ) * this.width) * CHANNELS] = value;
    }
    sendBuilt(): void {
        this.parts.sendAll();
    }
    /** @param seconds Real ones */
    update(seconds: number): void {
        this.clock += seconds;
        if (!this.sendRow) {
            if (!this.isChanged || this.clock < UPLOAD_SECONDS) {
                return;
            }
            this.clock = 0;
            this.isChanged = false;
        }
        const { from, to, width, height, parts } = this;
        for (let sent = 0; this.sendRow < height && sent < MOST_ROWS; this.sendRow++) {
            const row = this.sendRow;
            if (to[row] >= from[row]) {
                parts.add((from[row] + row * width) * CHANNELS, (to[row] - from[row] + 1) * CHANNELS);
                from[row] = width;
                to[row] = -1;
                sent++;
            }
        }
        if (this.sendRow === height) {
            this.sendRow = 0;
        }
    }
    /** All snow lies as if nothing had happened. */
    clear(): void {
        if (this.markedCount) {
            this.reset();
            this.parts.sendAll();
        }
    }
    /** Call after the GL context was lost. */
    invalidate(): void {
        this.parts.sendAll();
    }
    dispose(): void {
        this.texture.dispose();
    }
    private reset(): void {
        const { data, width, height } = this;
        for (let i = 0; i < width * height * CHANNELS; i += CHANNELS) {
            data[i] = data[i + Channel.WayX] = data[i + Channel.WayZ] = EVEN;
            data[i + Channel.Melted] = 0;
        }
        this.marked.fill(0);
        this.markedCount = 0;
        this.from.fill(this.width);
        this.to.fill(-1);
        this.isChanged = false;
        this.sendRow = 0;
    }
    private touch(cell: number): void {
        const { width, from, to, marked } = this, row = Math.floor(cell / width), column = cell - row * width;
        from[row] = Math.min(from[row], column);
        to[row] = Math.max(to[row], column);
        this.isChanged = true;
        const block = (column >> 4) + (row >> 4) * this.columns;
        if (!marked[block]) {
            marked[block] = 1;
            this.markedCount++;
        }
    }
}
