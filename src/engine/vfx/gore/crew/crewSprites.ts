import { createNoise, IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK, type VfxPalette } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
import { drawStandIn } from "../goreSprites";
import { Suit } from "./occupants";
const { ink, steel, olive, amber, red, blue, earth, snow, skin, smoke, team } = INK;
/** Colours of one kind of clothes, dark to light. */
interface Cloth {
    jacket: readonly number[];
    trousers: readonly number[];
    helmet: readonly number[];
}
const TAN = [earth[1], earth[2], earth[4], earth[5], earth[5]];
const OVERALLS = [olive[0], olive[1], olive[2], olive[3], olive[4]];
const LEATHER = [ink[0], ink[1], ink[2], ink[3], ink[4]];
const CLOTHES: Record<Suit, Cloth> = {
    [Suit.Allied]: { jacket: TAN, trousers: TAN, helmet: [olive[0], olive[1], olive[2], olive[3], olive[4]] },
    [Suit.Soviet]: { jacket: [earth[0], earth[1], earth[2], earth[3], earth[3]], trousers: [ink[1], earth[0], earth[1], earth[2], earth[3]], helmet: LEATHER },
    [Suit.Third]: { jacket: [ink[1], ink[3], ink[4], steel[0], steel[1]], trousers: [ink[0], ink[1], ink[2], ink[3], ink[4]], helmet: [ink[2], ink[4], steel[0], steel[1], steel[2]] },
    [Suit.Pilot]: { jacket: [olive[1], olive[2], olive[3], olive[4], olive[4]], trousers: OVERALLS, helmet: [steel[0], steel[1], steel[3], snow[3], snow[4]] },
    [Suit.Sailor]: { jacket: [blue[0], blue[1], blue[2], blue[2], blue[3]], trousers: [ink[0], blue[0], blue[0], blue[1], blue[2]], helmet: [steel[1], steel[2], steel[3], snow[3], snow[4]] },
    [Suit.Civilian]: { jacket: [team[0], team[1], team[2], team[3], team[4]], trousers: [ink[1], blue[0], blue[1], blue[1], blue[2]], helmet: [earth[0], earth[0], earth[1], earth[2], earth[2]] },
};
/** What the pictures below are drawn with. The clothes get their colours afterwards. */
const LETTERS: Record<string, number> = {
    k: ink[1], K: ink[3], j: ink[4], s: skin[0], S: skin[1], v: skin[2], V: skin[3],
    r: red[1], R: red[2], x: red[3], X: red[4], n: steel[2], N: steel[3], a: amber[1], A: amber[2], b: amber[3], B: amber[4],
    e: earth[1], E: earth[2], f: earth[3], w: snow[3], W: snow[4], i: smoke[5],
};
/** Placeholders for jacket, trousers and helmet, five tones each. */
const PLACEHOLDERS = 240;
const TONES_EACH = 5;
"12345tTuUy67890".split("").forEach((letter, i) => (LETTERS[letter] = PLACEHOLDERS + i));
function drawPicture(canvas: IndexedCanvas, rows: readonly string[], top = Math.floor((canvas.height - rows.length) / 2)): void {
    const left = Math.floor((canvas.width - rows[0].length) / 2);
    rows.forEach((row, y) => [...row].forEach((letter, x) => {
        if (LETTERS[letter]) {
            canvas.set(left + x, top + y, LETTERS[letter]);
        }
    }));
}
function dress(canvas: IndexedCanvas, suit: Suit): void {
    const { jacket, trousers, helmet } = CLOTHES[suit];
    canvas.map((_x, _y, color) => {
        const place = color - PLACEHOLDERS;
        return place < 0 ? color : [jacket, trousers, helmet][Math.floor(place / TONES_EACH)][place % TONES_EACH];
    });
}
/** The figure that all soldiers without a picture have, in the clothes of a crew. The colours of the player stay on the shoulders. */
export function drawCrewman(suit: Suit): IndexedCanvas {
    const { jacket, trousers, helmet } = CLOTHES[suit];
    const figure = drawStandIn(false);
    const neck = Math.round(figure.height * 0.3);
    const waist = Math.round(figure.height * 0.56);
    figure.map((_x, y, color) => {
        const cloth = team.indexOf(color);
        const gear = olive.indexOf(color);
        if (cloth >= 0) {
            return cloth === 4 && suit !== Suit.Civilian ? team[3] : jacket[cloth];
        }
        return gear < 0 ? color : (y < neck ? helmet : y < waist ? jacket : trousers)[Math.min(4, gear)];
    });
    return figure;
}
/** Padded helmets of tank crews and what others wear, each from three sides. */
const HATS: Record<Suit, readonly (readonly string[])[]> = {
    [Suit.Allied]: [[
        "..0998..",
        ".099888.",
        "09aAb876",
        "98kKk877",
        ".7KjK76.",
        "..kkk6..",
    ], [
        ".0998.",
        "099887",
        "98kK87",
        "87jK76",
        ".6kk6.",
    ], [
        "8....7",
        "9kkkk7",
        "8KkkK6",
        ".7766.",
    ]],
    [Suit.Soviet]: [[
        "..0808..",
        ".080807.",
        "08080807",
        "8jKK0707",
        ".kKk077.",
        "..k.76..",
    ], [
        ".0808.",
        "080807",
        "8kkk07",
        "7jkK76",
        ".6..6.",
    ], [
        "8.....7",
        "0kkkkk7",
        "8ekkke6",
        ".87676.",
    ]],
    [Suit.Third]: [[
        "..098...",
        ".09988..",
        "0998877.",
        "9kKKk876",
        ".kjjk76.",
        "..66....",
    ], [
        ".098..",
        "099877",
        "9kKk76",
        "7kjk66",
        ".666..",
    ], [
        "8....7",
        "9kkkk7",
        "8kkkk6",
        ".8766.",
    ]],
    [Suit.Pilot]: [[
        "..0099..",
        ".0099987",
        "009bBA87",
        "09aAAk76",
        ".87kKk6.",
        "..7kK...",
    ], [
        ".0099.",
        "009987",
        "0bBA76",
        "9aAk66",
        ".7kk..",
    ], [
        "9....8",
        "9kkkk7",
        "8kKkk6",
        ".8776.",
    ]],
    [Suit.Sailor]: [[
        "..000990",
        ".00009988",
        "8kkkkkk77",
        ".kKkkKk..",
    ], [
        ".00998.",
        "0009987",
        ".kkkkk.",
        "..kk...",
    ], [
        ".8777.",
        "9kkkk7",
        "8eeee6",
        ".8776.",
    ]],
    [Suit.Civilian]: [[
        "..XxR...",
        ".XxxRR..",
        "XxxRRRr.",
        "rrrrRxxR",
    ], [
        ".XxR..",
        "XxxRr.",
        "rrrxxR",
    ], [
        ".rRr..",
        "RkkkR.",
        "xRRRxR",
    ]],
};
/** Upright, on its side and from below. In the last one there is still something. */
const BOOTS = [[
    [
        ".kKj...",
        ".kKj...",
        ".kKjK..",
        ".kKKKjK",
        "kkkkkkk",
    ], [
        "......k",
        ".kKKKKk",
        "kKjjjKk",
        "kkkkkk.",
    ], [
        ".kk..",
        "kKKk.",
        "kjKkk",
        ".kkk.",
    ],
], [
    [
        ".EfE...",
        ".eEf...",
        ".eEfE..",
        ".eEEEfE",
        "kkkkkkk",
    ], [
        "......k",
        ".eEEEEk",
        "eEfffEk",
        "kkkkkk.",
    ], [
        ".kk..",
        "eEEk.",
        "kfEkk",
        ".kkk.",
    ],
], [
    [
        ".xWx...",
        ".RxR...",
        ".kKj...",
        ".kKjK..",
        ".kKKKjK",
        "kkkkkkk",
    ], [
        ".......k",
        "xxkKKKKk",
        "WRKjjjKk",
        "Rkkkkkk.",
    ], [
        ".xRx.",
        "RxWxR",
        "kRxKk",
        "kjKkk",
        ".kkk.",
    ],
]];
/** Torn off, with a bit of bone. Each from three sides, in the order of `Limb`. */
const ARM = [[
    "xR.........",
    "WXR1.......",
    "xR23321....",
    "r.1234432..",
    "....12343v.",
    "......12vVV",
    ".........vS",
], [
    "xR11......",
    "WX2343321vV",
    "XR1233321vV",
    "r..111...S.",
], [
    ".xRr..",
    "xWX32.",
    "RR3431",
    ".r12vV",
    "....vS",
]];
const LEG = [[
    "xR..........",
    "WXRTu.......",
    "xRTuUuT.....",
    "rRTuUUuT....",
    "...tTuUuT...",
    ".....TuUukK.",
    "......TuTkKk",
    ".......TkKjK",
    "........kkkk",
], [
    "xR.Tt.....kk.",
    "WXTuUUuuTkKjK",
    "XRTuUuuuTkKjK",
    "xRtTuTTTtkKKk",
    "r.........kk.",
], [
    ".xRr...",
    "xWXRu..",
    "RXRuUT.",
    "rTTuuKk",
    "..tTKjK",
    "....kkk",
]];
const HEAD = [[
    "..9008..",
    ".900998.",
    "09998877",
    "88776677",
    ".vVVVvS.",
    ".VsVsVS.",
    ".vVVVv..",
    "..SvS...",
    "..xRxR..",
    "..R.r...",
], [
    "...990....",
    "..v99900..",
    "R.VV89900.",
    "xRvsV89909",
    "RxVVV88998",
    "xRvsS87887",
    "..SV.677..",
    "......6...",
], [
    "..990..",
    ".99900.",
    "8999988",
    "7889877",
    ".67766.",
    "..xRR..",
]];
const TORSO = [[
    "....xWR.....",
    "...3xRx32...",
    ".x23444432xR",
    "xR344w4433Wx",
    "R.344w4432Rx",
    "..24444432.R",
    "...344443...",
    "...234432...",
    "...kkKkkk...",
    "...xRxWxR...",
    "..R.xRx.x...",
    ".....R..R...",
], [
    ".........xR..",
    ".R..122332R..",
    "xRkK3444433x.",
    "RWxk344ww43RW",
    "xRkK34444432x",
    ".xRk2333322..",
    "R....1112xR..",
    "..........R..",
], [
    ".xRxWxRx..",
    "x23444321R",
    "R12333221x",
    ".xRRxrRx..",
]];
const LIMB_PICTURES = [HEAD, ARM, ARM, LEG, LEG, TORSO];
export const LIMB_VIEWS = 3;
/**
 * Somebody who does not get out any more: he comes up, falls over the rim and hangs there. Once out of a hatch, once out of a door.
 * The numbers are the rows in which the pictures begin.
 */
const HANGING: readonly (readonly (readonly [number, readonly string[]])[])[] = [[
    [0, [
        "....0998......",
        "...099988.....",
        "...998877.....",
        "...6vVv7......",
        "....VSv.......",
        "..12344321....",
        "kk234444432...",
        "kKv34444.2S...",
        "kKTv3443tv....",
        "kkTTtTtkkk....",
        ".kkkkkkk......",
    ]], [3, [
        "......0998....",
        ".....099988...",
        "k....998877...",
        "kk.23446vVv...",
        "kKt34444VS....",
        "kKTT344443....",
        "kkTTt3443.2...",
        ".kkkkkk3..3...",
        "......2...S...",
        "......S.......",
    ]], [6, [
        "kkkkk.........",
        "kKtTu3........",
        "kkT234432.....",
        "k.1234444.....",
        "...12344443...",
        "....12344443..",
        ".....12344443.",
        "......1234432.",
        ".....21.0998.2",
        ".....2.099988.3",
        ".....S.998877.2",
        ".....v.8776vV.S",
        ".....V..vVkV..v",
        ".........VSv..V",
        ".........xR....",
        "..........R....",
        ".........r.....",
    ]],
], [
    [6, [
        "kKKk.0998......",
        "kK..099988.....",
        "kK..998877.....",
        "kKT36vVv3......",
        "kKTT3444432....",
        "kkTu23444.2S...",
        ".kTT.Tuuu......",
        ".kT..Tu.uT.....",
    ]], [6, [
        "kKKk...........",
        "kK.k..0998.....",
        "kK123099988....",
        "kKT23998877....",
        "kKTT3446vVv....",
        "kkTuT34444S....",
        ".kTTu.3443.....",
        ".kT....2..3....",
        ".......S..S....",
    ]], [6, [
        "kKKk...........",
        "kK.k...........",
        "kK1233.........",
        "kKT234433......",
        "kKTT1234443....",
        "kkTuT12344432..",
        ".kTT..1234444..",
        ".kT....12.0998.",
        ".......2.099988",
        ".......2.998877",
        ".......S..8vVkV",
        ".......v...vVv.",
        ".......V....xR.",
        "............R..",
        ".............r.",
    ]],
]];
export const CLIMB_STEPS = 3;
/** Seen from above: it flew to the right. A thick beginning, then single drops with tails that get fewer and smaller. */
function drawSplash(canvas: IndexedCanvas, random: VfxRandom): void {
    const { width, height } = canvas;
    const middle = height / 2;
    const noise = createNoise(random);
    const wide = random.range(0.5, 0.95);
    const spots = Array.from({ length: random.int(17, 26) }, (_, i) => {
        const isRoot = i < 5;
        const far = isRoot ? random.range(0.03, 0.26) : 0.2 + Math.pow(random.next(), 1.2) * 0.72;
        const angle = random.spread(wide) * (isRoot ? 1 : 0.85);
        const thick = isRoot ? random.range(1.8, 3.7) : random.range(1, 2.9) * (1.1 - far * 0.5);
        return {
            x: 6 + Math.cos(angle) * far * (width - 8), y: middle + Math.sin(angle) * far * (width - 8) * 0.8,
            cos: Math.cos(angle), sin: Math.sin(angle), across: thick, along: thick * random.range(1.1, isRoot ? 1.5 : 2.3),
        };
    });
    canvas.map((x, y) => {
        let depth = 0;
        for (const { x: sx, y: sy, cos, sin, across, along } of spots) {
            const dx = x + 0.5 - sx;
            const dy = y + 0.5 - sy;
            const front = cos * dx + sin * dy;
            depth = Math.max(depth, 1 - (front / (front < 0 ? along * 1.4 : along)) ** 2 - ((cos * dy - sin * dx) / across) ** 2);
        }
        return depth <= 0 ? 0 : depth < 0.28 ? 3 : depth + noise(x * 0.4, y * 0.4) * 0.4 < 1.02 ? 5 : 6;
    });
}
export const SMEAR_STEPS = 4;
/** Blood on metal or on a wall. It runs down from frame to frame. */
function drawSmear(canvas: IndexedCanvas, step: number, random: VfxRandom): void {
    const { width, height } = canvas;
    const drops = Array.from({ length: 7 }, () => ({
        x: width * (0.5 + random.spread(0.4)), y: random.range(1, height * 0.38), size: random.range(0.6, 1.9),
        run: random.chance(0.6) ? random.range(0.25, 1) * height * 0.7 : 0,
    }));
    for (const { x, y, size } of drops) {
        canvas.ellipse(x, y, size, size * 0.8, 3);
    }
    for (const { x, y, size, run } of drops) {
        canvas.ellipse(x, y, size * 0.6, size * 0.5, 5);
        const length = (run * (step + 1)) / SMEAR_STEPS;
        for (let down = 0; down < length; down++) {
            canvas.set(x, y + down, down > length - 2 ? 6 : 4);
        }
    }
}
/** A torn piece of clothes that flutters. */
function drawRag(canvas: IndexedCanvas, frame: number, variant: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const wide = random.range(3, 4.4);
    const high = random.range(1.8, 2.8) * [1, 0.72, 0.4, 0.72][frame];
    const tones = variant & 1 ? team : [ink[1], ink[2], ink[3], ink[4], steel[0]];
    canvas.map((x, y) => {
        const dx = (x + 0.5 - canvas.width / 2) / wide;
        const dy = (y + 0.5 - canvas.height / 2 - Math.sin(x * 0.9 + frame * 1.6) * 0.8) / high;
        const edge = Math.max(Math.abs(dx), Math.abs(dy)) + (noise(x * 0.8, y * 0.8 + frame) - 0.5) * 0.7;
        if (edge > 1) {
            return 0;
        }
        return edge > 0.8 ? ink[0] : edge > 0.68 && random.chance(0.5) ? red[2] : tones[2 + Math.round(Math.sin(x * 1.3 + frame) * 0.9 - dy * 0.5)] ?? tones[2];
    });
}
export interface CrewSprites {
    /** One variant per `Suit`. */
    hat: SpriteRef;
    /** Per `Suit` one variant for each `Limb`. */
    limb: SpriteRef;
    boot: SpriteRef;
    /** Odd variants are in the colour of the player. */
    rag: SpriteRef;
    /** Two per `Suit`: out of a hatch and out of a door. */
    hanging: SpriteRef;
    splash: SpriteRef;
    smear: SpriteRef;
}
export function defineCrewSprites(bank: SpriteBank): CrewSprites {
    const suits = Object.keys(CLOTHES).length;
    return {
        hat: bank.define("crew-hat", { width: 11, height: 8, frames: 3, variants: suits }, (canvas, frame, suit) => {
            drawPicture(canvas, HATS[suit as Suit][frame]);
            dress(canvas, suit);
        }),
        limb: bank.define("crew-limb", { width: 14, height: 14, frames: LIMB_VIEWS, variants: suits * LIMB_PICTURES.length }, (canvas, view, variant) => {
            drawPicture(canvas, LIMB_PICTURES[variant % LIMB_PICTURES.length][view]);
            dress(canvas, Math.floor(variant / LIMB_PICTURES.length));
        }),
        boot: bank.define("crew-boot", { width: 9, height: 7, frames: 3, variants: BOOTS.length },
            (canvas, frame, variant) => drawPicture(canvas, BOOTS[variant][frame])),
        rag: bank.define("crew-rag", { width: 12, height: 9, frames: 4, variants: 6 },
            (canvas, frame, variant, random) => drawRag(canvas, frame, variant, random)),
        hanging: bank.define("crew-hanging", { width: 18, height: 24, frames: CLIMB_STEPS, variants: suits * HANGING.length, lift: 3 }, (canvas, frame, variant) => {
            const [top, rows] = HANGING[variant % HANGING.length][frame];
            drawPicture(canvas, rows, top);
            dress(canvas, Math.floor(variant / HANGING.length));
        }),
        splash: bank.define("crew-splash", { width: 56, height: 40, variants: 8 }, (canvas, _frame, _variant, random) => drawSplash(canvas, random)),
        smear: bank.define("crew-smear", { width: 11, height: 15, frames: SMEAR_STEPS, variants: 6 },
            (canvas, frame, _variant, random) => drawSmear(canvas, frame, random)),
    };
}
export const LIMBS_EACH = LIMB_PICTURES.length;
export const POSES = HANGING.length;
/** Colours of charred pieces. The torn end still glows a little. */
export function addCharredColors(palette: VfxPalette): number {
    const master = palette.row("master");
    const coal = [ink[0], ink[1], smoke[0], smoke[1], smoke[2], smoke[3]];
    return palette.addGamePalette("crew-charred", (index) => {
        const color = palette.getColor(master, index);
        const light = (((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11) / 256;
        return red.includes(index) ? color : palette.getColor(master, coal[Math.floor(Math.min(0.99, light) * coal.length)]);
    }) ?? palette.row("oil");
}
