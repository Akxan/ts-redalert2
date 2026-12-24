export type Ramp = readonly number[];
/** Dark to light. The preview uses nothing but these colours. */
export const ramps = {
    ink: [0x050608, 0x0b0e12, 0x141a20, 0x1f2830, 0x2e3a44],
    steel: [0x46545f, 0x66767f, 0x8f9ea3, 0xbcc8c8, 0xe8efe9],
    olive: [0x151a0e, 0x232c16, 0x39471f, 0x566b2c, 0x7f9640, 0xb0c35e],
    red: [0x2a0606, 0x560d0b, 0x8e1712, 0xc92a1c, 0xef5136, 0xff8f62],
    blue: [0x07142b, 0x0f2a52, 0x1c4a86, 0x2f76bd, 0x5cabe6, 0xa9def7],
    fire: [0x3a0d05, 0x7d1c06, 0xc9400a, 0xf3790f, 0xffb52b, 0xffe777, 0xfffbe0],
    smoke: [0x12110f, 0x24221f, 0x3a3733, 0x55514b, 0x77726a, 0xa09b91, 0xcbc7bd],
    earth: [0x24170c, 0x40290f, 0x654419, 0x8d6629, 0xb98f47, 0xdcbf7d],
    ice: [0x5d7488, 0x86a0b2, 0xb3c9d6, 0xdbe8ee, 0xffffff],
} satisfies Record<string, Ramp>;
const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const darkerColors = new Map<number, number>(Object.values(ramps).flatMap((ramp) => ramp.map((color, index) => [color, ramp[Math.max(0, index - 1)]] as const)));
/** 0..1, the same for the same pixel every time. */
export function hash(x: number, y: number): number {
    const mixed = Math.imul(Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) ^ 0x5bd1e995, 1274126177);
    return ((mixed ^ mixed >>> 15) >>> 0) / 4294967296;
}
/** Soft blotches, one per unit. */
export function noise(x: number, y: number): number {
    const left = Math.floor(x);
    const top = Math.floor(y);
    const fx = (x - left) * (x - left) * (3 - 2 * (x - left));
    const fy = (y - top) * (y - top) * (3 - 2 * (y - top));
    const upper = hash(left, top) * (1 - fx) + hash(left + 1, top) * fx;
    const lower = hash(left, top + 1) * (1 - fx) + hash(left + 1, top + 1) * fx;
    return upper * (1 - fy) + lower * fy;
}
/** Ordered dithering: true for the given share of the pixels, 0..1. */
export function dither(x: number, y: number, share: number): boolean {
    return share * 16 > bayer[(y & 3) * 4 + (x & 3)] + .5;
}
/** A small picture of ramp colours. Everything outside of it is cut off. */
export class PixelPicture {
    readonly pixels: Uint32Array;
    constructor(readonly width: number, readonly height: number) {
        this.pixels = new Uint32Array(width * height);
    }
    get(x: number, y: number): number {
        return this.pixels[Math.min(this.height - 1, Math.max(0, y)) * this.width + Math.min(this.width - 1, Math.max(0, x))];
    }
    set(x: number, y: number, color: number): void {
        const column = Math.round(x);
        const row = Math.round(y);
        if (column >= 0 && column < this.width && row >= 0 && row < this.height) {
            this.pixels[row * this.width + column] = color;
        }
    }
    rect(x: number, y: number, width: number, height: number, color: number): void {
        for (let row = 0; row < height; row++) {
            for (let column = 0; column < width; column++) {
                this.set(x + column, y + row, color);
            }
        }
    }
    /** Moves a pixel down its own ramp. */
    shade(x: number, y: number, steps = 1): void {
        const column = Math.round(x);
        const row = Math.round(y);
        let color = this.get(column, row);
        for (let step = 0; step < steps; step++) {
            color = darkerColors.get(color) ?? color;
        }
        this.set(column, row, color);
    }
    /** Calls back for every pixel of an ellipse with the distance from its centre, 0..1. */
    static ellipse(cx: number, cy: number, rx: number, ry: number, visit: (x: number, y: number, distance: number) => void): void {
        for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
            for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
                const distance = Math.hypot((x - cx) / rx, (y - cy) / ry);
                if (distance <= 1) {
                    visit(x, y, distance);
                }
            }
        }
    }
    /** Twice the size with rounded steps (scale2x), the look without a pixel filter. */
    smoothed(): PixelPicture {
        const result = new PixelPicture(this.width * 2, this.height * 2);
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const center = this.get(x, y);
                const up = this.get(x, y - 1);
                const down = this.get(x, y + 1);
                const left = this.get(x - 1, y);
                const right = this.get(x + 1, y);
                const flat = up === down || left === right;
                result.set(x * 2, y * 2, !flat && left === up ? left : center);
                result.set(x * 2 + 1, y * 2, !flat && up === right ? right : center);
                result.set(x * 2, y * 2 + 1, !flat && left === down ? left : center);
                result.set(x * 2 + 1, y * 2 + 1, !flat && down === right ? right : center);
            }
        }
        return result;
    }
    /** Twice the size with blocks of the given number of source pixels. */
    blocky(block: number): PixelPicture {
        const result = new PixelPicture(this.width * 2, this.height * 2);
        for (let y = 0; y < result.height; y++) {
            for (let x = 0; x < result.width; x++) {
                result.set(x, y, this.get(Math.floor(x / 2 / block) * block + (block >> 1), Math.floor(y / 2 / block) * block + (block >> 1)));
            }
        }
        return result;
    }
}
