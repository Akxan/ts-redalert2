import * as THREE from "three";
import type { SpriteRef } from "../../core/SpriteBank";
const LANES = 4;
/** Slots are made of blocks of this many pixels. */
const BLOCK = 16;
/** Room for the picture of one piece, drawn again whenever it has turned. */
export interface Slot extends SpriteRef {
    readonly width: number;
    readonly height: number;
}
/** Pictures that change all the time, packed like those of the `SpriteBank`: four pixels per texel. */
export class PoseAtlas {
    readonly texture: THREE.DataTexture;
    readonly data: Uint8Array;
    private columns: number;
    private rows: number;
    private used: Uint8Array;
    constructor(readonly width: number, height: number) {
        this.data = new Uint8Array(width * height);
        this.columns = width / BLOCK;
        this.rows = height / BLOCK;
        this.used = new Uint8Array(this.columns * this.rows);
        this.texture = new THREE.DataTexture(this.data, width / LANES, height, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter;
        this.texture.generateMipmaps = false;
        this.texture.colorSpace = THREE.NoColorSpace;
    }
    /** Length of the side of a slot that has at least so many pixels. */
    fit(size: number): number {
        return Math.ceil(size / BLOCK) * BLOCK;
    }
    /** Undefined when there is no room. */
    take(width: number, height: number): Slot | undefined {
        const across = Math.ceil(width / BLOCK);
        const down = Math.ceil(height / BLOCK);
        for (let row = 0; row + down <= this.rows; row++) {
            for (let column = 0; column + across <= this.columns; column++) {
                const blocked = this.findBlocked(column, row, across, down);
                if (blocked < 0) {
                    this.mark(column, row, across, down, 1);
                    return createSlot(column * BLOCK, row * BLOCK, across * BLOCK, down * BLOCK);
                }
                column = blocked;
            }
        }
        return undefined;
    }
    free({ x, y, width, height }: Slot): void {
        this.mark(x[0] / BLOCK, y[0] / BLOCK, width / BLOCK, height / BLOCK, 0);
    }
    dispose(): void {
        this.texture.dispose();
    }
    /** Last column that is taken, -1 if all of it is free. */
    private findBlocked(column: number, row: number, across: number, down: number): number {
        for (let x = column + across - 1; x >= column; x--) {
            for (let y = row; y < row + down; y++) {
                if (this.used[x + y * this.columns]) {
                    return x;
                }
            }
        }
        return -1;
    }
    private mark(column: number, row: number, across: number, down: number, value: number): void {
        for (let y = row; y < row + down; y++) {
            this.used.fill(value, column + y * this.columns, column + across + y * this.columns);
        }
    }
}
function createSlot(x: number, y: number, width: number, height: number): Slot {
    const only = (value: number) => Uint16Array.of(value);
    return { name: "pose", frames: 1, variants: 1, lift: 0, width, height, x: only(x), y: only(y), w: only(width), h: only(height), tone: Float32Array.of(0) };
}
