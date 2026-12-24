import { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
import { drawFlatViews } from "../cut/imageCut";
import { BRICK, place, STEEL, WOOD, type Tones } from "./drawing";
const { ink, smoke, earth, steel, snow, red, blue, green } = INK;
const VIEWS = 3;
/** What is inside of buildings where people live and work, shown with the palette row "master". */
export interface HouseSprites {
    /** Tiles and shingles of a roof. */
    tile: SpriteRef;
    /** Chair, table, bed, cupboard, sofa, stove. */
    furniture: SpriteRef;
    paper: SpriteRef;
    /** Drums that roll out of stores and refineries. */
    drum: SpriteRef;
}
export function defineHouseSprites(bank: SpriteBank): HouseSprites {
    return {
        tile: bank.define("wreck.tile", { width: 9, height: 7, frames: VIEWS, variants: 3 }, (canvas, frame, variant, random) =>
            place(canvas, drawFlatViews(drawTile(TILES[variant], random), VIEWS, 1, ink[1])[frame])),
        furniture: bank.define("wreck.furniture", { width: 17, height: 15, variants: 6 }, (canvas, _frame, variant) => {
            FURNITURE[variant](canvas);
            canvas.outline(ink[1]);
        }),
        paper: bank.define("wreck.paper", { width: 5, height: 5, frames: 4, variants: 2 }, drawPaper),
        drum: bank.define("wreck.drum", { width: 11, height: 11, frames: VIEWS, variants: DRUMS.length }, drawDrum),
    };
}
const TILES: readonly Tones[] = [BRICK, [smoke[1], smoke[2], smoke[3], smoke[4]], [red[0], red[1], red[2], red[3]]];
function drawTile(tones: Tones, random: VfxRandom): IndexedCanvas {
    const canvas = new IndexedCanvas(random.int(5, 7), 5);
    const slant = random.int(0, 2);
    canvas.map((x, y) => y === 0 && x < slant ? 0 : y === 4 && x > canvas.width - 2 - slant ? 0 : y === 0 ? tones[3] : y === 4 ? tones[0] : x % 3 === 2 ? tones[1] : tones[2]);
    return canvas;
}
const FURNITURE: readonly ((canvas: IndexedCanvas) => void)[] = [
    // Chair
    (canvas) => {
        canvas.rect(5, 2, 1, 10, WOOD[1]);
        canvas.rect(5, 2, 5, 4, WOOD[2]);
        canvas.rect(5, 2, 5, 1, WOOD[3]);
        canvas.rect(5, 7, 7, 2, WOOD[3]);
        canvas.rect(11, 8, 1, 5, WOOD[1]);
        canvas.rect(8, 9, 1, 4, WOOD[0]);
    },
    // Table
    (canvas) => {
        canvas.rect(2, 5, 13, 2, WOOD[3]);
        canvas.rect(2, 7, 13, 1, WOOD[1]);
        for (const x of [3, 7, 13]) {
            canvas.rect(x, 8, 1, 5, WOOD[x === 7 ? 0 : 1]);
        }
    },
    // Bed
    (canvas) => {
        canvas.rect(2, 4, 2, 8, STEEL[1]);
        canvas.rect(14, 6, 1, 6, STEEL[1]);
        canvas.rect(4, 7, 10, 3, snow[2]);
        canvas.rect(4, 6, 3, 2, snow[3]);
        canvas.rect(8, 7, 6, 3, blue[2]);
        canvas.rect(8, 7, 6, 1, blue[3]);
    },
    // Cupboard
    (canvas) => {
        canvas.rect(4, 1, 9, 12, WOOD[2]);
        canvas.rect(4, 1, 9, 1, WOOD[3]);
        canvas.rect(8, 2, 1, 11, WOOD[0]);
        canvas.rect(12, 2, 1, 11, WOOD[1]);
        canvas.set(7, 7, steel[3]);
        canvas.set(9, 7, steel[3]);
    },
    // Sofa
    (canvas) => {
        canvas.rect(2, 4, 13, 5, green[1]);
        canvas.rect(2, 4, 13, 1, green[2]);
        canvas.rect(3, 8, 11, 3, green[2]);
        canvas.rect(1, 6, 2, 6, green[1]);
        canvas.rect(14, 6, 2, 6, green[0]);
    },
    // Stove
    (canvas) => {
        canvas.rect(4, 3, 9, 10, steel[3]);
        canvas.rect(4, 3, 9, 2, steel[4]);
        canvas.rect(12, 5, 1, 8, steel[1]);
        canvas.rect(6, 7, 5, 4, ink[2]);
        canvas.set(6, 4, red[3]);
        canvas.set(9, 4, ink[3]);
    },
];
function drawPaper(canvas: IndexedCanvas, frame: number, variant: number): void {
    const height = [3, 2, 1, 2][frame];
    canvas.rect(1, 1, 3, height, frame === 3 ? snow[2] : snow[4]);
    if (frame === 0) {
        canvas.set(2, 2, variant ? blue[4] : smoke[5]);
    }
}
/** Painted ones, rusty ones and burnt ones, and how much of them is rust. */
const DRUMS: readonly { tones: Tones; rust: number }[] = [
    { tones: [red[0], red[1], red[2], red[3]], rust: 0.18 }, { tones: [blue[0], blue[1], blue[2], blue[3]], rust: 0.12 },
    { tones: [earth[0], earth[1], earth[2], earth[3]], rust: 0.3 }, { tones: [steel[0], steel[0], steel[1], steel[2]], rust: 0.25 },
    { tones: [ink[1], ink[2], smoke[1], smoke[3]], rust: 0.16 }, { tones: [ink[0], ink[1], smoke[0], smoke[2]], rust: 0.08 },
];
function drawDrum(canvas: IndexedCanvas, frame: number, variant: number, random: VfxRandom): void {
    const { tones, rust } = DRUMS[variant];
    if (frame === VIEWS - 1) {
        canvas.ellipse(5.5, 5.5, 3.6, 3.6, tones[1]);
        canvas.ellipse(5.5, 5.5, 2.6, 2.6, tones[2]);
        canvas.set(4, 4, tones[3]);
    }
    else {
        const height = frame ? 6 : 8;
        canvas.map((x, y) => x < 2 || x > 8 || y < 1 || y > height ? 0 : y === 1 ? tones[3] : (y === 3 || y === height - 1) ? tones[0] : x < 4 ? tones[3] : x < 7 ? tones[2] : tones[1]);
    }
    canvas.paint((_x, _y, current) => current && random.chance(rust) ? random.pick([earth[1], earth[2]]) : current);
    canvas.outline(ink[1]);
}
