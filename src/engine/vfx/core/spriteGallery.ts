import type { IndexedCanvas } from "./IndexedCanvas";
import { TONES } from "./VfxPalette";
/** A painted image without its empty border, as it goes into the atlas. */
export interface CutImage {
    /** Lines of `stride` bytes, of which the image begins at `start`. */
    data: Uint8Array;
    stride: number;
    start: number;
    width: number;
    height: number;
    /** Mean tone, see `SpriteRef.tone`. */
    tone: number;
}
/**
 * The images of all sprites that are painted while the effects of a match are put together. They take a second or two on an
 * old computer and look the same on every map, so they are painted once: in the menu if there is time, else by the first match.
 */
const gallery = new Map<string, CutImage[]>();
export function findInGallery(name: string): CutImage[] | undefined {
    return gallery.get(name);
}
export function hangInGallery(name: string, images: CutImage[]): void {
    gallery.set(name, images);
}
export function clearGallery(): void {
    gallery.clear();
}
export function cutImage(image: IndexedCanvas): CutImage {
    const [marginX, marginY] = getMargins(image), { width, height, data } = image;
    return {
        data, stride: width, start: marginX + marginY * width, width: width - marginX * 2, height: height - marginY * 2, tone: getMeanTone(data),
    };
}
function getMeanTone(data: Uint8Array): number {
    let sum = 0, count = 0;
    for (let i = 0; i < data.length; i++) {
        if (data[i]) {
            sum += Math.min(data[i], TONES);
            count++;
        }
    }
    return count ? sum / count : 0;
}
/** Empty border that can be cut off on both sides without moving the centre. */
function getMargins({ width, height, data }: IndexedCanvas): [number, number] {
    let marginX = Math.floor((width - 1) / 2), marginY = Math.floor((height - 1) / 2);
    for (let y = 0; y < height; y++) {
        // The margin only ever shrinks, so what lies further inside does not matter.
        for (let left = y * width, right = left + width - 1, x = 0; x < marginX; x++) {
            if (data[left + x] || data[right - x]) {
                marginX = x;
            }
        }
    }
    const isEmpty = (y: number) => !data.subarray(y * width, (y + 1) * width).some((color) => color);
    for (let y = 0; y < marginY; y++) {
        if (!isEmpty(y) || !isEmpty(height - 1 - y)) {
            marginY = y;
        }
    }
    return [marginX, marginY];
}
