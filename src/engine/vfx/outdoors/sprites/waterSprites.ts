import type { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
const { steel, snow, blue } = INK;
/** Water that runs off roofs and ice that hangs there, for the palette row "master". */
export interface WaterSprites {
    /** Pieces of a falling jet: the frames lean from left to right, the variants go from the closed stream at the edge to single drops. */
    jet: SpriteRef;
    /** Where a jet hits the ground. */
    foam: SpriteRef;
    /** A single drop, for rows with tones. */
    drop: SpriteRef;
    /** Where one fell into water, seen from above. */
    ring: SpriteRef;
    /** Broken off, from short to long. */
    icicle: SpriteRef;
    /** Hailstones that jump on a roof and lie there for a moment. */
    hop: SpriteRef;
}
/** Pixels of one piece, and how many of them it leans to each side at most. */
export const JET_LENGTH = 8;
export const JET_LEAN = 5;
export const JET_STAGES = 5;
export const FOAM_FRAMES = 6;
export const ICICLE_SIZES = 3;
/** For every stage of a jet: the share of rows with water, how wide it scatters, and how much of it is bright. */
const JET: readonly (readonly [fill: number, spread: number, bright: number])[] = [[1, 0.5, 0.5], [0.94, 0.8, 0.36], [0.72, 1.3, 0.24], [0.4, 2.4, 0.14], [0.2, 3.6, 0.06]];
export function defineWaterSprites(bank: SpriteBank): WaterSprites {
    return {
        jet: bank.define("outdoors.jet", { width: 19, height: JET_LENGTH, frames: JET_LEAN * 2 + 1, variants: JET_STAGES * 3 }, (canvas, frame, variant, random) =>
            drawJet(canvas, frame - JET_LEAN, JET[Math.floor(variant / 3)], random)),
        foam: bank.define("outdoors.foam", { width: 17, height: 11, frames: FOAM_FRAMES, variants: 3, lift: 3 },
            (canvas, frame, _variant, random) => drawFoam(canvas, frame / FOAM_FRAMES, random)),
        drop: bank.define("outdoors.drop", { width: 1, height: 3 }, (canvas) => [4, 6, 8].forEach((tone, y) => canvas.set(0, y, tone))),
        ring: bank.define("outdoors.ring", { width: 11, height: 11, frames: 4 }, (canvas, frame) =>
            canvas.map((x, y) => Math.abs(Math.hypot(x - 5, y - 5) - frame * 1.5) < 0.6 ? (x + y < 10 ? snow[3] : steel[3]) : 0)),
        icicle: bank.define("outdoors.icicle", { width: 3, height: 11, frames: ICICLE_SIZES }, (canvas, frame) => {
            const length = [4, 7, 11][frame], top = Math.floor((canvas.height - length) / 2);
            for (let row = 0; row < length; row++) {
                canvas.set(1, top + row, row < length * 0.7 ? snow[4] : snow[3]);
                if (row < length * 0.55) {
                    canvas.set(2, top + row, blue[5]);
                }
                if (row < length * 0.3) {
                    canvas.set(0, top + row, snow[2]);
                }
            }
        }),
        hop: bank.define("outdoors.hop", { width: 11, height: 13, frames: 9, variants: 4, lift: 5 },
            (canvas, frame, _variant, random) => drawHop(canvas, frame, random)),
    };
}
/** @param lean Pixels to the right from the top to the bottom */
function drawJet(canvas: IndexedCanvas, lean: number, [fill, spread, bright]: (typeof JET)[number], random: VfxRandom): void {
    for (let y = 0; y < canvas.height; y++) {
        if (!random.chance(fill)) {
            continue;
        }
        const x = canvas.width / 2 + ((y + 0.5) / canvas.height - 0.5) * lean + (spread > 1 ? random.spread(spread) : 0);
        canvas.set(x, y, random.chance(bright) ? snow[3] : snow[1]);
        if (spread < 1 && random.chance(1.2 - spread)) {
            canvas.set(x + 1, y, random.chance(bright * 0.6) ? snow[2] : steel[2]);
        }
        else if (random.chance(0.3)) {
            canvas.set(x + random.spread(spread + 1), y, steel[2]);
        }
    }
}
/** Water splashes up all the time, drops fly to both sides and a ring runs outwards. */
function drawFoam(canvas: IndexedCanvas, phase: number, random: VfxRandom): void {
    const middle = canvas.width / 2, ground = canvas.height - 3;
    const ring = 2 + phase * 6.5;
    for (let angle = 0; angle < Math.PI * 2; angle += 0.16) {
        if (Math.sin(angle * 3 + phase * 9) > phase * 1.6 - 0.9) {
            canvas.set(middle + Math.cos(angle) * ring, ground + Math.sin(angle) * ring * 0.5, phase < 0.5 ? snow[2] : steel[2]);
        }
    }
    for (let drop = 0; drop < 7; drop++) {
        const own = (phase + random.next()) % 1, side = random.spread(1), rise = random.range(4, 8.5);
        const x = middle + side * (1.5 + own * 6), y = ground - 4 * rise * own * (1 - own);
        canvas.set(x, y, own < 0.45 ? snow[4] : snow[2]);
        if (own < 0.3) {
            canvas.set(x, y + 1, snow[2]);
        }
    }
    canvas.rect(Math.floor(middle) - 1, ground - 1, 3, 2, snow[3]);
}
/** One jump, a smaller one, then it lies still and melts. */
function drawHop(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const way = random.spread(3.5), rise = random.range(5, 9), ground = canvas.height - 2;
    const isFirst = frame < 5, own = isFirst ? (frame + 0.5) / 5 : (frame - 4.5) / 3;
    const total = (frame + 0.5) / 8;
    const height = frame > 7 ? 0 : 4 * own * (1 - own) * (isFirst ? rise : rise * 0.3);
    const x = Math.round(canvas.width / 2 + way * (total * 2 - 1)), y = Math.round(ground - height);
    canvas.rect(x, y, 2, 2, snow[3]);
    canvas.set(x, y, snow[4]);
    canvas.set(x + 1, y + 1, snow[1]);
    if (frame === 0) {
        canvas.set(x - 2, y - 1, snow[2]);
        canvas.set(x + 3, y - 1, snow[2]);
    }
}
