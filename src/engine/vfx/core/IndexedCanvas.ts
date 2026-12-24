import { VfxRandom } from "./VfxRandom";
const LUMP_PERIOD = 32;
/** Patches two to three pixels wide with values from 0 to 1. */
const LUMPS = drawLumps();
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Threshold of the ordered 4x4 dither pattern, 0 to 15/16. */
export function bayer(x: number, y: number): number {
    return BAYER_4[(x & 3) + (y & 3) * 4] / 16;
}
/** Small drawing surface that holds palette indices, index 0 is empty. */
export class IndexedCanvas {
    readonly data: Uint8Array;
    constructor(readonly width: number, readonly height: number) {
        this.data = new Uint8Array(width * height);
    }
    get(x: number, y: number): number {
        return x >= 0 && y >= 0 && x < this.width && y < this.height ? this.data[x + y * this.width] : 0;
    }
    set(x: number, y: number, color: number): void {
        x = Math.floor(x);
        y = Math.floor(y);
        if (x >= 0 && y >= 0 && x < this.width && y < this.height) {
            this.data[x + y * this.width] = color;
        }
    }
    clear(): void {
        this.data.fill(0);
    }
    rect(x: number, y: number, width: number, height: number, color: number): void {
        for (let py = y; py < y + height; py++) {
            for (let px = x; px < x + width; px++) {
                this.set(px, py, color);
            }
        }
    }
    line(x0: number, y0: number, x1: number, y1: number, color: number): void {
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
        for (let i = 0; i <= steps; i++) {
            this.set(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, color);
        }
    }
    ellipse(cx: number, cy: number, rx: number, ry: number, color: number): void {
        this.paint((x, y) => {
            const dx = (x + 0.5 - cx) / rx;
            const dy = (y + 0.5 - cy) / ry;
            return dx * dx + dy * dy <= 1 ? color : 0;
        });
    }
    polygon(points: readonly (readonly [number, number])[], color: number): void {
        this.paint((x, y) => {
            let inside = false;
            for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
                const [xi, yi] = points[i];
                const [xj, yj] = points[j];
                if (yi > y + 0.5 !== yj > y + 0.5 &&
                    x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) {
                    inside = !inside;
                }
            }
            return inside ? color : 0;
        });
    }
    /** Calls `getColor` for every pixel and keeps the old one where it returns 0. */
    paint(getColor: (x: number, y: number, current: number) => number): void {
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const color = getColor(x, y, this.data[x + y * this.width]);
                if (color) {
                    this.data[x + y * this.width] = color;
                }
            }
        }
    }
    /** Replaces every pixel, 0 empties it. */
    map(getColor: (x: number, y: number, current: number) => number): void {
        const source = this.data.slice();
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                this.data[x + y * this.width] = getColor(x, y, source[x + y * this.width]);
            }
        }
    }
    /** Puts a one pixel edge around the drawing. */
    outline(color: number): void {
        const source = this.data.slice();
        const filled = (x: number, y: number) =>
            x >= 0 && y >= 0 && x < this.width && y < this.height && source[x + y * this.width] !== 0;
        this.paint((x, y, current) => !current &&
            (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) ? color : 0);
    }
    /** Rotates the drawing around its centre, in radians, without mixing colours. */
    rotate(angle: number): void {
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const cx = this.width / 2;
        const cy = this.height / 2;
        const source = this.data.slice();
        this.map((x, y) => {
            const dx = x + 0.5 - cx;
            const dy = y + 0.5 - cy;
            const sx = Math.floor(cos * dx + sin * dy + cx);
            const sy = Math.floor(-sin * dx + cos * dy + cy);
            return sx >= 0 && sy >= 0 && sx < this.width && sy < this.height ? source[sx + sy * this.width] : 0;
        });
    }
}
/** Picks a tone between 1 and `max`. The border of two tones is uneven, a dither pattern would show there as a chequer. */
export function ditherTone(value: number, max: number, x: number, y: number): number {
    return Math.min(max, Math.max(1, Math.floor(value + LUMPS[(x & (LUMP_PERIOD - 1)) + (y & (LUMP_PERIOD - 1)) * LUMP_PERIOD])));
}
/** Uneven round outline: returns the relative radius for an angle, 1 on average. */
export function lumpyOutline(random: VfxRandom, roughness: number, lobes: number = 5): (angle: number) => number {
    const waves: [number, number, number][] = [];
    for (let i = 0; i < 4; i++) {
        waves.push([random.int(2, lobes + i * 2), random.range(0, Math.PI * 2), (random.range(0.5, 1) * roughness) / (1 + i * 0.7)]);
    }
    return (angle) => {
        let radius = 1;
        for (const [frequency, phase, amount] of waves) {
            radius += Math.sin(angle * frequency + phase) * amount;
        }
        return radius;
    };
}
/** Smooth noise, 0 to 1, repeating every 256 units. */
export function createNoise(random: VfxRandom): (x: number, y: number) => number {
    const table = new Float32Array(1024);
    for (let i = 0; i < table.length; i++) {
        table[i] = random.next();
    }
    const at = (x: number, y: number) => table[((x & 255) + (y & 255) * 57) & 1023];
    return (x, y) => {
        const ix = Math.floor(x);
        const iy = Math.floor(y);
        const fx = x - ix;
        const fy = y - iy;
        const sx = fx * fx * (3 - 2 * fx);
        const sy = fy * fy * (3 - 2 * fy);
        const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
        const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
        return top + (bottom - top) * sy;
    };
}
function drawLumps(): Float32Array {
    const random = VfxRandom.fromName("lumps");
    const patches = createNoise(random);
    const grain = createNoise(random);
    return Float32Array.from({ length: LUMP_PERIOD * LUMP_PERIOD }, (_, i) => {
        const x = i % LUMP_PERIOD;
        const y = Math.floor(i / LUMP_PERIOD);
        return patches(x * 0.4, y * 0.4) * 0.7 + grain(x * 0.9, y * 0.9) * 0.3;
    });
}
