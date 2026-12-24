import { createNoise, type IndexedCanvas, lumpyOutline } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
/** Bones that light up inside somebody who gets an electric shock. */
const HUMAN_BONES = [[
    ".....iWW......",
    "....iWWWW.....",
    "....WkWkW.....",
    "....iWWWi.....",
    ".....hkh......",
    "W.....i.....W.",
    "iW.iWWWWWi.Wi.",
    ".iWi..i..iWi..",
    "...iWWWWWi....",
    "......i.......",
    "...hWWWWWh....",
    "......i.......",
    "....hWWWh.....",
    "....WiWiW.....",
    "....W...W.....",
    "...hW...Wh....",
    "...W.....W....",
    "...W.....W....",
    "..hW.....Wh...",
    "..WW.....WW...",
], [
    "......WWi.....",
    ".....WWWWi....",
    ".....WkWkW....",
    ".....iWWWi....",
    "......hkh.....",
    "......i.......",
    "...iWWWWWi....",
    "..Wi..i..iW...",
    "..W.WWWWW.W...",
    ".Wi...i...iW..",
    ".W.hWWWWWh.W..",
    "W.....i.....W.",
    "....hWWWh.....",
    "....WiWiW.....",
    "...W.....W....",
    "...W.....Wh...",
    "..Wh......W...",
    "..W.......W...",
    ".Wh......hW...",
    ".WW......WW...",
]];
const ANIMAL_BONES = [
    "...............iWW....",
    "W.............iWkWWW..",
    ".W............WWWiiWW.",
    "..Wi.i.i.i.i.iWi......",
    "...WWWWWWWWWWWi.......",
    "...W.W.W.W.W.W........",
    "...Wi.i.i.i.iWi.......",
    "...W.h.h.h.h.W........",
    "..Wi........iW........",
    "..W..........Wi.......",
    "...W..........W.......",
    "..WW.........WW.......",
];
/** Inside and edge of something that cools down. */
const HOT = [[INK.fire[6], INK.fire[5]], [INK.fire[5], INK.fire[3]], [INK.fire[2], INK.fire[1]]];
const TONES: Record<string, number> = { W: INK.snow[4], i: INK.blue[5], h: INK.blue[3], k: INK.ink[0] };
function drawBones(canvas: IndexedCanvas, rows: readonly string[]): void {
    const left = (canvas.width - rows[0].length) >> 1;
    rows.forEach((row, y) => [...row].forEach((letter, x) => {
        if (TONES[letter]) {
            canvas.set(left + x, y, TONES[letter]);
        }
    }));
}
/** What is left of somebody who burned up in a moment: a grey heap with a dark ring. */
function drawAsh(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const shape = lumpyOutline(random, 0.16, 4);
    const { width, height } = canvas;
    canvas.map((x, y) => {
        const dx = (x + 0.5 - width / 2) / (width * 0.42);
        const dy = (y + 0.5 - height * 0.6) / (height * 0.36);
        const distance = Math.hypot(dx, dy) / shape(Math.atan2(dy, dx));
        if (distance > 1) {
            return 0;
        }
        const light = 1.1 - distance - dx * 0.35 - dy * 0.5 + (noise(x * 0.6, y * 0.8) - 0.5) * 0.9;
        const tone = distance > 0.86 ? 0 : light > 0.95 ? 5 : light > 0.6 ? 4 : light > 0.25 ? 3 : 1;
        const glows = frame === 0 && noise(x * 0.9 + 20, y * 0.9) > 0.72;
        return glows ? INK.fire[3] : INK.smoke[tone];
    });
}
/** A pool of slime that spreads. */
function drawSlime(canvas: IndexedCanvas, frame: number, frames: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const shape = lumpyOutline(random, 0.13, 3);
    const { width, height } = canvas;
    const size = 0.4 + (0.6 * frame) / (frames - 1);
    canvas.map((x, y) => {
        const dx = (x + 0.5 - width / 2) / (width * 0.44 * size);
        const dy = (y + 0.5 - height / 2) / (height * 0.42 * size);
        const distance = Math.hypot(dx, dy) / shape(Math.atan2(dy, dx));
        if (distance > 1) {
            return 0;
        }
        const wave = noise(x * 0.3, y * 0.6);
        return INK.green[distance > 0.86 ? 0 : wave > 0.8 && distance < 0.7 ? 4 : wave > 0.42 ? 2 : 1];
    });
}
export interface DyingSprites {
    /** Two postures of a human, then an animal twice. */
    bones: SpriteRef;
    /** Glowing, then cold. */
    ash: SpriteRef;
    slime: SpriteRef;
    /** Edge of a hot cut: white, yellow, red. */
    cut: SpriteRef;
    /** The same for a hole. */
    hole: SpriteRef;
}
export function defineDyingSprites(bank: SpriteBank): DyingSprites {
    return {
        bones: bank.define("gore-bones", { width: 22, height: 20, frames: 2, variants: 2 }, (canvas, frame, variant) =>
            drawBones(canvas, variant ? ANIMAL_BONES : HUMAN_BONES[frame])),
        ash: bank.define("gore-ash", { width: 18, height: 10, frames: 2, variants: 2 }, (canvas, frame, _variant, random) =>
            drawAsh(canvas, frame, random)),
        slime: bank.define("gore-slime", { width: 34, height: 16, frames: 5, variants: 3 }, (canvas, frame, _variant, random) =>
            drawSlime(canvas, frame, 5, random)),
        cut: bank.define("gore-cut", { width: 10, height: 2, frames: HOT.length }, (canvas, frame) => {
            canvas.rect(1, 0, 8, 1, HOT[frame][0]);
            canvas.rect(0, 1, 10, 1, HOT[frame][1]);
        }),
        hole: bank.define("gore-hole", { width: 4, height: 4, frames: HOT.length }, (canvas, frame) => {
            canvas.rect(1, 0, 2, 4, HOT[frame][1]);
            canvas.rect(0, 1, 4, 2, HOT[frame][1]);
            canvas.rect(1, 1, 2, 2, HOT[frame][0]);
        }),
    };
}
