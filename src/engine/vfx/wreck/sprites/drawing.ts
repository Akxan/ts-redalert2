import { IndexedCanvas } from "../../core/IndexedCanvas";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
/** Four tones of one material, dark to light. */
export type Tones = readonly [number, number, number, number];
export const STEEL: Tones = [INK.ink[2], INK.steel[0], INK.steel[1], INK.steel[2]];
export const IRON: Tones = [INK.ink[1], INK.ink[3], INK.steel[0], INK.steel[1]];
export const RUSTY: Tones = [INK.earth[0], INK.earth[1], INK.earth[2], INK.earth[3]];
export const CONCRETE: Tones = [INK.smoke[2], INK.smoke[3], INK.smoke[4], INK.smoke[5]];
export const BRICK: Tones = [INK.red[0], INK.red[1], INK.earth[2], INK.earth[3]];
export const WOOD: Tones = [INK.earth[0], INK.earth[1], INK.earth[2], INK.earth[3]];
export const CHARRED: Tones = [INK.ink[0], INK.smoke[0], INK.smoke[1], INK.smoke[3]];
/** Gives a filled shape a lit upper left and a dark lower right edge. */
export function bevel(canvas: IndexedCanvas, tones: Tones): void {
    const [, dark, middle, light] = tones;
    const shape = canvas.data.slice();
    const at = (x: number, y: number) => x >= 0 && y >= 0 && x < canvas.width && y < canvas.height ? shape[x + y * canvas.width] : 0;
    canvas.map((x, y, current) => !current ? 0
        : !at(x, y + 1) || !at(x + 1, y) ? tones[0]
            : !at(x, y - 1) || !at(x - 1, y) ? light
                : (x * 3 + y * 5) % 11 === 0 ? dark : middle);
}
/** Outline of a broken plate or lump around the centre of the canvas. */
export function brokenOutline(canvas: IndexedCanvas, random: VfxRandom, reachX: number, reachY: number, corners: number): [number, number][] {
    const start = random.range(0, Math.PI * 2);
    return Array.from({ length: corners }, (_, i) => {
        const angle = start + ((i + random.spread(0.28)) / corners) * Math.PI * 2;
        const reach = random.range(0.62, 1.05);
        return [canvas.width / 2 + Math.cos(angle) * reachX * reach, canvas.height / 2 + Math.sin(angle) * reachY * reach];
    });
}
/** Copies a drawing onto another one, centred. */
export function place(target: IndexedCanvas, source: IndexedCanvas): void {
    const left = Math.floor((target.width - source.width) / 2);
    const top = Math.floor((target.height - source.height) / 2);
    target.paint((x, y) => source.get(x - left, y - top));
}
/** A long round piece that points partly towards the viewer. */
export function shorten(front: IndexedCanvas, share: number): IndexedCanvas {
    const canvas = new IndexedCanvas(Math.max(2, Math.round(front.width * share)), front.height);
    canvas.map((x, y) => front.get(Math.min(front.width - 1, Math.floor((x + 0.5) / share)), y));
    return canvas;
}
