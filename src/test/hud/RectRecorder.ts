import type { RectPainter } from "@/engine/gfx/pixel/PixelPainter";
/** Stand-in for a canvas: remembers the colour of every pixel and how far the painting reached. */
export class RectRecorder implements RectPainter {
    fillStyle = "";
    readonly pixels = new Map<string, string>();
    /** Pixels painted more than once. */
    overlaps = 0;
    left = Infinity;
    top = Infinity;
    right = -Infinity;
    bottom = -Infinity;
    fillRect(x: number, y: number, width: number, height: number): void {
        for (let row = y; row < y + height; row++) {
            for (let column = x; column < x + width; column++) {
                const key = `${column},${row}`;
                this.overlaps += Number(this.pixels.has(key));
                this.pixels.set(key, this.fillStyle);
            }
        }
        if (width > 0 && height > 0) {
            this.left = Math.min(this.left, x);
            this.top = Math.min(this.top, y);
            this.right = Math.max(this.right, x + width);
            this.bottom = Math.max(this.bottom, y + height);
        }
    }
    at(x: number, y: number): string | undefined {
        return this.pixels.get(`${x},${y}`);
    }
    count(color: string): number {
        return [...this.pixels.values()].filter((value) => value === color).length;
    }
}
