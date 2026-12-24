import { Landing } from "./TileMap";
export const SPLASH_WIDTH = 13;
export const SPLASH_HEIGHT = 7;
export const SPLASH_FRAMES = 5;
/** Row of the picture in which the drop hits. */
export const SPLASH_CENTER = 4;
type Ground = Exclude<Landing, Landing.Nothing>;
/** What a drop does where it lands, five frames side by side. a = faint, b, c = bright. */
const SPLASHES: Record<Ground, readonly string[]> = {
    [Landing.Soft]: [
        "............. ............. ............. ............. .............",
        "............. ............. ............. ............. .............",
        "............. .....b.b..... ............. ............. .............",
        "............. ............. ....a...a.... ............. .............",
        "......c...... ......a...... ............. ...a.....a... .............",
        "............. ............. ............. ............. .............",
        "............. ............. ............. ............. .............",
    ],
    [Landing.Hard]: [
        "............. ............. ....c...c.... ...b.....b... .............",
        "............. .....c.c..... ............. ............. ...a.....a...",
        "............. ............. ....b...b.... ..b.......b.. .............",
        "......c...... .....b.b..... ............. ............. .............",
        ".....bab..... ....b.c.b.... ...b.....b... ..a.......a.. ..a.......a..",
        "............. .....bbb..... ....bb.bb.... ...aa...aa... ....a...a....",
        "............. ............. ............. ............. .............",
    ],
    [Landing.Water]: [
        "............. ............. ............. ....aabaa.... ....a....a...",
        "............. ......c...... ....bbbbb.... ..a.......a.. .............",
        "............. ......b...... ...b.....b... .a.........a. a...........a",
        "......c...... .....bcb..... ..b...c...b.. a...........a .............",
        ".....bcb..... ....b...b.... ...b.....b... .a.........a. a...........a",
        "............. .....bbb..... ....bbbbb.... ..a.......a.. .............",
        "............. ............. ............. ....aab.aa... ....a...a....",
    ],
};
/** Calls `paint` for every pixel of a picture, `light` runs from 1 to 3. */
export function forSplashPixels(ground: Ground, paint: (frame: number, x: number, y: number, light: number) => void): void {
    SPLASHES[ground].forEach((row, y) => row.split(" ").forEach((cells, frame) => {
        for (let x = 0; x < SPLASH_WIDTH; x++) {
            const light = ".abc".indexOf(cells[x]);
            if (light > 0) {
                paint(frame, x, y, light);
            }
        }
    }));
}
