import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
const { ink, steel, snow } = INK;
/** What clings to a wire. */
export enum WireCover {
    None = 0,
    Snow = 1,
    /** A glaze with first drops that freeze. */
    Glaze = 2,
    /** Long icicles. */
    Ice = 3
}
/** Pixels from one end of a piece to the other, the longer way. */
export const WIRE_LENGTH = 8;
const SLOPES = WIRE_LENGTH * 2 + 1;
/** Different pieces with the same cover, so that no pattern repeats along a wire. */
const TWINS = 3;
/** Every how many pixels an icicle can hang, how many places stay free, and the shortest and longest one by cover. */
const TOOTH = 2;
const ICICLES: Partial<Record<WireCover, { readonly gaps: number; readonly length: readonly [number, number] }>> = {
    [WireCover.Glaze]: { gaps: 0.8, length: [1, 2] }, [WireCover.Ice]: { gaps: 0.45, length: [2, 7] },
};
/** Colour of the ice, and the share of pixels that glitter in it. */
const GLAZE: Partial<Record<WireCover, readonly [number, number, number]>> = {
    [WireCover.Glaze]: [steel[3], snow[2], 0.16], [WireCover.Ice]: [snow[1], snow[3], 0.4],
};
/** Share of a wire where the snow has already come off, and where it lies in lumps. */
const BARE = 0.14;
const LUMPS = 0.3;
/** Pieces of a wire in all directions, for the palette row "master". */
export function defineWireSprite(bank: SpriteBank): SpriteRef {
    const middle = WIRE_LENGTH;
    return bank.define("outdoors.wire", { width: middle * 2 + 1, height: middle * 2 + 1, frames: SLOPES * 2, variants: 4 * TWINS }, (canvas, frame, variant, random) => {
        const cover: WireCover = Math.floor(variant / TWINS);
        const isFlat = frame < SLOPES, slope = (frame % SLOPES) - WIRE_LENGTH;
        const glaze = GLAZE[cover], icicles = ICICLES[cover];
        for (let i = -WIRE_LENGTH / 2; i <= WIRE_LENGTH / 2; i++) {
            const side = Math.round((i * slope) / WIRE_LENGTH);
            const x = middle + (isFlat ? i : side), y = middle + (isFlat ? side : i);
            canvas.set(x, y, !glaze ? ink[1] : random.chance(glaze[2]) ? glaze[1] : glaze[0]);
            if (cover === WireCover.Snow && isFlat && !random.chance(BARE)) {
                canvas.set(x, y - 1, snow[3]);
                canvas.set(x, y - 2, random.chance(LUMPS) ? snow[4] : 0);
            }
        }
        for (let i = -WIRE_LENGTH / 2 + 1; icicles && isFlat && i < WIRE_LENGTH / 2; i += TOOTH) {
            if (random.chance(icicles.gaps)) {
                continue;
            }
            const [shortest, longest] = icicles.length;
            const length = Math.round(shortest + (longest - shortest) * random.next() ** 2), top = middle + Math.round((i * slope) / WIRE_LENGTH);
            for (let row = 1; row <= length; row++) {
                canvas.set(middle + i, top + row, row < length * 0.7 ? snow[random.chance(0.4) ? 4 : 3] : snow[2]);
            }
        }
    });
}
/** @returns The image of a piece that leads so many pixels to the right and down. */
export function getWireImage(right: number, down: number, cover: WireCover, piece: number): number {
    const isFlat = Math.abs(right) >= Math.abs(down);
    const long = isFlat ? right : down, short = isFlat ? down : right;
    const frame = Math.round((short / (long || 1)) * WIRE_LENGTH) + WIRE_LENGTH + (isFlat ? 0 : SLOPES);
    return (cover * TWINS + ((piece * 7) % 5) % TWINS) * SLOPES * 2 + frame;
}
