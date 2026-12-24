import { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
import { place, shorten, WOOD, type Tones } from "./drawing";
import { drawStump, STUMP_LIFT, STUMP_SIZE } from "./stump";
const { olive, earth, snow, steel } = INK;
/** Colours a crown can have, picked by the image of the tree. */
export type Foliage = "green" | "dry" | "snowy";
const FOLIAGE: Record<Foliage, Tones> = {
    green: [olive[1], olive[2], olive[3], olive[4]],
    dry: [earth[1], earth[2], earth[3], earth[4]],
    snowy: [steel[1], snow[1], snow[3], snow[4]],
};
const FRESH_WOOD: Tones = [earth[2], earth[3], earth[4], earth[5]];
/** Remains of trees and poles, shown with the palette row "master". */
export interface NatureSprites {
    /** Single leaves that flutter, frames are the turning leaf. */
    leaf: Record<Foliage, SpriteRef>;
    /** Handfuls of leaves with a twig. */
    tuft: Record<Foliage, SpriteRef>;
    splinter: SpriteRef;
    log: SpriteRef;
    stump: SpriteRef;
}
export function defineNatureSprites(bank: SpriteBank): NatureSprites {
    const each = <T>(define: (foliage: Foliage) => T): Record<Foliage, T> =>
        ({ green: define("green"), dry: define("dry"), snowy: define("snowy") });
    return {
        leaf: each((foliage) => bank.define("wreck.leaf." + foliage, { width: 5, height: 5, frames: 6, variants: 3 },
            (canvas, frame, variant) => drawLeaf(canvas, frame, FOLIAGE[foliage], variant))),
        tuft: each((foliage) => bank.define("wreck.tuft." + foliage, { width: 14, height: 14, frames: 3, variants: 5 },
            (canvas, frame, _variant, random) => drawTuft(canvas, frame, FOLIAGE[foliage], random))),
        splinter: bank.define("wreck.splinter", { width: 9, height: 5, frames: 3, variants: 5 }, (canvas, frame, variant, random) => {
            const front = new IndexedCanvas(random.int(4, 8), 3);
            front.line(0, 1, front.width - 1, variant % 2, WOOD[3]);
            front.line(1, 1 + (variant % 2), front.width - 2, 1 + (variant % 2), WOOD[1]);
            place(canvas, shorten(front, [1, 0.7, 0.4][frame]));
        }),
        log: bank.define("wreck.log", { width: 21, height: 9, frames: 3, variants: 3 }, (canvas, frame, _variant, random) =>
            place(canvas, shorten(drawLog(random), [1, 0.75, 0.45][frame]))),
        stump: bank.define("wreck.stump", { ...STUMP_SIZE, variants: 4, lift: STUMP_LIFT }, (canvas, _frame, variant, random) =>
            drawStump(canvas, variant, random, WOOD, FRESH_WOOD)),
    };
}
function drawLeaf(canvas: IndexedCanvas, frame: number, tones: Tones, variant: number): void {
    // Broad, tilted, edge, and back over the other side.
    const light = tones[variant === 2 ? 1 : 3];
    const dark = tones[variant === 2 ? 0 : 2];
    switch (frame) {
        case 0:
            canvas.rect(1, 1, 3, 2, light);
            canvas.set(1, 3, dark);
            canvas.set(3, 1, dark);
            break;
        case 1:
            canvas.rect(1, 2, 3, 1, light);
            canvas.set(2, 1, light);
            break;
        case 2:
            canvas.rect(1, 2, 3, 1, dark);
            break;
        case 3:
            canvas.rect(1, 1, 2, 2, dark);
            canvas.set(3, 3, dark);
            break;
        case 4:
            canvas.rect(2, 1, 1, 3, dark);
            break;
        default:
            canvas.rect(1, 2, 3, 1, light);
            canvas.set(3, 1, light);
    }
}
function drawTuft(canvas: IndexedCanvas, frame: number, tones: Tones, random: VfxRandom): void {
    const squash = [1, 0.75, 0.5][frame];
    const center = canvas.width / 2;
    canvas.line(center - 5, center + 1, center + random.int(2, 5), center - random.int(0, 3) * squash, WOOD[1]);
    const lumps = random.int(4, 6);
    for (let i = 0; i < lumps; i++) {
        const x = center + random.spread(3.6);
        const y = center + random.spread(3) * squash;
        const radius = random.range(1.5, 2.7);
        canvas.paint((px, py) => {
            const dx = (px + 0.5 - x) / radius;
            const dy = (py + 0.5 - y) / (radius * Math.max(0.6, squash));
            return dx * dx + dy * dy > 1 ? 0 : dx + dy < -0.7 ? tones[3] : dx + dy > 0.5 ? tones[0] : (px + py + i) % 3 ? tones[1] : tones[2];
        });
    }
}
function drawLog(random: VfxRandom): IndexedCanvas {
    const canvas = new IndexedCanvas(random.int(13, 18), 6);
    canvas.map((x, y) => {
        const ragged = x > canvas.width - 4 && (x + y * 2) % 3 === 0;
        return ragged || y > 4 ? 0 : y === 0 ? WOOD[3] : y === 4 ? WOOD[0] : (x * 2 + y * 5) % 7 < 2 ? WOOD[0] : y === 1 ? WOOD[2] : WOOD[1];
    });
    // Cut face with its rings.
    canvas.rect(0, 1, 2, 3, earth[4]);
    canvas.set(0, 2, earth[2]);
    canvas.set(0, 0, 0);
    canvas.set(0, 4, 0);
    return canvas;
}
