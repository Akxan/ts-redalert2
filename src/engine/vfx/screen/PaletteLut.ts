/** Edge length of the colour cube of the lookup table. */
export const LUT_SIZE = 32;
/** Mixed colours may not be further apart than this, or the pattern gets louder than the picture. */
const MAX_SPREAD = 46 * 46;
/** Share of the distance between two mixed colours that counts as an error. */
const SPREAD_COST = 0.09;
const RED = 3;
const GREEN = 4;
const BLUE = 2;
/**
 * Reduces many colours to `count` by median cut. Colours in `fixed` are always kept.
 * All colours are 0xRRGGBB.
 */
export function reduceColors(colors: readonly number[], count: number, fixed: readonly number[] = []): number[] {
    const kept = [...new Set(fixed)].slice(0, count);
    const known = new Set(kept);
    let boxes: number[][] = [[...new Set(colors)].filter((color) => !known.has(color))].filter((box) => box.length);
    while (boxes.length && boxes.length < count - kept.length) {
        let widest = -1;
        let shift = 0;
        let best = 0;
        boxes.forEach((box, index) => {
            for (const [channel, weight] of [[16, RED], [8, GREEN], [0, BLUE]]) {
                let low = 255;
                let high = 0;
                for (const color of box) {
                    const value = (color >> channel) & 255;
                    low = Math.min(low, value);
                    high = Math.max(high, value);
                }
                const score = (high - low) * Math.sqrt(weight) * Math.sqrt(box.length);
                if (score > best) {
                    best = score;
                    widest = index;
                    shift = channel;
                }
            }
        });
        if (widest < 0) {
            break;
        }
        const box = boxes[widest].sort((a, b) => ((a >> shift) & 255) - ((b >> shift) & 255));
        const half = box.length >> 1;
        boxes = [...boxes.slice(0, widest), box.slice(0, half), box.slice(half), ...boxes.slice(widest + 1)];
    }
    return [...kept, ...boxes.slice(0, count - kept.length).map(average)];
}
function average(colors: number[]): number {
    const channel = (shift: number) => Math.round(colors.reduce((sum, color) => sum + ((color >> shift) & 255), 0) / colors.length);
    return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
/**
 * For every cell of the colour cube: the closest palette colour with the share of a
 * second one in the alpha channel, and below that the second one. The cube is laid
 * out as `LUT_SIZE` squares side by side, blue selects the square.
 */
export function buildLut(palette: readonly number[]): Uint8Array {
    const count = palette.length;
    const reds = Int16Array.from(palette, (color) => color >> 16);
    const greens = Int16Array.from(palette, (color) => (color >> 8) & 255);
    const blues = Int16Array.from(palette, (color) => color & 255);
    const width = LUT_SIZE * LUT_SIZE;
    const data = new Uint8Array(width * LUT_SIZE * 2 * 4);
    const scale = 255 / (LUT_SIZE - 1);
    for (let index = 0; index < width * LUT_SIZE; index++) {
        const r = Math.round((index % LUT_SIZE) * scale);
        const g = Math.round(Math.floor(index / width) * scale);
        const b = Math.round((Math.floor(index / LUT_SIZE) % LUT_SIZE) * scale);
        let first = 0;
        let nearest = Infinity;
        for (let i = 0; i < count; i++) {
            const distance = RED * (reds[i] - r) ** 2 + GREEN * (greens[i] - g) ** 2 + BLUE * (blues[i] - b) ** 2;
            if (distance < nearest) {
                nearest = distance;
                first = i;
            }
        }
        const er = r - reds[first];
        const eg = g - greens[first];
        const eb = b - blues[first];
        let second = first;
        let share = 0;
        let rest = nearest;
        for (let i = 0; i < count && nearest > 0; i++) {
            const dr = reds[i] - reds[first];
            const dg = greens[i] - greens[first];
            const db = blues[i] - blues[first];
            const spread = RED * dr * dr + GREEN * dg * dg + BLUE * db * db;
            if (!spread || spread > MAX_SPREAD * GREEN) {
                continue;
            }
            const t = Math.min(0.5, (RED * er * dr + GREEN * eg * dg + BLUE * eb * db) / spread);
            if (t <= 0) {
                continue;
            }
            const error = RED * (er - t * dr) ** 2 + GREEN * (eg - t * dg) ** 2 + BLUE * (eb - t * db) ** 2 + spread * SPREAD_COST;
            if (error < rest) {
                rest = error;
                second = i;
                share = t;
            }
        }
        writeColor(data, index * 4, palette[first], Math.round(share * 255));
        writeColor(data, (index + width * LUT_SIZE) * 4, palette[second], 255);
    }
    return data;
}
function writeColor(data: Uint8Array, offset: number, color: number, alpha: number): void {
    data[offset] = color >> 16;
    data[offset + 1] = (color >> 8) & 255;
    data[offset + 2] = color & 255;
    data[offset + 3] = alpha;
}
