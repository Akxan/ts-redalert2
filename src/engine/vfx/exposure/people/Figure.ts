import { findUniform } from "./uniforms";
/** Left and right edge of a body at some height. */
export type Span = readonly [left: number, right: number];
/** Where the parts of somebody are in one picture, in pixels to the right of and above the place he is drawn at. */
export interface Figure {
    readonly headX: number;
    /** Middle of the head. */
    readonly headY: number;
    /** Upper edge of the head. */
    readonly top: number;
    /** Lowest pixel. */
    readonly foot: number;
    /** The body where a coat hangs down, and where straps are fixed. */
    readonly hip: Span;
    readonly chest: Span;
}
interface Picture {
    x: number;
    y: number;
    width: number;
    height: number;
    imageData: Uint8Array;
}
interface PictureFile {
    readonly width: number;
    readonly height: number;
    readonly numImages: number;
    getImage(index: number): Picture;
}
/** A head is at least so wide, a rifle or an antenna above it is not. */
const HEAD_WIDTH = 2;
const HEAD_ROWS = 4;
/** Pixels between the upper edge of a head and its middle. */
const HEAD_MIDDLE = 2;
/** Heights above the feet as shares of the whole figure. */
export const HIP_HEIGHT = 0.42;
export const CHEST_HEIGHT = 0.7;
const PLAYER_COLORS = { from: 16, to: 31 };
/** Part of the height that shows the uniform, and brightness of a pixel that is neither boot nor rifle. */
const UNIFORM_HEIGHT = [0.28, 0.74] as const;
const DARK = 52;
const figures = new WeakMap<object, Map<string, Figure | undefined>>();
const uniforms = new WeakMap<object, number>();
/**
 * Looks for head and feet in the picture that a soldier shows at the moment.
 * @param builder The part of the drawn soldier that knows file, frame and offset
 */
export function readFigure(builder: any): Figure | undefined {
    const file: PictureFile | undefined = builder?.shpFile;
    if (!file) {
        return undefined;
    }
    let known = figures.get(file);
    if (!known) {
        figures.set(file, (known = new Map()));
    }
    const { offset, frameOffset = 0 } = builder;
    const frame = (builder.frameNo ?? 0) + frameOffset;
    const key = `${frame}:${offset?.x ?? 0}:${offset?.y ?? 0}`;
    let figure = known.get(key);
    if (!figure && !known.has(key) && frame < file.numImages) {
        const left = -Math.floor(file.width / 2) + Math.floor(offset?.x ?? 0);
        const top = -Math.floor(file.height / 2) + Math.floor(offset?.y ?? 0);
        figure = measure(file.getImage(frame), left, top);
        known.set(key, figure);
    }
    return figure;
}
function measure({ x, y, width, height, imageData }: Picture, offsetX: number, offsetY: number): Figure | undefined {
    let headRow = -1;
    let sum = 0;
    let count = 0;
    let foot = -1;
    for (let row = 0; row < height; row++) {
        const [from, to] = findWidestRun(imageData, row * width, width);
        if (to < from) {
            continue;
        }
        foot = row;
        if (headRow < 0 && to - from + 1 >= HEAD_WIDTH) {
            headRow = row;
        }
        if (headRow >= 0 && row < headRow + HEAD_ROWS) {
            sum += (from + to + 1) / 2;
            count++;
        }
    }
    if (!count) {
        return undefined;
    }
    const above = -(y + offsetY);
    const spanAt = (share: number): Span => {
        const [from, to] = findWidestRun(imageData, Math.round(foot - (foot - headRow) * share) * width, width);
        return to < from ? [offsetX, offsetX] : [x + offsetX + from, x + offsetX + to + 1];
    };
    return {
        headX: Math.round(x + offsetX + sum / count - 0.5) + 0.5, headY: above - headRow - HEAD_MIDDLE, top: above - headRow,
        foot: above - foot - 1, hip: spanAt(HIP_HEIGHT), chest: spanAt(CHEST_HEIGHT),
    };
}
/** First and last pixel of the longest row of filled pixels. */
function findWidestRun(data: Uint8Array, start: number, width: number): [number, number] {
    let best: [number, number] = [0, -1];
    let from = -1;
    for (let x = 0; x <= width; x++) {
        const isFilled = x < width && data[start + x] !== 0;
        if (isFilled && from < 0) {
            from = x;
        }
        else if (!isFilled && from >= 0) {
            if (x - 1 - from > best[1] - best[0]) {
                best = [from, x - 1];
            }
            from = -1;
        }
    }
    return best;
}
/** Which of the uniforms comes closest to what somebody wears. */
export function readUniform(builder: any, palette: any): number {
    const file: PictureFile | undefined = builder?.shpFile;
    if (!file || typeof palette?.getColorAsHex !== "function") {
        return 0;
    }
    let uniform = uniforms.get(file);
    if (uniform === undefined) {
        uniform = measureUniform(file.getImage(0), palette);
        uniforms.set(file, uniform);
    }
    return uniform;
}
function measureUniform({ width, height, imageData }: Picture, palette: { getColorAsHex(index: number): number }): number {
    const sum = [0, 0, 0];
    let total = 0;
    const [low, high] = UNIFORM_HEIGHT;
    for (let i = Math.floor(height * (1 - high)) * width; i < Math.floor(height * (1 - low)) * width; i++) {
        const index = imageData[i];
        const color = index && (index < PLAYER_COLORS.from || index > PLAYER_COLORS.to) ? palette.getColorAsHex(index) : 0;
        const channels = [color >> 16, (color >> 8) & 255, color & 255];
        const brightness = Math.max(...channels);
        if (brightness > DARK) {
            // Lit cloth tells more than its folds.
            const weight = brightness * brightness;
            channels.forEach((channel, at) => (sum[at] += channel * weight));
            total += weight;
        }
    }
    return total ? findUniform(sum[0] / total, sum[1] / total, sum[2] / total) : findUniform(0, 0, 0);
}
