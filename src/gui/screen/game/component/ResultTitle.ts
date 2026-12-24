import type { Palette } from "@/data/Palette";
import type { ShpFile } from "@/data/ShpFile";
import type { Strings } from "@/data/Strings";
import { PixelRamps, rampAt } from "@/engine/gfx/pixel/PixelRamps";
export interface ResultWords {
    /** Small line above the word. */
    line: string;
    word: string;
}
interface Mask {
    width: number;
    height: number;
    isSet(x: number, y: number): boolean;
}
/** The words are painted in art pixels of this many pixels, like the title pictures. */
const CELL = 2;
const LINE_SIZE = 17;
const WORD_SIZE = 46;
const LINE_GAP = 7;
const MARGIN = 6;
/** Signs at least this opaque count as painted, everything below is the soft edge of the font. */
const EDGE = 105;
/** Latin letters in the type of the interface, as on the loading page; the Chinese signs come from the fonts of the system. */
const FONTS = '"Fira Sans Condensed", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Source Han Sans SC", "Heiti SC", "Arial Black", sans-serif';
const OUTLINE: readonly [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1], [1, 2], [2, 2], [2, 3]];
const OUTLINE_COLOR = "#060404";
/** What to say at the end, if the language of the interface has own words for it. Without them the title pictures are shown. */
export function getResultWords(strings: Strings, isVictory: boolean, isObserver: boolean): ResultWords | undefined {
    const [line, word] = isObserver
        ? ["ts:resultwatchedline", "ts:resultwatched"]
        : ["ts:resultline", isVictory ? "ts:resultvictory" : "ts:resultdefeat"];
    return strings.has(word) ? { line: strings.get(line), word: strings.get(word) } : undefined;
}
/** Title picture of the game files: "You are victorious" and the like, always in the language of these files. */
export function paintTitlePicture(image: ShpFile, palette: Palette, frame: number): HTMLCanvasElement {
    const canvas = createCanvas(image.width, image.height);
    const ctx = canvas.getContext("2d")!;
    const target = ctx.createImageData(image.width, image.height);
    const source = image.getImage(frame);
    for (let y = 0; y < source.height; y++) {
        for (let x = 0; x < source.width; x++) {
            const index = source.imageData[y * source.width + x];
            const column = x + source.x;
            const row = y + source.y;
            if (index && column < image.width && row < image.height) {
                const { r, g, b } = palette.getColor(index);
                target.data.set([r, g, b, 255], (row * image.width + column) * 4);
            }
        }
    }
    ctx.putImageData(target, 0, 0);
    return canvas;
}
/** The same in the language of the interface: letters cut into big pixels and lit from above. */
export function paintTitleWords({ line, word }: ResultWords, isVictory: boolean): HTMLCanvasElement {
    const small = cutText(line, LINE_SIZE);
    const large = cutText(word, WORD_SIZE);
    const width = Math.max(small.width, large.width) + 2 * MARGIN;
    const height = small.height + LINE_GAP + large.height + 2 * MARGIN;
    const canvas = createCanvas(width * CELL, height * CELL);
    const ctx = canvas.getContext("2d")!;
    paintMask(ctx, small, Math.round((width - small.width) / 2), MARGIN, isVictory);
    paintMask(ctx, large, Math.round((width - large.width) / 2), MARGIN + small.height + LINE_GAP, isVictory);
    return canvas;
}
/** Brightness of a letter pixel: lighter at the top, with a bright band through the middle, bevelled edges. */
export function getLetterLight(mask: Mask, x: number, y: number): number {
    const depth = mask.height > 1 ? y / (mask.height - 1) : 0;
    const isUpperEdge = !mask.isSet(x, y - 1) || !mask.isSet(x - 1, y);
    const isLowerEdge = !mask.isSet(x, y + 1) || !mask.isSet(x + 1, y);
    const edge = isUpperEdge ? 0.24 : isLowerEdge ? -0.26 : 0;
    return 0.78 - depth * 0.32 + edge + (Math.abs(depth - 0.46) < 0.05 ? 0.14 : 0);
}
function paintMask(ctx: CanvasRenderingContext2D, mask: Mask, left: number, top: number, isVictory: boolean): void {
    ctx.fillStyle = OUTLINE_COLOR;
    forEachPixel(mask, (x, y) => {
        for (const [offsetX, offsetY] of OUTLINE) {
            ctx.fillRect((left + x + offsetX) * CELL, (top + y + offsetY) * CELL, CELL, CELL);
        }
    });
    const ramp = isVictory ? PixelRamps.amber : PixelRamps.red;
    forEachPixel(mask, (x, y) => {
        ctx.fillStyle = rampAt(ramp, getLetterLight(mask, x, y));
        ctx.fillRect((left + x) * CELL, (top + y) * CELL, CELL, CELL);
    });
}
function forEachPixel(mask: Mask, paint: (x: number, y: number) => void): void {
    for (let y = 0; y < mask.height; y++) {
        for (let x = 0; x < mask.width; x++) {
            if (mask.isSet(x, y)) {
                paint(x, y);
            }
        }
    }
}
/** Hard pixels of a text, cropped to the rows that are used. */
function cutText(text: string, size: number): Mask {
    const font = `900 ${size}px ${FONTS}`;
    const canvas = createCanvas(1, 1);
    let ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.font = font;
    const width = Math.max(1, Math.ceil(ctx.measureText(text).width));
    canvas.width = width;
    canvas.height = 2 * size;
    ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.font = font;
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, size);
    const { data } = ctx.getImageData(0, 0, width, 2 * size);
    const isPainted = (x: number, y: number): boolean => data[(y * width + x) * 4 + 3] > EDGE;
    const rows = Array.from({ length: 2 * size }, (_, y) => y).filter((y) => {
        for (let x = 0; x < width; x++) {
            if (isPainted(x, y)) {
                return true;
            }
        }
        return false;
    });
    const top = rows[0] ?? 0;
    const height = rows.length ? rows[rows.length - 1] - top + 1 : 1;
    return {
        width,
        height,
        isSet: (x, y) => x >= 0 && y >= 0 && x < width && y < height && isPainted(x, y + top),
    };
}
function createCanvas(width: number, height: number): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
}
