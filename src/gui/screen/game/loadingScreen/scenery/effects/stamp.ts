import type { Color } from '../colors';
import type { Layer } from '../Layer';
/** Paints a small picture given as rows of characters. Every character that `colors` knows is a pixel. */
export function stamp(layer: Layer, x: number, y: number, rows: readonly string[], colors: Readonly<Record<string, Color>>): void {
    const left = Math.round(x), top = Math.round(y);
    layer.touch(left, top, left + rows[0].length, top + rows.length);
    rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
            const value = colors[row[i]];
            if (value !== undefined) {
                layer.set(left + i, top + j, value);
            }
        }
    });
}
