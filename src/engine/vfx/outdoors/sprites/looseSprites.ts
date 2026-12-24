import type { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
const { ink, steel, earth, red, smoke, snow, olive, blue } = INK;
/** What the wind takes along, for the palette row "master". The frames are half a turn: broad side, edge, back side. */
export interface LooseSprites {
    /** Corrugated iron: bare, rusty, painted. */
    sheet: SpriteRef;
    /** Tiles and slates. */
    tile: SpriteRef;
    board: SpriteRef;
    /** Pages of a newspaper and bags. */
    paper: SpriteRef;
    /** A torn tarpaulin. */
    cloth: SpriteRef;
}
export const TURN_FRAMES = 8;
type Tones = readonly [edge: number, dark: number, middle: number, light: number, glare: number];
/** @param turn 0 to 1 for half a turn */
type Draw = (canvas: IndexedCanvas, turn: number, width: number, height: number, tones: Tones, random: VfxRandom) => void;
const SHEETS: readonly Tones[] = [
    [ink[2], steel[0], steel[1], steel[2], steel[4]],
    [ink[1], earth[0], earth[1], earth[2], earth[3]],
    [ink[1], olive[1], olive[2], olive[3], olive[4]],
];
const TILES: readonly Tones[] = [
    [red[0], red[1], earth[1], earth[2], earth[3]],
    [ink[0], ink[3], ink[4], steel[0], steel[1]],
];
const BOARDS: readonly Tones[] = [
    [earth[0], earth[1], earth[2], earth[3], earth[4]],
    [ink[1], smoke[2], smoke[3], smoke[4], smoke[5]],
];
const PAPERS: readonly Tones[] = [
    [steel[1], snow[1], snow[2], snow[3], snow[4]],
    [earth[2], earth[3], earth[4], earth[5], snow[3]],
];
const CLOTHS: readonly Tones[] = [
    [olive[0], olive[1], olive[2], olive[3], olive[4]],
    [blue[0], blue[1], blue[2], blue[3], blue[4]],
    [smoke[1], earth[1], earth[3], earth[4], earth[5]],
];
export function defineLooseSprites(bank: SpriteBank): LooseSprites {
    const plate = (name: string, width: number, height: number, kinds: readonly Tones[], draw: Draw) =>
        bank.define(name, { width: width + 4, height: height + 4, frames: TURN_FRAMES, variants: kinds.length },
            (canvas, frame, variant, random) => draw(canvas, frame / TURN_FRAMES, width, height, kinds[variant], random));
    return {
        sheet: plate("outdoors.sheet", 13, 9, SHEETS, (canvas, turn, width, height, tones) => {
            drawPlate(canvas, turn, width, height, tones);
            // The waves of the iron run along the short side.
            canvas.map((x, _y, color) => color === tones[2] && x % 3 === 0 ? tones[1] : color === tones[3] && x % 3 === 0 ? tones[2] : color);
        }),
        tile: plate("outdoors.tile", 5, 4, TILES, drawPlate),
        board: plate("outdoors.board", 14, 3, BOARDS, drawPlate),
        paper: plate("outdoors.paper", 6, 5, PAPERS, drawCloth),
        cloth: plate("outdoors.cloth", 15, 11, CLOTHS, drawCloth),
    };
}
/** A stiff plate that turns around its long axis. */
function drawPlate(canvas: IndexedCanvas, turn: number, width: number, height: number, [edge, dark, middle, light, glare]: Tones): void {
    const open = Math.cos(turn * Math.PI), slant = Math.sin(turn * Math.PI);
    const reach = Math.max(0.5, (Math.abs(open) * height) / 2);
    const isBack = open < 0;
    const face = isBack ? dark : Math.abs(open) > 0.8 ? middle : light;
    const { width: canvasWidth, height: canvasHeight } = canvas;
    canvas.map((x, y) => {
        const down = y + 0.5 - canvasHeight / 2;
        const right = x + 0.5 - canvasWidth / 2 + (down / reach) * slant * 1.6 * (isBack ? -1 : 1);
        if (Math.abs(down) > reach || Math.abs(right) > width / 2) {
            return 0;
        }
        if (reach < 1.2) {
            return down < 0 ? glare : edge;
        }
        return down < 1 - reach ? (isBack ? middle : glare) : down > reach - 1 ? edge : right > width / 2 - 1 ? edge : face;
    });
}
/** Something soft: it folds in waves, the hollows are dark. */
function drawCloth(canvas: IndexedCanvas, turn: number, width: number, height: number, [edge, dark, middle, light, glare]: Tones, random: VfxRandom): void {
    const phase = turn * Math.PI * 2, bend = random.range(0.7, 1.1);
    const tones = [dark, middle, light, glare];
    const { width: canvasWidth, height: canvasHeight } = canvas;
    canvas.map((x, y) => {
        const right = (x + 0.5 - canvasWidth / 2) / (width / 2);
        const lift = Math.sin(right * 2.6 * bend - phase) * 0.32 + Math.sin(right * 5.1 + phase * 2) * 0.1;
        const reach = 0.5 + 0.32 * Math.cos(right * 1.9 + phase);
        const down = (y + 0.5 - canvasHeight / 2) / (height / 2) - lift;
        if (Math.abs(down) > reach || Math.abs(right) > 1 - 0.14 * Math.sin(down * 5 + phase)) {
            return 0;
        }
        const slope = Math.cos(right * 2.6 * bend - phase) - down * 0.5;
        return down > reach - 2 / height ? edge : tones[Math.min(3, Math.max(0, Math.round(1.4 + slope * 1.5)))];
    });
}
