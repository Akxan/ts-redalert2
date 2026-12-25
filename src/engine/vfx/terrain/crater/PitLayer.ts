import * as THREE from "three";
import { STRIDE, type TerrainPage } from "../TerrainPage";
import { HIGHEST_WAVE } from "./PoolWaves";
const LAYER_BYTES = STRIDE * STRIDE * 4;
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
    private data: Uint8Array;
    /** The same, all four bytes of a place at once. */
    private readonly places: Uint32Array;
    constructor(pages: number) {
        this.data = new Uint8Array(LAYER_BYTES * pages);
        this.places = new Uint32Array(this.data.buffer);
        this.texture = new THREE.DataArrayTexture(this.data, STRIDE, STRIDE, pages);
        this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
        this.texture.needsUpdate = true;
    }
    clear(slot: number): void {
        const at = slot * LAYER_BYTES;
        this.data.fill(0, at, at + LAYER_BYTES);
        for (let i = at + 3; i < at + LAYER_BYTES; i += 4) {
            this.data[i] = WAVE_ZERO;
        }
    }
    /** @returns Whether a byte is another one now: most of what goes on in the ground is slower than that */
    write({ slot, relief, firm, grit, stir, damp, packed, water, swell }: TerrainPage, from: number, to: number, row: number): boolean {
        const { places } = this;
        let at = slot * LAYER_BYTES + (from + row * STRIDE) * 4, hasChanged = false;
        for (let i = from + row * STRIDE; i <= to + row * STRIDE; i++, at += 4) {
            const before = places[at >> 2];
            this.data[at] = Math.max(0, Math.min(255, ((relief[i] - firm[i]) * 255) / LOOSE_FULL));
            this.data[at + 1] = grit[i] * 255;
            // Damp earth in the lower half, a fresh hit in the upper one.
            this.data[at + 2] = stir[i] > 0 ? 128 + stir[i] * 127 : damp[i] * 127;
            this.data[at + 3] = WAVE_ZERO + (water[i] > DRY ? swell[i] * WAVE_SCALE : packed[i] * PACKED_SCALE);
            hasChanged ||= places[at >> 2] !== before;
        }
        return hasChanged;
    }
}
