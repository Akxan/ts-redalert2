/** `#rrggbb` as a number for a `PixelSheet`. */
export function ink(color: string, alpha = 1): number {
    const value = parseInt(color.slice(1), 16);
    return ((Math.round(alpha * 255) << 24) | ((value & 255) << 16) | (value & 0xff00) | (value >> 16)) >>> 0;
}
/** Thresholds 0..15 in a square of four by four: with fewer of them a drawing dissolves in an even pattern. */
const NET = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/**
 * A clear sheet for small drawings, pixel by pixel, in ordinary memory. A thousand dots cost less than a hundred calls of a canvas,
 * and nothing has to wait for the graphics card.
 */
export class PixelSheet {
    width = 0;
    height = 0;
    pixels = new Uint32Array(0);
    /** 0..16: how much of what is drawn from now on can be seen. */
    cover = 16;
    /** Nothing is drawn to the left of this column and from this row on. */
    left = 0;
    bottom = 0;
    resize(width: number, height: number): void {
        this.width = width;
        this.height = this.bottom = height;
        this.left = 0;
        this.pixels = new Uint32Array(width * height);
    }
    clear(): void {
        this.pixels.fill(0);
    }
    copy(other: PixelSheet): void {
        this.pixels.set(other.pixels);
    }
    /** The sheet may be used up to these bounds. */
    clip(left: number, bottom: number): void {
        this.left = Math.max(0, Math.ceil(left));
        this.bottom = Math.min(this.height, Math.floor(bottom));
    }
    /** The whole sheet again, and everything can be seen. */
    unclip(): void {
        this.clip(0, this.height);
        this.cover = 16;
    }
    /** A small rectangle; its upper left corner lies at the nearest pixel. */
    dot(x: number, y: number, color: number, width = 1, height = 1): void {
        const x0 = Math.round(x), y0 = Math.round(y);
        const fromX = Math.max(this.left, x0), toX = Math.min(this.width, x0 + width), toY = Math.min(this.bottom, y0 + height);
        const { pixels, cover } = this, isSolid = color >>> 24 === 255;
        for (let row = Math.max(0, y0); row < toY; row++) {
            for (let column = fromX, at = row * this.width + fromX; column < toX; column++, at++) {
                if (cover < 16 && NET[(row & 3) * 4 + (column & 3)] >= cover) {
                    continue;
                }
                pixels[at] = isSolid || pixels[at] === 0 ? color : over(color, pixels[at]);
            }
        }
    }
    /** Calls back for every pixel between two places. Both have to be near the sheet. */
    line(ax: number, ay: number, bx: number, by: number, each: (x: number, y: number) => void): void {
        let x = Math.round(ax), y = Math.round(ay);
        const endX = Math.round(bx), endY = Math.round(by);
        const width = Math.abs(endX - x), height = -Math.abs(endY - y), stepX = x < endX ? 1 : -1, stepY = y < endY ? 1 : -1;
        let error = width + height;
        for (let i = 0; i < MOST; i++) {
            each(x, y);
            if (x === endX && y === endY) {
                break;
            }
            const twice = error * 2;
            if (twice >= height) {
                error += height;
                x += stepX;
            }
            if (twice <= width) {
                error += width;
                y += stepY;
            }
        }
    }
}
/** Longer than any line across a window. */
const MOST = 4096;
/** One colour laid over another, both with their own transparency. */
function over(top: number, under: number): number {
    const a = (top >>> 24) / 255, b = (under >>> 24) / 255 * (1 - a), all = a + b;
    let color = Math.round(all * 255) << 24;
    for (let shift = 0; shift < 24; shift += 8) {
        color |= Math.round((((top >>> shift) & 255) * a + ((under >>> shift) & 255) * b) / all) << shift;
    }
    return color >>> 0;
}
