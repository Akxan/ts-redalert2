import { blend, type Color } from './colors';
import type { SheetPixels } from './readSheet';
/** A rectangle of the picture and where it lies on the sheet: x, y, width, height, left, top. */
export type PlaneRect = readonly number[];
export type Room = readonly [x: number, y: number, width: number, height: number];
/** What a pixel shows, for effects that change it. The generator writes these numbers. */
export enum Matter {
    None = 0,
    Water = 1,
    Lamp = 2,
    Ground = 3,
    Cloth = 4
}
const TILE = 32;
/**
 * One plane of a picture. Effects paint on it in the coordinates of the whole picture; the next frame begins with the
 * plane at rest again. Remembers which tiles changed, so that only they go to the canvas.
 */
export class Layer {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    /** As shown. */
    readonly pixels: Uint32Array;
    /** Without effects, under the light of the moment. */
    readonly rest: Uint32Array;
    /** Distance in 31 steps, 0 where nothing is. */
    readonly depth: Uint8Array;
    readonly matter: Uint8Array;
    private readonly across: number;
    private readonly down: number;
    private painted: Uint8Array;
    private stale: Uint8Array;
    constructor([x, y, width, height]: Room, sheet?: SheetPixels, plane?: PlaneRect, guide?: PlaneRect) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.pixels = new Uint32Array(width * height);
        this.rest = new Uint32Array(width * height);
        this.depth = new Uint8Array(guide ? width * height : 0);
        this.matter = new Uint8Array(guide ? width * height : 0);
        this.across = Math.ceil(width / TILE);
        this.down = Math.ceil(height / TILE);
        this.painted = new Uint8Array(this.across * this.down).fill(1);
        this.stale = new Uint8Array(this.across * this.down);
        if (sheet && plane) {
            this.copy(sheet, plane, (i, index) => (this.rest[i] = sheet.colors[index]));
        }
        if (sheet && guide) {
            this.copy(sheet, guide, (i, code) => {
                this.matter[i] = code & 7;
                this.depth[i] = code >> 3;
            });
        }
    }
    /** Calls `put` for every pixel of a plane that lies inside. */
    copy({ indices, width }: SheetPixels, [x, y, across, down, left, top]: PlaneRect, put: (i: number, index: number) => void): void {
        const first = Math.max(x, this.x), last = Math.min(x + across, this.x + this.width);
        for (let py = Math.max(y, this.y); py < Math.min(y + down, this.y + this.height); py++) {
            const from = (top + py - y) * width + left - x, to = (py - this.y) * this.width - this.x;
            for (let px = first; px < last; px++) {
                const index = indices[from + px];
                if (index) {
                    put(to + px, index);
                }
            }
        }
    }
    /** Place of a pixel in the arrays, -1 outside. */
    at(x: number, y: number): number {
        const i = x - this.x, j = y - this.y;
        return i >= 0 && j >= 0 && i < this.width && j < this.height ? j * this.width + i : -1;
    }
    /** Every effect says which part it is going to paint. */
    touch(x0: number, y0: number, x1: number, y1: number): void {
        const left = Math.max(0, Math.floor((x0 - this.x) / TILE)), right = Math.min(this.across - 1, Math.floor((x1 - this.x) / TILE));
        const top = Math.max(0, Math.floor((y0 - this.y) / TILE)), bottom = Math.min(this.down - 1, Math.floor((y1 - this.y) / TILE));
        for (let row = top; row <= bottom; row++) {
            for (let i = left; i <= right; i++) {
                this.painted[row * this.across + i] = 1;
            }
        }
    }
    touchAll(): void {
        this.painted.fill(1);
    }
    set(x: number, y: number, value: Color): void {
        const i = this.at(x, y);
        if (i >= 0) {
            this.pixels[i] = value;
        }
    }
    /** @param share 0..256 of the new colour */
    mix(x: number, y: number, value: Color, share: number): void {
        const i = this.at(x, y);
        if (i >= 0) {
            this.pixels[i] = mixed(this.pixels[i], value, share);
        }
    }
    /** What has been painted so far belongs to the plane at rest. */
    settle(): void {
        this.rest.set(this.pixels);
    }
    /** What the last frame painted goes away. */
    begin(): void {
        [this.stale, this.painted] = [this.painted, this.stale];
        this.painted.fill(0);
        for (let tile = 0; tile < this.stale.length; tile++) {
            if (!this.stale[tile]) {
                continue;
            }
            const left = (tile % this.across) * TILE, top = Math.floor(tile / this.across) * TILE;
            for (let y = top; y < Math.min(this.height, top + TILE); y++) {
                const from = y * this.width + left, to = y * this.width + Math.min(this.width, left + TILE);
                this.pixels.set(this.rest.subarray(from, to), from);
            }
        }
    }
    /** Calls `show` with every rectangle that may differ from the last frame, in pixels of the layer. */
    end(show: (x: number, y: number, width: number, height: number) => void): void {
        for (let row = 0; row < this.down; row++) {
            for (let i = 0; i < this.across; i++) {
                const first = i;
                while (i < this.across && (this.stale[row * this.across + i] || this.painted[row * this.across + i])) {
                    i++;
                }
                if (i > first) {
                    show(first * TILE, row * TILE, Math.min(this.width, i * TILE) - first * TILE, Math.min(this.height, (row + 1) * TILE) - row * TILE);
                }
            }
        }
    }
}
export function mixed(under: Color, over: Color, share: number): Color {
    return under >>> 24 ? blend(under, over, share) : ((Math.min(255, share) << 24) | (over & 0xffffff)) >>> 0;
}
