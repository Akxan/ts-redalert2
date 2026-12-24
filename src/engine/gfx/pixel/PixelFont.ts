export type PixelFontName = "small" | "regular" | "counter";
/** One horizontal run of lit pixels inside a glyph. */
export interface GlyphRun {
    readonly x: number;
    readonly y: number;
    readonly length: number;
}
export interface Glyph {
    readonly width: number;
    readonly runs: readonly GlyphRun[];
}
interface PixelFont {
    readonly height: number;
    readonly spaceWidth: number;
    readonly glyphs: Map<string, Glyph>;
}
const SMALL = `
0 ### #.# #.# #.# ###
1 .#. ##. .#. .#. ###
2 ### ..# ### #.. ###
3 ### ..# .## ..# ###
4 #.# #.# ### ..# ..#
5 ### #.. ### ..# ###
6 ### #.. ### #.# ###
7 ### ..# ..# .#. .#.
8 ### #.# ### #.# ###
9 ### #.# ### ..# ###
A .#. #.# ### #.# #.#
B ##. #.# ##. #.# ##.
C .## #.. #.. #.. .##
D ##. #.# #.# #.# ##.
E ### #.. ##. #.. ###
F ### #.. ##. #.. #..
G .## #.. #.# #.# .##
H #.# #.# ### #.# #.#
I ### .#. .#. .#. ###
J ..# ..# ..# #.# .#.
K #.# #.# ##. #.# #.#
L #.. #.. #.. #.. ###
M #...# ##.## #.#.# #...# #...#
N #..# ##.# #.## #..# #..#
O .#. #.# #.# #.# .#.
P ##. #.# ##. #.. #..
Q .#. #.# #.# ##. .##
R ##. #.# ##. #.# #.#
S .## #.. .#. ..# ##.
T ### .#. .#. .#. .#.
U #.# #.# #.# #.# ###
V #.# #.# #.# #.# .#.
W #...# #...# #.#.# ##.## #...#
X #.# #.# .#. #.# #.#
Y #.# #.# .#. .#. .#.
Z ### ..# .#. #.. ###
: . # . # .
. . . . . #
, .. .. .. .# #.
! # # # . #
? ##. ..# .#. ... .#.
% ##..# ##.#. ..#.. .#.## #..##
/ ..# ..# .#. #.. #..
+ ... .#. ### .#. ...
- ... ... ### ... ...
= ... ### ... ### ...
( .# #. #. #. .#
) #. .# .# .# #.
* ... #.# .#. #.# ...
× ... #.# .#. #.# ...
$ .## ##. ### .## ##.
∞ ....... .##.##. #..#..# .##.##. .......
`;
const REGULAR = `
0 .###. #...# #..## #.#.# ##..# #...# .###.
1 .#. ##. .#. .#. .#. .#. ###
2 .###. #...# ....# ..##. .#... #.... #####
3 .###. #...# ....# ..##. ....# #...# .###.
4 ...#. ..##. .#.#. #..#. ##### ...#. ...#.
5 ##### #.... ####. ....# ....# #...# .###.
6 .###. #.... #.... ####. #...# #...# .###.
7 ##### ....# ...#. ..#.. ..#.. .#... .#...
8 .###. #...# #...# .###. #...# #...# .###.
9 .###. #...# #...# .#### ....# ....# .###.
A .###. #...# #...# ##### #...# #...# #...#
B ####. #...# #...# ####. #...# #...# ####.
C .###. #...# #.... #.... #.... #...# .###.
D ####. #...# #...# #...# #...# #...# ####.
E ##### #.... #.... ####. #.... #.... #####
F ##### #.... #.... ####. #.... #.... #....
G .###. #...# #.... #.### #...# #...# .###.
H #...# #...# #...# ##### #...# #...# #...#
I ### .#. .#. .#. .#. .#. ###
J ..### ...#. ...#. ...#. ...#. #..#. .##..
K #...# #..#. #.#.. ##... #.#.. #..#. #...#
L #.... #.... #.... #.... #.... #.... #####
M #...# ##.## #.#.# #.#.# #...# #...# #...#
N #...# ##..# #.#.# #.#.# #..## #...# #...#
O .###. #...# #...# #...# #...# #...# .###.
P ####. #...# #...# ####. #.... #.... #....
Q .###. #...# #...# #...# #.#.# #..#. .##.#
R ####. #...# #...# ####. #.#.. #..#. #...#
S .#### #.... #.... .###. ....# ....# ####.
T ##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..
U #...# #...# #...# #...# #...# #...# .###.
V #...# #...# #...# #...# .#.#. .#.#. ..#..
W #...# #...# #...# #.#.# #.#.# ##.## #...#
X #...# #...# .#.#. ..#.. .#.#. #...# #...#
Y #...# #...# .#.#. ..#.. ..#.. ..#.. ..#..
Z ##### ....# ...#. ..#.. .#... #.... #####
: . # . . . # .
. . . . . . . #
, .. .. .. .. .. .# #.
! # # # # # . #
? .###. #...# ....# ..##. ..#.. ..... ..#..
% ##..# ##..# ...#. ..#.. .#... #..## #..##
/ ....# ....# ...#. ..#.. .#... #.... #....
+ ..... ..#.. ..#.. ##### ..#.. ..#.. .....
- .... .... .... #### .... .... ....
= .... .... #### .... #### .... ....
( .# #. #. #. #. #. .#
) #. .# .# .# .# .# #.
* ..... #.#.# .###. ##### .###. #.#.# .....
× ..... #...# .#.#. ..#.. .#.#. #...# .....
$ ..#.. .#### #.#.. .###. ..#.# ####. ..#..
∞ ......... .##...##. #..#.#..# #...#...# #..#.#..# .##...##. .........
`;
const COUNTER = `
0 .#####. ##...## ##...## ##...## ##...## ##...## ##...## ##...## ##...## .#####.
1 ..##.. .###.. ####.. ..##.. ..##.. ..##.. ..##.. ..##.. ..##.. ######
2 .#####. ##...## .....## .....## ....##. ...##.. ..##... .##.... ##..... #######
3 .#####. ##...## .....## .....## ..####. .....## .....## .....## ##...## .#####.
4 ....##. ...###. ..####. .##.##. ##..##. ##..##. ####### ....##. ....##. ....##.
5 ####### ##..... ##..... ######. .....## .....## .....## .....## ##...## .#####.
6 .#####. ##...## ##..... ##..... ######. ##...## ##...## ##...## ##...## .#####.
7 ####### .....## .....## ....##. ....##. ...##.. ...##.. ..##... ..##... ..##...
8 .#####. ##...## ##...## ##...## .#####. ##...## ##...## ##...## ##...## .#####.
9 .#####. ##...## ##...## ##...## ##...## .###### .....## .....## ##...## .#####.
: .. .. ## ## .. .. .. ## ## ..
- ..... ..... ..... ..... ##### ##### ..... ..... ..... .....
/ ....## ....## ...##. ...##. ..##.. ..##.. .##... .##... ##.... ##....
`;
function parseFont(source: string, height: number, spaceWidth: number): PixelFont {
    const glyphs = new Map<string, Glyph>();
    for (const line of source.trim().split("\n")) {
        const [char, ...rows] = line.split(" ");
        glyphs.set(char, { width: rows[0].length, runs: toRuns(rows) });
    }
    return { height, spaceWidth, glyphs };
}
/** Turns rows of '#' and '.' into horizontal runs, so a glyph costs few fillRect calls. */
export function toRuns(rows: readonly string[]): GlyphRun[] {
    const runs: GlyphRun[] = [];
    rows.forEach((row, y) => {
        let start = -1;
        for (let x = 0; x <= row.length; x++) {
            const lit = row[x] === "#";
            if (lit && start < 0) {
                start = x;
            }
            else if (!lit && start >= 0) {
                runs.push({ x: start, y, length: x - start });
                start = -1;
            }
        }
    });
    return runs;
}
const fonts: Record<PixelFontName, PixelFont> = {
    small: parseFont(SMALL, 5, 2),
    regular: parseFont(REGULAR, 7, 3),
    counter: parseFont(COUNTER, 10, 4),
};
const LETTER_SPACING: Record<PixelFontName, number> = { small: 1, regular: 1, counter: 2 };
function findGlyph(font: PixelFont, char: string): Glyph | undefined {
    return font.glyphs.get(char) ?? font.glyphs.get(char.toUpperCase());
}
export function getPixelFontHeight(name: PixelFontName): number {
    return fonts[name].height;
}
export function getGlyph(name: PixelFontName, char: string): Glyph | undefined {
    return findGlyph(fonts[name], char);
}
/** True when every character has a glyph. Anything else has to go through a normal font. */
export function hasPixelGlyphs(name: PixelFontName, text: string): boolean {
    for (const char of text) {
        if (char !== " " && !findGlyph(fonts[name], char)) {
            return false;
        }
    }
    return true;
}
/** Advance of one character in font pixels, letter spacing included. */
export function getGlyphAdvance(name: PixelFontName, char: string): number {
    const font = fonts[name];
    const width = char === " " ? font.spaceWidth : findGlyph(font, char)?.width ?? font.spaceWidth;
    return width + LETTER_SPACING[name];
}
/** Width in font pixels, without the spacing after the last character. */
export function measurePixelText(name: PixelFontName, text: string): number {
    let width = 0;
    for (const char of text) {
        width += getGlyphAdvance(name, char);
    }
    return width ? width - LETTER_SPACING[name] : 0;
}
