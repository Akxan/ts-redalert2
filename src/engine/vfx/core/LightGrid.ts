import { LightingType } from "@/engine/type/LightingType";
import type { GroundTile } from "./GroundModel";
export interface LightSource {
    compute(type: LightingType, tile: GroundTile, height?: number): { x: number; y: number; z: number };
    onChange: {
        subscribe(listener: (tiles?: GroundTile[]) => void): void;
        unsubscribe(listener: (tiles?: GroundTile[]) => void): void;
    };
}
/** Light colour as the sprite batches take it, 128 per channel is neutral. */
export const NEUTRAL_TINT = 128 | (128 << 8) | (128 << 16);
/** Map lighting per tile, worked out when a tile is first asked for. */
export class LightGrid {
    /** Goes up when the lighting of the map changes. */
    version = 1;
    private tints: Uint32Array;
    private stamps: Uint32Array;
    constructor(private width: number, private height: number,
        private tiles: { getByMapCoords(rx: number, ry: number): GroundTile | undefined }, private lighting: LightSource) {
        this.tints = new Uint32Array(width * height);
        this.stamps = new Uint32Array(width * height);
        lighting.onChange.subscribe(this.handleChange);
    }
    tintAt(x: number, z: number): number {
        const rx = Math.floor(x / 256);
        const ry = Math.floor(z / 256);
        if (rx < 0 || ry < 0 || rx >= this.width || ry >= this.height) {
            return NEUTRAL_TINT;
        }
        const index = rx + ry * this.width;
        if (this.stamps[index] !== this.version) {
            this.stamps[index] = this.version;
            this.tints[index] = this.computeTint(rx, ry);
        }
        return this.tints[index];
    }
    /** Some tiles have another height now, on which their light depends. */
    forget(cells: readonly number[]): void {
        for (const index of cells) {
            this.stamps[index] = 0;
        }
    }
    dispose(): void {
        this.lighting.onChange.unsubscribe(this.handleChange);
    }
    private handleChange = (): void => {
        this.version++;
    };
    private computeTint(rx: number, ry: number): number {
        const tile = this.tiles.getByMapCoords(rx, ry);
        if (!tile) {
            return NEUTRAL_TINT;
        }
        const light = this.lighting.compute(LightingType.Full, tile);
        return encode(light.x) | (encode(light.y) << 8) | (encode(light.z) << 16);
    }
}
/** The game lights its sprites in linear space, effect colours are sRGB. */
function encode(light: number): number {
    return Math.min(255, Math.round(128 * Math.pow(Math.max(0, light), 1 / 2.2)));
}
