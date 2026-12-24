import { BAYER8, CLEAR } from "./Palette";
/** A picture of palette numbers with hard-edged drawing tools. */
export class Bitmap {
    readonly data: Uint8Array;
    constructor(readonly width: number, readonly height: number, fill: number = CLEAR) {
        this.data = new Uint8Array(width * height).fill(fill);
    }
    /** Turns rows of characters into pixels. Characters missing from `key` stay transparent. */
    static fromArt(rows: readonly string[], key: Readonly<Record<string, number>>): Bitmap {
        const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
        const out = new Bitmap(width, rows.length);
        rows.forEach((row, y) => {
            for (let x = 0; x < row.length; x++) {
                out.data[y * width + x] = key[row[x]] ?? CLEAR;
            }
        });
        return out;
    }
    get(x: number, y: number): number {
        return x < 0 || y < 0 || x >= this.width || y >= this.height ? CLEAR : this.data[y * this.width + x];
    }
    set(x: number, y: number, color: number): this {
        if (x >= 0 && y >= 0 && x < this.width && y < this.height) {
            this.data[y * this.width + x] = color;
        }
        return this;
    }
    /** Like set, but only over pixels that are already drawn. */
    tint(x: number, y: number, color: number): void {
        if (this.get(x, y) !== CLEAR) {
            this.data[y * this.width + x] = color;
        }
    }
    rect(x: number, y: number, width: number, height: number, color: number): this {
        const x1 = Math.min(this.width, x + width);
        const y1 = Math.min(this.height, y + height);
        for (let py = Math.max(0, y); py < y1; py++) {
            for (let px = Math.max(0, x); px < x1; px++) {
                this.data[py * this.width + px] = color;
            }
        }
        return this;
    }
    /** Ordered mix of two colours, `amount` 0..1 of the second one. */
    blend(x: number, y: number, width: number, height: number, first: number, second: number, amount: number): this {
        const threshold = amount * 64;
        for (let py = Math.max(0, y); py < Math.min(this.height, y + height); py++) {
            for (let px = Math.max(0, x); px < Math.min(this.width, x + width); px++) {
                const color = BAYER8[((py & 7) << 3) | (px & 7)] < threshold ? second : first;
                if (color !== CLEAR) {
                    this.data[py * this.width + px] = color;
                }
            }
        }
        return this;
    }
    line(x0: number, y0: number, x1: number, y1: number, color: number, thickness: number = 1): this {
        x0 = Math.round(x0);
        y0 = Math.round(y0);
        x1 = Math.round(x1);
        y1 = Math.round(y1);
        const dx = Math.abs(x1 - x0);
        const dy = -Math.abs(y1 - y0);
        const sx = x0 < x1 ? 1 : -1;
        const sy = y0 < y1 ? 1 : -1;
        let error = dx + dy;
        for (;;) {
            if (thickness === 1) {
                this.set(x0, y0, color);
            }
            else {
                const half = (thickness - 1) >> 1;
                this.rect(x0 - half, y0 - half, thickness, thickness, color);
            }
            if (x0 === x1 && y0 === y1) {
                return this;
            }
            const doubled = 2 * error;
            if (doubled >= dy) {
                error += dy;
                x0 += sx;
            }
            if (doubled <= dx) {
                error += dx;
                y0 += sy;
            }
        }
    }
    ellipse(cx: number, cy: number, rx: number, ry: number, color: number): this {
        for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
            const t = (y - cy) / (ry + 0.3);
            if (Math.abs(t) > 1) {
                continue;
            }
            const half = Math.sqrt(1 - t * t) * (rx + 0.3);
            for (let x = Math.ceil(cx - half); x <= Math.floor(cx + half); x++) {
                this.set(x, y, color);
            }
        }
        return this;
    }
    disc(cx: number, cy: number, radius: number, color: number): this {
        return this.ellipse(cx, cy, radius, radius, color);
    }
    /** Filled shape from a flat x, y list. */
    polygon(points: readonly number[], color: number): this {
        const count = points.length >> 1;
        let top = Infinity;
        let bottom = -Infinity;
        for (let i = 0; i < count; i++) {
            top = Math.min(top, points[i * 2 + 1]);
            bottom = Math.max(bottom, points[i * 2 + 1]);
        }
        const crossings: number[] = [];
        for (let y = Math.max(0, Math.floor(top)); y <= Math.min(this.height - 1, Math.ceil(bottom)); y++) {
            crossings.length = 0;
            const sample = y + 0.5;
            for (let i = 0, j = count - 1; i < count; j = i++) {
                const yi = points[i * 2 + 1];
                const yj = points[j * 2 + 1];
                if (yi > sample !== yj > sample) {
                    crossings.push(points[i * 2] + ((sample - yi) / (yj - yi)) * (points[j * 2] - points[i * 2]));
                }
            }
            crossings.sort((a, b) => a - b);
            for (let i = 0; i + 1 < crossings.length; i += 2) {
                const from = Math.round(crossings[i]);
                const to = Math.round(crossings[i + 1]);
                this.rect(from, y, to - from, 1, color);
            }
        }
        return this;
    }
    draw(source: Bitmap, x: number, y: number, flip: boolean = false): this {
        for (let sy = 0; sy < source.height; sy++) {
            for (let sx = 0; sx < source.width; sx++) {
                const color = source.data[sy * source.width + (flip ? source.width - 1 - sx : sx)];
                if (color !== CLEAR) {
                    this.set(x + sx, y + sy, color);
                }
            }
        }
        return this;
    }
    /** Recolours drawn pixels whose neighbour in the given direction is empty. */
    rim(dx: number, dy: number, color: (current: number, x: number, y: number) => number): this {
        const before = this.data.slice();
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const at = y * this.width + x;
                if (before[at] === CLEAR) {
                    continue;
                }
                const nx = x + dx;
                const ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height || before[ny * this.width + nx] === CLEAR) {
                    this.data[at] = color(before[at], x, y);
                }
            }
        }
        return this;
    }
    /** Runs over the drawn pixels only. */
    each(visit: (x: number, y: number, color: number) => number): this {
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const at = y * this.width + x;
                if (this.data[at] !== CLEAR) {
                    this.data[at] = visit(x, y, this.data[at]);
                }
            }
        }
        return this;
    }
    clone(): Bitmap {
        const out = new Bitmap(this.width, this.height);
        out.data.set(this.data);
        return out;
    }
    flipped(): Bitmap {
        return new Bitmap(this.width, this.height).draw(this, 0, 0, true);
    }
}
