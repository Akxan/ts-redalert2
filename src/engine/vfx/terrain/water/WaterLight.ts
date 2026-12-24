import * as THREE from "three";
import type { GroundModel } from "../../core/GroundModel";
import type { LightGrid } from "../../core/LightGrid";
const TILE = 256;
const TILES_PER_FRAME = 600;
/**
 * Light of the map on the water, one texel per tile. Every tile is compared with the same place,
 * so that a flash that lights up the whole map reaches all of them at once.
 */
export class WaterLight {
    readonly texture: THREE.DataTexture;
    /** Light at the place all others are compared with, 1 = as painted. */
    readonly ambient = new THREE.Vector3(1, 1, 1);
    private cursor = 0;
    private version = 0;
    private passVersion = 0;
    /** @param tiles Numbers of the tiles that need light */
    constructor(private ground: GroundModel, private light: LightGrid, private tiles: Uint32Array) {
        const { width, height } = ground;
        this.texture = new THREE.DataTexture(new Uint8Array(width * height * 4).fill(128), width, height);
        this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
        this.texture.needsUpdate = true;
        this.fill(tiles.length);
    }
    update(): void {
        this.readAmbient();
        if (this.version !== this.light.version) {
            this.fill(TILES_PER_FRAME);
        }
    }
    dispose(): void {
        this.texture.dispose();
    }
    private readAmbient(): number {
        const ambient = this.tintOf(this.tiles[0]);
        this.ambient.set((ambient & 255) / 128, ((ambient >> 8) & 255) / 128, ((ambient >> 16) & 255) / 128);
        return ambient;
    }
    private fill(count: number): void {
        const { tiles } = this;
        const data = this.texture.image.data as Uint8Array;
        const ambient = this.readAmbient();
        let changed = false;
        if (this.cursor === 0) {
            this.passVersion = this.light.version;
        }
        const end = Math.min(tiles.length, this.cursor + count);
        for (; this.cursor < end; this.cursor++) {
            const tile = tiles[this.cursor];
            const tint = this.tintOf(tile);
            for (let channel = 0; channel < 3; channel++) {
                const base = Math.max(1, (ambient >> (channel * 8)) & 255);
                const value = Math.min(255, Math.round((((tint >> (channel * 8)) & 255) * 128) / base));
                changed ||= data[tile * 4 + channel] !== value;
                data[tile * 4 + channel] = value;
            }
        }
        if (changed) {
            this.texture.needsUpdate = true;
        }
        if (this.cursor === tiles.length) {
            this.cursor = 0;
            this.version = this.passVersion;
        }
    }
    private tintOf(tile: number): number {
        const { width } = this.ground;
        return this.light.tintAt(((tile % width) + 0.5) * TILE, (Math.floor(tile / width) + 0.5) * TILE);
    }
}
