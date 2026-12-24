import type { IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import { INK } from "../core/VfxPalette";
type Drawing = readonly string[];
interface Look {
    /** Views of a piece that turns over in the air, side by side. */
    drawings: readonly Drawing[];
    /** Colours of a, b, c, … for every variant. */
    colors: readonly (readonly number[])[];
}
const { olive, earth, snow, steel, smoke, amber, blue, red } = INK;
/** Broad, slanted, edge on, slanted the other way. */
const LEAF: Look = {
    drawings: [
        [".....", ".bc..", "abbc.", ".abb.", "....a"],
        [".....", "..c..", ".bb..", ".ab..", "a...."],
        [".....", ".....", "abbc.", ".....", "....."],
        [".....", ".c...", ".bb..", "..ba.", "...a."],
    ],
    colors: [[olive[3], olive[5], amber[4]], [earth[3], earth[5], amber[5]], [amber[1], amber[3], amber[4]], [red[2], amber[1], amber[3]], [amber[0], amber[2], amber[3]]],
};
const STRAW: Look = {
    drawings: [
        ["......", "abbbbc", "......"],
        [".....c", "..bbb.", "ab...."],
        ["...c..", "..b...", "..a..."],
        ["ab....", "..bbb.", ".....c"],
    ],
    colors: [[earth[3], earth[4], earth[5]], [earth[2], earth[3], earth[4]]],
};
const PAPER: Look = {
    drawings: [
        [".cccc...", ".cbbcc..", "ccbccc..", "ccccbc..", ".ccbbcc.", "..ccccc.", "....cc..", "........"],
        ["........", "..ccc...", ".ccbccc.", "ccccbccc", ".bbcccbb", "...bbb..", "........", "........"],
        ["........", "........", "ccc.....", ".cccccc.", "..aabbcc", "......a.", "........", "........"],
        ["...cc...", "..cccb..", "..cbbcb.", ".ccccbb.", ".cbbcba.", ".cccba..", "..cba...", "...a...."],
        ["........", ".....cc.", "...ccbc.", "..cbccb.", ".ccccb..", ".cbba...", "..a.....", "........"],
    ],
    colors: [[steel[1], steel[2], snow[4]], [smoke[3], smoke[5], smoke[6]], [steel[1], blue[3], snow[4]]],
};
/** A shopping bag full of wind. */
const BAG: Look = {
    drawings: [
        [".b...b..", ".bc.cb..", "bccccbb.", "bcccccbb", "bcccbcb.", ".bccbb..", "..bbb..."],
        ["........", "..b..bb.", ".bcccb..", "bccccccb", "bccbccb.", ".bbccb..", "...bb..."],
        ["..bb....", ".bccb...", "bcccccb.", ".bcccccb", "..bccbb.", "...bb.b.", ".....b.."],
        ["........", ".bbb....", "bcccbbb.", ".bcccccb", "..bbccb.", "....bb..", "........"],
    ],
    colors: [[steel[1], steel[3], snow[4]], [red[2], red[3], red[4]], [blue[2], blue[4], blue[5]]],
};
const TWIG: Look = {
    drawings: [
        ["....b..", "abbbbbb", "..a...."],
        ["...b...", "..bb...", ".ab.b.."],
        ["..a....", "bbbbba.", "....b.."],
    ],
    colors: [[earth[0], earth[1]], [earth[1], earth[2]]],
};
/** A lump of blown snow. */
const CLUMP: Look = {
    drawings: [[".cc.", "bccc", ".bb."], ["..c.", ".ccb", "..b."], [".c..", "bccb", "...."]],
    colors: [[snow[1], snow[2], snow[4]]],
};
/** A dry bush that rolls over the plain. */
const BUSH: Look = {
    drawings: [
        ["..a.ab...", ".ab.a.ba.", "a.abba.b.", ".ba.b.aba", "ab.abb.a.", ".a.b.ab.b", "ab.ab.a..", ".ab.a.ba.", "...a.b..."],
        ["...ab.a..", ".b.a.ab..", ".ab.ab.ab", "a.ab.b.a.", ".b.a.ab.b", "ab.ba.a..", ".a.b.ab.a", "..ab.a.b.", "..a..b..."],
        ["..b.a.b..", "ab.ab.a..", ".a.b.ab.b", "b.ab.a.a.", ".ab.ab.ab", "a.a.b.b..", ".b.ab.a.b", "..a.b.ab.", "...ab.a.."],
    ],
    colors: [[earth[2], earth[4]], [earth[1], earth[3]]],
};
/** A board of a fence or a roof, turning end over end. */
const PLANK: Look = {
    drawings: [
        ["..........", "ccccccccc.", "bbbbabbbbb", ".aaaaaaaaa"],
        [".......cc.", "....cccbba", "..ccbbbaa.", ".bbbaa...."],
        ["....cc....", "...cbba...", "...bba....", "..cba....."],
        [".cc.......", ".bbbcc....", "..aabbbcc.", "....aabbb."],
    ],
    colors: [[earth[0], earth[2], earth[3]], [earth[1], earth[3], earth[4]]],
};
/** Corrugated iron from a shed. */
const SHEET: Look = {
    drawings: [
        ["..cbcbcbc..", ".cbcbcbcba.", "cbcbcbcba..", ".aaaaaaa..."],
        ["...........", ".cccbcbcbc.", "..bababab..", "..........."],
        ["....cb.....", "...cbcba...", "..cbcbcba..", "...aaaa...."],
        [".cb........", "..cbcb.....", "...bcbcbc..", ".....aaaab."],
    ],
    colors: [[steel[0], steel[2], steel[3]], [earth[1], red[2], earth[3]]],
};
export const LITTER_ART = { leaf: LEAF, straw: STRAW, paper: PAPER, bag: BAG, twig: TWIG, clump: CLUMP, bush: BUSH, plank: PLANK, sheet: SHEET };
export type LitterName = keyof typeof LITTER_ART;
export function defineLitter(bank: SpriteBank, name: LitterName): SpriteRef {
    const { drawings, colors } = LITTER_ART[name];
    return bank.define(`weather.${name}`, {
        width: Math.max(...drawings.map(([row]) => row.length)), height: Math.max(...drawings.map(({ length }) => length)),
        frames: drawings.length, variants: colors.length,
    }, (canvas, frame, variant) => paint(canvas, drawings[frame], colors[variant]));
}
function paint(canvas: IndexedCanvas, drawing: Drawing, colors: readonly number[]): void {
    drawing.forEach((row, y) => [...row].forEach((cell, x) => {
        if (cell !== ".") {
            canvas.set(x, y, colors[cell.charCodeAt(0) - 97]);
        }
    }));
}
