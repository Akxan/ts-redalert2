import { color } from './colors';
import type { PictureFit } from './fitPicture';
/** Order in which the pixels of a field of 4x4 change to the next tone. */
const ORDER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const TONES = 9;
/** Rows of the shade for a window: the darkness begins a little above the name. */
export const shadeHeight = ({ foot, title }: PictureFit): number => foot + Math.round(title * 1.75);
/** Darkness that rises from the bottom behind the texts, in tones of the pixels of the picture. */
export function paintShade(canvas: HTMLCanvasElement, fit: PictureFit, ink: string): void {
    const width = canvas.width = fit.width, height = canvas.height = shadeHeight(fit), context = canvas.getContext('2d');
    if (!context) {
        return;
    }
    const image = context.createImageData(width, height), pixels = new Uint32Array(image.data.buffer), base = color(ink) & 0xffffff, full = height - fit.foot + 4;
    for (let y = 0; y < height; y++) {
        const t = Math.min(1, y / full), wanted = (t * t * (3 - 2 * t)) ** 0.9 * TONES;
        for (let x = 0; x < width; x++) {
            const tone = Math.min(TONES, Math.floor(wanted + (ORDER[(y & 3) * 4 + (x & 3)] + 0.5) / 16));
            pixels[y * width + x] = ((Math.round((tone / TONES) * 255) << 24) | base) >>> 0;
        }
    }
    context.putImageData(image, 0, 0);
}
