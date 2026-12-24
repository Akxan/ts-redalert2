import * as THREE from "three";
import { BLOCK } from "../PageWork";
import { STRIDE, type TerrainPage } from "../TerrainPage";
import { HIGHEST_WAVE } from "./PoolWaves";
const LAYER_CELLS = STRIDE * STRIDE;
/** Loose earth of this thickness fills the byte. */
const LOOSE_FULL = 16;
/** A wave of height 0. */
export const WAVE_ZERO = 128;
export const WAVE_SCALE = (WAVE_ZERO - 1) / HIGHEST_WAVE;
/** What pressed earth adds to that where there is no water: not much, or the shore would look like a wave. */
export const PACKED_SCALE = 40;
const DRY = 0.5;
/** Texture with what is special about dug ground: loose earth and where it comes from, how fresh and damp it is, waves or tracks. One layer per page. */
export class PitLayer {
    readonly texture: THREE.DataArrayTexture;
    /** The four bytes of a cell at once, little end first. */
    private data: Int32Array;
    constructor(pages: number) {
        const bytes = new Uint8Array(LAYER_CELLS * pages * 4);
        this.data = new Int32Array(bytes.buffer);
        this.texture = new THREE.DataArrayTexture(bytes, STRIDE, STRIDE, pages);
        this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
        this.texture.needsUpdate = true;
    }
    /** Untouched ground in all cells from one to another one. */
    clear(from: number, to: number): void {
        this.data.fill(WAVE_ZERO << 24, from, to);
    }
    /** Writes the cells of a block. @param shift First cell of the page. Returns whether any of them has changed. */
    write({ relief, firm, grit, stir, damp, packed, water, swell }: TerrainPage, shift: number, first: number): boolean {
        const { data } = this;
        let isNew = false;
        for (let row = 0; row < BLOCK; row++) {
            for (let i = first + row * STRIDE; i < first + BLOCK + row * STRIDE; i++) {
                // Damp earth in the lower half, a fresh hit in the upper one.
                const moist = stir[i] > 0 ? 128 + stir[i] * 127 : damp[i] * 127;
                const surface = WAVE_ZERO + (water[i] > DRY ? swell[i] * WAVE_SCALE : packed[i] * PACKED_SCALE);
                const value = Math.max(0, Math.min(255, ((relief[i] - firm[i]) * 255) / LOOSE_FULL)) | ((grit[i] * 255) << 8) | (moist << 16) | (surface << 24);
                if (data[shift + i] !== value) {
                    data[shift + i] = value;
                    isNew = true;
                }
            }
        }
        return isNew;
    }
    /** The same if only the waves have moved. */
    writeWaves({ water, swell }: TerrainPage, shift: number, first: number): boolean {
        const { data } = this;
        let isNew = false;
        for (let row = 0; row < BLOCK; row++) {
            for (let i = first + row * STRIDE; i < first + BLOCK + row * STRIDE; i++) {
                if (water[i] > DRY) {
                    const value = (data[shift + i] & 0xffffff) | ((WAVE_ZERO + swell[i] * WAVE_SCALE) << 24);
                    if (data[shift + i] !== value) {
                        data[shift + i] = value;
                        isNew = true;
                    }
                }
            }
        }
        return isNew;
    }
    /** Copies a cell to the border of another page. Returns whether it was different there. */
    repeat(from: number, to: number): boolean {
        const { data } = this;
        if (data[from] === data[to]) {
            return false;
        }
        data[to] = data[from];
        return true;
    }
}
