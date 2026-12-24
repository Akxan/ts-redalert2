import { Bitmap } from "../Bitmap";
import { BLUE, EARTH, INK, OLIVE, RED, SMOKE, STEEL } from "../Palette";
import type { Side } from "./Vehicles";
export interface SoldierArt {
    readonly run: readonly Bitmap[];
    readonly stand: Bitmap;
    readonly kneel: Bitmap;
    readonly prone: Bitmap;
    readonly throwing: readonly Bitmap[];
    /** Hit by a bullet, step by step until the body lies still. */
    readonly fall: readonly Bitmap[];
    readonly corpses: readonly Bitmap[];
    /** Limp body that an explosion can spin through the air. */
    readonly limp: Bitmap;
    /** Gun height above the ground: standing, kneeling, prone. */
    readonly gunHeight: readonly [number, number, number];
    readonly reach: number;
    readonly height: number;
}
const KEYS: readonly Readonly<Record<string, number>>[] = [
    {
        H: STEEL, h: STEEL + 2, F: EARTH + 5, f: EARTH + 4, B: BLUE + 2, b: BLUE + 3, D: BLUE + 1, P: EARTH + 2,
        G: INK + 2, g: STEEL + 2, L: STEEL, l: INK + 4, K: INK + 1, S: RED + 2,
    },
    {
        H: OLIVE + 2, h: RED + 4, F: EARTH + 5, f: EARTH + 4, B: EARTH + 2, b: EARTH + 3, D: EARTH + 1, P: SMOKE + 2,
        G: INK + 2, g: STEEL + 2, L: OLIVE + 2, l: OLIVE + 1, K: INK + 1, S: RED + 2,
    },
];
const RUN_TOP = [
    "...hHH.....",
    "...HHHH....",
    "...HFFF....",
    "....FF.....",
    "..PBBBb....",
    "..PBBBBgGG.",
    "..PBFFGGG..",
    "...BGGF....",
    "...BBB.....",
];
const RUN_LEGS = [
    [
        "...LLLL....",
        "..llLLLL...",
        ".lll..LLL..",
        ".ll.....LL.",
        "KK......KK.",
        "K.......K..",
    ],
    [
        "...LLL.....",
        "...lLLL....",
        "..ll.LLL...",
        ".Kl...LL...",
        ".K....LL...",
        "......KKK..",
    ],
    [
        "...LLL.....",
        "...LLLL....",
        "...lLLL....",
        "..KlLL.....",
        "..K.LL.....",
        "....KKK....",
    ],
    [
        "...LLLL....",
        "...LLlll...",
        "..LL..ll...",
        "..LL..lK...",
        ".LL....K...",
        ".KK........",
    ],
];
const STAND = [
    "...hHH........",
    "...HHHH.......",
    "...HFFF.......",
    "....FFG.......",
    "..PBBBGGGGGgg.",
    "..PBBFFfG.....",
    "..PBBB.G......",
    "...BBB........",
    "...BBB........",
    "...LLL........",
    "...LLLL.......",
    "..ll..LL......",
    "..ll..LL......",
    ".ll....LL.....",
    ".KK....KKK....",
];
const KNEEL = [
    "...hHH........",
    "...HHHH.......",
    "...HFFF.......",
    "..PBBBGGGGGgg.",
    "..PBBFFfG.....",
    "..PBBB........",
    "...BBBLL......",
    "...lLLLLL.....",
    "..lll..LL.....",
    ".KKl...LL.....",
    ".......KKK....",
];
const PRONE = [
    "...........hHH.......",
    "...........HHHH......",
    ".......BBBBFFGGGGGgg.",
    "KlLLLLBBBBBFfG.......",
    "KLLLLLLBBB...........",
];
const THROW = [
    [
        ".f.hHH.....",
        ".b.HHHH....",
        ".bbHFFF....",
        "..bbFF.....",
        "..PBBBB....",
        "..PBBBBB...",
        "..PBBB.F...",
        "...BBB.....",
        "...LLL.....",
        "...LLLL....",
        "..ll..LL...",
        "..ll..LL...",
        ".ll....LL..",
        ".KK....KKK.",
    ],
    [
        "....hHH....",
        "....HHHH...",
        "....HFFF.f.",
        ".....FFbbb.",
        "...PBBBb...",
        "...PBBB....",
        "...PBBB....",
        "...BBB.....",
        "...LLLL....",
        "...LLLLL...",
        "..ll...LL..",
        ".ll....LL..",
        "Kll....LL..",
        "K......KKK.",
    ],
];
const FALL = [
    [
        "..hHH..f...",
        "..HHHH.b...",
        "..HFFFbb...",
        "f..FFBb....",
        "bbPBBB.....",
        ".bPBBB.....",
        "..PBBSS....",
        "...BBB..G..",
        "...LLL.GG..",
        "...LLLGG...",
        "..ll.LL....",
        "..ll.LL....",
        ".ll...LL...",
        ".KK...KK...",
    ],
    [
        "...............",
        "...............",
        "...............",
        ".hHH...........",
        "HHHFf..........",
        ".HFFBB.........",
        "..fBBBS........",
        ".b.PBBBS.......",
        "f...PBBL.......",
        ".....BLLLL.....",
        "......LL.LL....",
        ".....ll...LL...",
        "....ll.....KK..",
        "....KK.........",
    ],
];
const CORPSES = [
    [
        ".hH...b...........",
        "HHHFBBBBBSLLLLL.K.",
        "HHFFPBBBBBLLLLLKK.",
    ],
    [
        "............b.....",
        ".K.LLLL.BBBBBFFHh.",
        "KKLLLLLLSBBPBFFHHH",
        ".....LL.....f..HH.",
    ],
];
const LIMP = [
    "....hHH...",
    "....HHHF..",
    ".f..FFF...",
    ".bbBBBbb..",
    "...BBB..f.",
    "..PBBS....",
    "..PBBB....",
    "...LLL....",
    "..LL.LL...",
    ".LL...L...",
    ".K....LK..",
];
const SMALL_KEYS: readonly Readonly<Record<string, number>>[] = [
    { H: STEEL + 1, F: EARTH + 5, B: BLUE + 3, b: BLUE + 2, G: INK + 2, L: INK + 4, S: RED + 2 },
    { H: RED + 3, F: EARTH + 5, B: EARTH + 3, b: EARTH + 2, G: INK + 2, L: OLIVE + 1, S: RED + 2 },
];
const SMALL_RUN = [
    [".HH..", ".FF..", "BBBG.", ".BGG.", ".LLL.", "L...L"],
    [".HH..", ".FF..", "BBBG.", ".BGG.", ".LL..", ".L.L."],
    [".HH..", ".FF..", "BBBG.", ".BGG.", ".LL..", "..L.."],
    [".HH..", ".FF..", "BBBG.", ".BGG.", "..LL.", ".L..L"],
];
const SMALL_STAND = [".HH...", ".FF...", "BBBGGG", ".Bb...", ".LL...", ".L.L.."];
const SMALL_KNEEL = [".HH...", ".FFGGG", "BBb...", "LLLL.."];
const SMALL_PRONE = ["....H...", "LLBBFGGG"];
const SMALL_FALL = [["H..b.", ".FBb.", ".BBS.", ".LL..", "L.L.."], [".....", "HF...", ".BBS.", "...LL", "...L."]];
const SMALL_CORPSES = [["HFBBSLL."], [".LLBBSFH"]];
const SMALL_LIMP = [".HF.", "bBBb", ".BB.", ".LL.", "L..L"];
export function paintSoldiers(side: Side): SoldierArt {
    const key = KEYS[side];
    const art = (rows: readonly string[]): Bitmap => Bitmap.fromArt(rows, key);
    return {
        run: RUN_LEGS.map((legs, i) => art([...(i % 2 ? RUN_TOP : [...RUN_TOP]), ...legs])),
        stand: art(STAND),
        kneel: art(KNEEL),
        prone: art(PRONE),
        throwing: THROW.map(art),
        fall: FALL.map(art),
        corpses: CORPSES.map(art),
        limp: art(LIMP),
        gunHeight: [11, 8, 3],
        reach: 8,
        height: 15,
    };
}
export function paintSmallSoldiers(side: Side): SoldierArt {
    const key = SMALL_KEYS[side];
    const art = (rows: readonly string[]): Bitmap => Bitmap.fromArt(rows, key);
    const stand = art(SMALL_STAND);
    return {
        run: SMALL_RUN.map(art),
        stand,
        kneel: art(SMALL_KNEEL),
        prone: art(SMALL_PRONE),
        throwing: [stand, stand],
        fall: SMALL_FALL.map(art),
        corpses: SMALL_CORPSES.map(art),
        limp: art(SMALL_LIMP),
        gunHeight: [4, 3, 1],
        reach: 4,
        height: 6,
    };
}
/** Severed limbs, a helmet and a rifle for the front lane. */
export function paintGibs(side: Side): Bitmap[] {
    const key = KEYS[side];
    return [
        ["SbBF", ".bFf"],
        ["SLLK", ".LLK"],
        [".hHH.", "HHHHH"],
        ["GGGGGgg", ".G.G..."],
        ["bBSS", "BBBS", ".BB."],
    ].map((rows) => Bitmap.fromArt(rows, key));
}
