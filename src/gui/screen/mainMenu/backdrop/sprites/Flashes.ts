import { Bitmap } from "../Bitmap";
import { FIRE } from "../Palette";
const KEY = { W: FIRE + 6, Y: FIRE + 5, O: FIRE + 4, R: FIRE + 3, D: FIRE + 2 };
const art = (rows: readonly string[]): Bitmap => Bitmap.fromArt(rows, KEY);
/** Muzzle flashes pointing right, three steps each. The first column touches the muzzle. */
export const CANNON_FLASH: readonly Bitmap[] = [
    art([
        "....O.........",
        "..O.Y...O.....",
        "..YO.Y.YO.....",
        ".YYWWYYY......",
        "YWWWWWWWYYO...",
        "WWWWWWWWWWYYO.",
        "YWWWWWWWYYO...",
        ".YYWWYYY......",
        "..YO.Y.YO.....",
        "..O.Y...O.....",
        "....O.........",
    ]),
    art([
        ".....R..........",
        "...R.O....R.....",
        "..O.OYO..OO.....",
        ".OYYYYYOOY.O....",
        "OYYWWWYYYYOO.R..",
        "YYWWWWWWYYYYOOR.",
        "OYYWWWYYYYOO.R..",
        ".OYYYYYOOY.O....",
        "..O.OYO..OO.....",
        "...R.O....R.....",
        ".....R..........",
    ]),
    art([
        "................",
        "......D...R.....",
        "...D.RR..R......",
        "..R.ROOR...R.D..",
        ".ROOY.YOOR......",
        ".OYY...YOOR.R.D.",
        ".ROOY.YOOR......",
        "..R.ROOR...R.D..",
        "...D.RR..R......",
        "......D...R.....",
        "................",
    ]),
];
export const RIFLE_FLASH: readonly Bitmap[] = [
    art(["..Y...", "WWWWYO", "..Y..."]),
    art(["......", "YYO.R.", "......"]),
];
export const SMALL_FLASH: readonly Bitmap[] = [
    art([".O..", "WWYO", ".O.."]),
    art(["....", "YO..", "...."]),
];
/** Machine gun seen from close by. */
export const HEAVY_FLASH: readonly Bitmap[] = [
    art([
        "...O......",
        "..YY..O...",
        "YWWWYYO...",
        "WWWWWWWYYO",
        "YWWWYYO...",
        "..YY..O...",
        "...O......",
    ]),
    art([
        "..........",
        "...O......",
        "YYYO.R....",
        "YYYYOO.R..",
        "YYYO.R....",
        "...O......",
        "..........",
    ]),
];
