import type { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
const { ink, steel, earth, olive, blue } = INK;
/** Small parts of houses that move or break. */
export interface HouseSprites {
    /** A broken window. */
    pane: SpriteRef;
    /** One wing of a shutter with its hinge on the left, from open to closed. */
    wing: SpriteRef;
    /** Light on a drop or on ice, for `BatchMode.Glow` and rows with tones. */
    twinkle: SpriteRef;
    /** Pieces of the streak of light that a lamp leaves on wet ground, for the same: the variants go from its middle to its ends. */
    shine: SpriteRef;
}
export const WING_FRAMES = 4;
export const SHINE_FRAMES = 6;
export function defineHouseSprites(bank: SpriteBank): HouseSprites {
    return {
        pane: bank.define("outdoors.pane", { width: 7, height: 8, variants: 5 }, (canvas, _frame, _variant, random) => drawPane(canvas, random)),
        wing: bank.define("outdoors.wing", { width: 11, height: 11, frames: WING_FRAMES, variants: 2 }, (canvas, frame, variant) => {
            const width = [5, 4, 2, 5][frame], slant = [0, 1, 2, 0][frame], isClosed = frame === WING_FRAMES - 1;
            const [dark, middle, light] = variant ? [olive[0], olive[1], olive[3]] : [earth[0], earth[1], earth[3]];
            const hinge = 5;
            for (let x = 0; x < width; x++) {
                const column = isClosed ? hinge + x : hinge - 1 - x, drop = Math.round((x / width) * slant);
                for (let y = 0; y < 8; y++) {
                    const isRim = y === 0 || y === 7 || x === width - 1;
                    canvas.set(column, 1 + y + drop, isRim ? dark : y % 2 ? middle : light);
                }
            }
        }),
        twinkle: bank.define("outdoors.twinkle", { width: 7, height: 7, frames: 5 }, (canvas, frame) => {
            const reach = [0, 1, 3, 1, 0][frame];
            for (let i = 1; i <= reach; i++) {
                const tone = i === reach && reach > 1 ? 4 : 6;
                canvas.set(3 + i, 3, tone);
                canvas.set(3 - i, 3, tone);
                canvas.set(3, 3 + i, tone);
                canvas.set(3, 3 - i, tone);
            }
            canvas.set(3, 3, frame === 0 || frame === 4 ? 5 : 8);
        }),
        shine: bank.define("outdoors.shine", { width: 11, height: 10, frames: SHINE_FRAMES, variants: 2 }, (canvas, _frame, isEnd, random) =>
            drawShine(canvas, isEnd ? 0.35 : 0.85, random)),
    };
}
/** Ripples break the light into short strokes. */
function drawShine(canvas: IndexedCanvas, strength: number, random: VfxRandom): void {
    for (let y = 0; y < canvas.height; y++) {
        if (random.chance(0.3 + strength * 0.75)) {
            const half = 0.6 + strength * random.range(0.8, 3.4), start = canvas.width / 2 + random.spread(1.4) - half;
            for (let i = 0; i < half * 2; i++) {
                canvas.set(start + i, y, 2 + strength * 4 + random.next() - Math.abs(i - half) * 0.7);
            }
        }
    }
}
/** A dark hole with a few splinters left in the frame. */
function drawPane(canvas: IndexedCanvas, random: VfxRandom): void {
    canvas.map((x, y) => x > 0 && x < 6 && y > 0 && y < 7 ? ink[0] : 0);
    for (const [x, y] of [[1, 1], [5, 1], [1, 6], [5, 6]]) {
        if (random.chance(0.7)) {
            canvas.set(x, y, steel[1]);
            canvas.set(x + (x < 3 ? 1 : -1), y, random.chance(0.4) ? steel[1] : blue[1]);
            canvas.set(x, y + (y < 3 ? 1 : -1), blue[1]);
        }
    }
    canvas.set(random.int(2, 4), random.int(3, 5), ink[3]);
}
