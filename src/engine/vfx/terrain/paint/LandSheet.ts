import * as THREE from "three";
import { TextureParts } from "@/engine/gfx/TextureParts";
import { Coords } from "@/game/Coords";
/** Cells along the side of a tile, each a bit wider than a metre. */
export const SHEET_CELLS = 4;
export const SHEET_CELL = Coords.LEPTONS_PER_TILE / SHEET_CELLS;
const CHANNELS = 4;
/** GLSL: where the marks of a place lie on the sheet. (x, y) is the place in tiles, `count` the size of the map in tiles */
export const MARK_PLACE = `
vec2 markPlace(vec2 tile, vec2 count) {
    return vec2(tile.x, 0.5 * max(tile.y, ${(0.5 / SHEET_CELLS).toFixed(3)}) + 0.5 * count.y) / count;
}`;
type MapSize = { readonly width: number; readonly height: number };
/**
 * One texture for two pictures of the whole map, because the shader of the land has no unit left for another one: in the upper half
 * what moving air and heat have done to the snow (`SnowField`), in the lower half what the weather has left on the ground (`MarkMap`).
 */
export class LandSheet {
    readonly texture: THREE.DataTexture;
    readonly snow: Uint8Array;
    readonly marks: Uint8Array;
    private readonly parts: TextureParts;
    private readonly half: number;
    constructor({ width, height }: MapSize) {
        const across = width * SHEET_CELLS, down = height * SHEET_CELLS, half = this.half = across * down * CHANNELS, data = new Uint8Array(2 * half);
        this.snow = data.subarray(0, half);
        this.marks = data.subarray(half);
        this.texture = new THREE.DataTexture(data, across, 2 * down, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
        this.texture.colorSpace = THREE.NoColorSpace;
        this.parts = new TextureParts(this.texture);
    }
    /** @param first Index of the first value in `snow` that has changed, all of them in one row */
    sendSnow(first: number, count: number): void {
        this.parts.add(first, count);
    }
    /** The same for `marks`. */
    sendMarks(first: number, count: number): void {
        this.parts.add(this.half + first, count);
    }
    /** For big changes, and after the GL context was lost. */
    sendAll(): void {
        this.parts.sendAll();
    }
    /** Leaves the graphics card. Whoever still uses it gets it back as a whole. */
    dispose(): void {
        this.texture.dispose();
        this.parts.sendAll();
    }
}
const sheets = new WeakMap<MapSize, LandSheet>();
/** The sheet of a battlefield, the same for everybody who asks. */
export function sheetOf(ground: MapSize): LandSheet {
    let sheet = sheets.get(ground);
    if (!sheet) {
        sheets.set(ground, sheet = new LandSheet(ground));
    }
    return sheet;
}
