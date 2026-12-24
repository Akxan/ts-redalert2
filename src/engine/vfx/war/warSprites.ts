import type { IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import { INK } from "../core/VfxPalette";
import type { VfxRandom } from "../core/VfxRandom";
export interface WarSprites {
    /** Tumbling piece of paper, cloth or bark. The tones run from the charred middle to the edge. */
    scrap: SpriteRef;
    ash: SpriteRef;
    ember: SpriteRef;
    /** Glowing round of a machine gun that flies to the right. */
    round: SpriteRef;
    /** Seen from the side, hanging to the left or to the right. */
    parachute: SpriteRef;
    /** What stands or lies about where soldiers fought, one variant per `Relic`. */
    relic: SpriteRef;
}
export enum Relic {
    /** A rifle in the ground with a helmet on it, and a cross of two planks. */
    Rifle = 0,
    Cross = 1,
    Crate = 2,
    Drum = 3,
    Shells = 4,
    Tyre = 5,
    Sandbags = 6,
    Embers = 7
}
/** Width of a turning scrap, frame by frame. */
const TURNS = [1, 0.75, 0.35, 0.12, 0.35, 0.75, 1, 0.6];
function drawScrap(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const { width } = canvas;
    const middle = width / 2;
    const long = random.range(2.4, 3.6);
    const wide = random.range(1.6, 2.6) * TURNS[frame];
    const slant = random.range(0, Math.PI) + frame * 0.35;
    const cos = Math.cos(slant);
    const sin = Math.sin(slant);
    const bite = random.next() * Math.PI * 2;
    canvas.paint((x, y) => {
        const dx = x + 0.5 - middle;
        const dy = y + 0.5 - middle;
        const u = (dx * cos + dy * sin) / long;
        const v = (dy * cos - dx * sin) / Math.max(0.55, wide);
        const edge = Math.max(Math.abs(u), Math.abs(v)) + 0.18 * Math.sin(Math.atan2(v, u) * 3 + bite);
        return edge > 1 ? 0 : edge > 0.72 ? 6 : frame > 3 ? 2 : 3;
    });
}
/** Bright at the head, a glowing tail, and a shine around it. */
function drawRound(canvas: IndexedCanvas): void {
    const last = canvas.width - 1;
    const middle = (canvas.height - 1) / 2;
    canvas.paint((x, y) => {
        const heat = x / last;
        const away = Math.abs(y - middle);
        return away === 0 ? Math.round(2 + heat * 6) : heat > 0.35 && x < last ? Math.round(4.4 * heat) - away : 0;
    });
}
const PARACHUTE = [
    "...55554...",
    ".555544443.",
    "55554444333",
    "54.44.33.32",
    "2..2...2..2",
    ".2..2.2..2.",
    "..2.2.2.2..",
    "...22.22...",
    "....222....",
    "....121....",
];
const SILK: Record<string, number> = { "1": INK.ink[1], "2": INK.steel[0], "3": INK.steel[1], "4": INK.steel[3], "5": INK.steel[4] };
function drawParachute(canvas: IndexedCanvas, frame: number): void {
    PARACHUTE.forEach((row, y) => {
        const lean = Math.round(((y - 5) * (frame ? 1 : -1)) / 5);
        for (let x = 0; x < row.length; x++) {
            canvas.set(x + 2 + lean, y, SILK[row[x]] ?? 0);
        }
    });
}
/** Everything has been out in the rain for a while, so the colours are dull. */
const PAINT: Record<string, number> = {
    // Outline, iron and soot
    k: INK.ink[1], l: INK.ink[3], n: INK.smoke[1], m: INK.smoke[2], s: INK.steel[0], u: INK.steel[1], v: INK.steel[2],
    // Olive paint
    o: INK.olive[1], p: INK.olive[2], q: INK.olive[3],
    // Earth, and wood that has turned grey
    e: INK.earth[1], w: INK.earth[2], a: INK.smoke[3], b: INK.smoke[4],
    // Canvas
    c: INK.smoke[3], d: INK.smoke[4], h: INK.smoke[5],
    // Brass and rust
    y: INK.earth[2], z: INK.earth[3], r: INK.amber[0], t: INK.amber[1],
    f: INK.fire[2], g: INK.fire[4],
};
const RELIC_WIDTH = 17;
const RELIC_HEIGHT = 15;
/** Every one stands on the lower edge. */
const RELICS: Record<Relic, readonly string[]> = {
    [Relic.Rifle]: [
        "...kkk...",
        "..kuusk..",
        ".kuvsslk.",
        ".kssllkk.",
        "kklllkkkk",
        "....sk...",
        "....sk...",
        "....sk...",
        "...awk...",
        "...awk...",
        "....wk...",
        "....wek..",
        "..kwwek..",
        ".kewweekk",
        "kkekeeekk",
    ],
    [Relic.Cross]: [
        "....kk....",
        "...kbek...",
        "...kaek...",
        ".kkkaekkk.",
        "kbabaeabek",
        "keeewweeek",
        ".kkkaekkk.",
        "...kaek...",
        "...kbek...",
        "...kaek...",
        "...kaek...",
        ".kkkaekkk.",
        "kewwweeeek",
        ".kkeeekkk.",
    ],
    [Relic.Crate]: [
        ".....kkkk......",
        "...kkzykzkk....",
        ".kkzykyykzykk..",
        "kpkkzykyykkook.",
        "kqppkkyykkoook.",
        "kpqpppkkooook..",
        "kpbdppqooooook.",
        "kpppppqoooodok.",
        ".kkppppooookk..",
        "...kkppookk....",
        ".....kkkk......",
    ],
    [Relic.Drum]: [
        "..kkkkkk..",
        ".kmaacmmk.",
        "kakkkkkkmk",
        "kcakkkkmnk",
        "kcawcmmmnk",
        "kcwwrmmnkk",
        "knnnnnnnkk",
        "kcacwrmmnk",
        "kcaccmrnkk",
        "knnnnnnnkk",
        "kcacmmmmnk",
        "kmcccmmnkk",
        ".kkmmmnkk.",
        "...kkkk...",
    ],
    [Relic.Shells]: [
        ".....kkkk.......",
        "...kkzzyekkkkk..",
        ".kkzyyekzzyek...",
        "kzzyekkzyyekkkk.",
        "kyekkzzyekkzzyek",
        ".kkzzyekzyyek.k.",
        "..kyekkzzyekk...",
        "...kkk..kkkk....",
    ],
    [Relic.Tyre]: [
        "....kkkkkk....",
        "..kklllllnkk..",
        ".kllnkkkknllk.",
        "kllkkeeeekklnk",
        "klnkeeeeeeknnk",
        "kklnkkkkkknlkk",
        "kkkllnnnnllkkk",
        ".kkkkkkkkkkkk.",
        "...kkkkkkk....",
    ],
    [Relic.Sandbags]: [
        ".....kkkkkk.....",
        "...kkddhdcckk...",
        "...kdhdddccmk...",
        ".kkkkccccmkkkk..",
        "kdhddkkkkkdhdckk",
        "kdddccckddddccmk",
        "kcccmmmkcdcccmmk",
        ".kkkkkkkkkkkkkk.",
    ],
    [Relic.Embers]: [
        "...kk......kk...",
        "...kmk....kmk...",
        "....kmk..knk.k..",
        ".kk.knmkkmk.knk.",
        "kmnkkknmfgkknkk.",
        ".kknnkfgfnkknmkk",
        "..kkfgkkknfgkkk.",
        ".kknfkkfgkkfnkk.",
        "...kkkkkkkkkk...",
    ],
};
function drawRelic(canvas: IndexedCanvas, _frame: number, kind: Relic): void {
    const rows = RELICS[kind];
    const left = Math.floor((canvas.width - rows[0].length) / 2);
    rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
            canvas.set(left + x, canvas.height - rows.length + y, PAINT[row[x]] ?? 0);
        }
    });
}
export function defineWarSprites(bank: SpriteBank): WarSprites {
    return {
        scrap: bank.define("war.scrap", { width: 9, height: 9, frames: TURNS.length, variants: 5 },
            (canvas, frame, _variant, random) => drawScrap(canvas, frame, random)),
        ash: bank.define("war.ash", { width: 4, height: 4, frames: 4, variants: 3 }, (canvas, frame, variant) => {
            const isFlat = frame % 2 === 0;
            canvas.set(1, 1, 7);
            canvas.set(isFlat ? 2 : 1, isFlat ? 1 : 2, 6);
            if (variant === 2) {
                canvas.set(2, 2, 5);
            }
        }),
        ember: bank.define("war.ember", { width: 3, height: 3, frames: 4, variants: 3 }, (canvas, frame, variant) => {
            canvas.set(1, 1, frame === 3 ? 4 : 7);
            if (variant && frame !== 1) {
                canvas.set(2, 1, 5);
            }
            if (variant === 2 && frame !== 3) {
                canvas.set(1, 2, 4);
            }
        }),
        round: bank.define("war.round", { width: 15, height: 5 }, drawRound),
        parachute: bank.define("war.parachute", { width: 15, height: 10, frames: 2 }, drawParachute),
        relic: bank.define("war.relic", { width: RELIC_WIDTH, height: RELIC_HEIGHT, variants: Object.keys(RELICS).length, lift: 5 }, drawRelic),
    };
}
