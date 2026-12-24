import { createNoise, ditherTone, type IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import { INK, TONES } from "../core/VfxPalette";
import type { VfxRandom } from "../core/VfxRandom";
type Colors = Record<string, number>;
/** Draws a picture made of letters, everything that is not a key of `colors` stays empty. */
function stamp(canvas: IndexedCanvas, rows: readonly string[], colors: Colors, x: number = 0, y: number = 0): void {
    rows.forEach((row, line) => {
        for (let i = 0; i < row.length; i++) {
            if (colors[row[i]]) {
                canvas.set(x + i, y + line, colors[row[i]]);
            }
        }
    });
}
/** The colours of lamps, in the order of the variants of the lamp sprite. */
export enum LampColor {
    Red = 0,
    Amber = 1,
    Blue = 2,
    Green = 3
}
const LAMPS: readonly (readonly [number, number, number])[] = [
    [INK.red[2], INK.red[4], INK.amber[5]],
    [INK.amber[0], INK.amber[3], INK.amber[5]],
    [INK.blue[1], INK.blue[4], INK.snow[4]],
    [INK.green[1], INK.green[3], INK.green[5]],
];
function drawLamp(canvas: IndexedCanvas, frame: number, variant: number): void {
    const [dark, bright, core] = LAMPS[variant];
    canvas.rect(1, 0, 3, 5, INK.ink[1]);
    canvas.rect(0, 1, 5, 3, INK.ink[1]);
    canvas.rect(1, 1, 3, 3, frame ? bright : dark);
    canvas.set(2, 2, frame ? core : dark);
    canvas.set(1, 1, frame ? core : bright);
}
function drawWeld(canvas: IndexedCanvas, frame: number): void {
    const center = Math.floor(canvas.width / 2);
    const long = [6, 4, 7, 2][frame];
    const short = [3, 4, 1, 1][frame];
    for (let step = long; step > 0; step--) {
        const tone = step > long - 2 ? 4 : step > long / 2 ? 6 : 8;
        canvas.set(center + step, center, tone);
        canvas.set(center - step, center, tone);
        canvas.set(center, center + step, tone);
        canvas.set(center, center - step, tone);
    }
    for (let step = short; step > 0; step--) {
        const tone = step === short ? 4 : 6;
        canvas.set(center + step, center + step, tone);
        canvas.set(center - step, center + step, tone);
        canvas.set(center + step, center - step, tone);
        canvas.set(center - step, center - step, tone);
    }
    const core = frame === 3 ? 0 : 1;
    canvas.rect(center - core, center - core, core * 2 + 1, core * 2 + 1, 8);
}
function drawArc(canvas: IndexedCanvas, random: VfxRandom): void {
    const { width, height } = canvas;
    const middle = height / 2;
    let x = 1;
    let y = middle;
    while (x < width - 2) {
        const nextX = Math.min(width - 2, x + random.range(2, 5));
        const nextY = nextX >= width - 2 ? middle : middle + random.spread(middle - 1.5);
        canvas.line(x, y, nextX, nextY, 8);
        x = nextX;
        y = nextY;
    }
    const isCore = (px: number, py: number) => canvas.get(px, py) === 8;
    canvas.paint((px, py, current) => !current && (isCore(px, py - 1) || isCore(px, py + 1) || isCore(px - 1, py) || isCore(px + 1, py)) ? 4 : 0);
}
const CRATE: Colors = { o: INK.earth[0], d: INK.earth[1], m: INK.earth[2], b: INK.earth[3], l: INK.earth[4], h: INK.earth[5] };
/** Seen from the side only: the pieces turn while they fly, and a turned square still is a box. */
const CRATE_VIEWS = [
    [
        "ooooooooooo",
        "ohhhhhhhhbo",
        "ohboooooomo",
        "ohobmmmlomo",
        "ohombmlbomo",
        "ohommlbmomo",
        "ohomlbbmomo",
        "oholbmmbomo",
        "ohooooooomo",
        "obbmmmmmmdo",
        "ooooooooooo",
    ],
    [
        "ooooooooooo",
        "ohlllllllbo",
        "oooooooooom",
        "ohbbmhbbmdo",
        "olbmmlbmmdo",
        "olbmdlbmddo",
        "olmmdlmmddo",
        "olmddlmdddo",
        "oooooooooom",
        "obbmmmmmmdo",
        "ooooooooooo",
    ],
    [
        "...........",
        "...........",
        "ooooooooooo",
        "ohhhhhhhlbo",
        "ohooooooomo",
        "ohobmmlbomo",
        "ohombllmomo",
        "ohooooooomo",
        "obbbbmmmmdo",
        "ooooooooooo",
        "...........",
    ],
];
const PLANK_VIEWS = [
    ["ooooooooooo", "ohlllbllllo", "obmbbbbmbmo", "ooooooooooo"],
    [".ooooooooo.", ".olllblblo.", ".ooooooooo.", "..........."],
    ["...........", ".obbmbbbmo.", "...........", "..........."],
];
const COIN_VIEWS = [
    [".333.", "35542", "35432", "24432", ".222."],
    ["..3..", ".354.", ".343.", ".342.", "..2.."],
    ["..3..", "..4..", "..3..", "..3..", "..2.."],
    ["..3..", ".453.", ".343.", ".243.", "..2.."],
];
const COIN: Colors = { "2": INK.amber[1], "3": INK.amber[2], "4": INK.amber[3], "5": INK.amber[5] };
/** Signs have a dark edge so that they can be read on any ground. */
function drawSign(canvas: IndexedCanvas, rows: readonly string[], colors: Colors): void {
    stamp(canvas, rows, colors, 1, 1);
    canvas.outline(INK.ink[0]);
}
const CHEVRON = [
    ".....5.....",
    "....544....",
    "...54434...",
    "..544.434..",
    ".544...434.",
    "544.....434",
    "43.......33",
];
const STAR = [
    "....5....",
    "...554...",
    "...544...",
    "555444443",
    ".5444443.",
    "..54443..",
    ".5443443.",
    ".443.343.",
    ".3.....3.",
];
const CROSS_VIEWS = [
    [".........", ".........", "....5....", "....5....", "..55443..", "....4....", "....3....", ".........", "........."],
    ["...555...", "...544...", "...544...", "555544443", "544444443", "444444433", "...443...", "...443...", "...333..."],
    [".........", "....5....", "....5....", "....4....", ".5554433.", "....4....", "....3....", "....3....", "........."],
];
const GOLD: Colors = { "3": INK.amber[2], "4": INK.amber[3], "5": INK.amber[5] };
const GREEN: Colors = { "3": INK.green[2], "4": INK.green[3], "5": INK.green[5] };
/** Everything a sum of money needs, in this order. */
export const GLYPHS = "0123456789+$";
const DIGITS = [
    [".###.", "##.##", "##.##", "##.##", "##.##", "##.##", ".###."],
    ["..##.", ".###.", "..##.", "..##.", "..##.", "..##.", ".####"],
    [".###.", "##.##", "...##", "..##.", ".##..", "##...", "#####"],
    ["####.", "...##", "...##", ".###.", "...##", "...##", "####."],
    ["...##", "..###", ".####", "##.##", "#####", "...##", "...##"],
    ["#####", "##...", "####.", "...##", "...##", "##.##", ".###."],
    [".###.", "##...", "####.", "##.##", "##.##", "##.##", ".###."],
    ["#####", "...##", "..##.", "..##.", ".##..", ".##..", ".##.."],
    [".###.", "##.##", "##.##", ".###.", "##.##", "##.##", ".###."],
    [".###.", "##.##", "##.##", ".####", "...##", "...##", ".###."],
    [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
    ["..#..", ".####", "#.#..", ".###.", "..#.#", "####.", "..#.."],
];
/** Width of a digit with its edge; neighbours share the edge. */
export const DIGIT_STEP = 6;
function drawDigit(canvas: IndexedCanvas, frame: number): void {
    const { amber } = INK;
    DIGITS[frame].forEach((row, line) => stamp(canvas, [row], { "#": amber[line < 2 ? 5 : line < 5 ? 4 : 3] }, 1, line + 1));
    canvas.outline(INK.ink[0]);
}
function drawFlag(canvas: IndexedCanvas, frame: number, frames: number): void {
    const pole = 3;
    const foot = canvas.height - 3;
    const { team, steel, ink } = INK;
    for (let x = 0; x < 13; x++) {
        const phase = x * 0.62 - (frame / frames) * Math.PI * 2;
        const lift = Math.round(Math.sin(phase) * Math.min(1.6, x * 0.22));
        const slope = Math.cos(phase);
        for (let y = 0; y < 9; y++) {
            const tone = slope > 0.45 ? 4 : slope > -0.45 ? 3 : 2;
            canvas.set(pole + 2 + x, 3 + y + lift, team[y === 0 ? Math.min(4, tone + 1) : y === 8 ? tone - 1 : tone]);
        }
    }
    canvas.outline(ink[0]);
    canvas.rect(pole - 1, 1, 3, foot - 1, ink[0]);
    canvas.rect(pole, 2, 1, foot - 2, steel[3]);
    canvas.rect(pole - 1, 0, 3, 3, ink[0]);
    canvas.set(pole, 1, INK.amber[4]);
    canvas.rect(pole - 2, foot, 5, 2, ink[0]);
    canvas.rect(pole - 1, foot, 3, 1, steel[1]);
}
const SHUTTER: Colors = { o: INK.earth[0], d: INK.earth[1], m: INK.earth[2], l: INK.earth[4], s: INK.steel[1], k: INK.ink[0] };
/** Two wings in front of a window: open, half closed, slammed, and slammed with the bar in front. */
const SHUTTER_VIEWS = [
    ["ooo.....ooo", "olokkkkkolo", "omokkkkkomo", "olokkkkkolo", "omokkkkkomo", "olokkkkkolo", "omokkkkkomo", "ooo.....ooo"],
    [".oooo.oooo.", ".ollokollo.", ".ommokommo.", ".ollokollo.", ".ommokommo.", ".ollokollo.", ".ommokommo.", ".oooo.oooo."],
    ["..ooooooo..", "..olloolo..", "..ommoomo..", "..olloolo..", "..ommoomo..", "..olloolo..", "..ommoomo..", "..ooooooo.."],
    ["..ooooooo..", "..olloolo..", "..ommoomo..", ".sssssssss.", ".kkkkkkkkk.", "..olloolo..", "..ommoomo..", "..ooooooo.."],
];
/** It closes in a moment and then stays barred. */
const SHUTTER_ACTION = [0, 1, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3];
/** One leaf as it turns over while it sinks: flat, tilted, edge, tilted the other way. */
const LEAF_VIEWS = [
    [".....", ".45..", "3445.", ".33..", "....."],
    [".....", "...5.", "..44.", ".33..", "....."],
    ["..5..", "..4..", "..4..", "..3..", "....."],
    [".....", ".5...", ".44..", "..33.", "....."],
];
const NEEDLE_VIEWS = [["...", "345", "..."], ["..5", ".4.", "3.."], [".5.", ".4.", ".3."], ["5..", ".4.", "..3"]];
/** The kinds of leaves, in the order of the leaf sprites. */
export enum LeafKind {
    Green = 0,
    Light = 1,
    Dry = 2,
    Needle = 3
}
const LEAVES: readonly Colors[] = [
    { "3": INK.olive[2], "4": INK.olive[4], "5": INK.olive[5] },
    { "3": INK.olive[3], "4": INK.olive[5], "5": INK.earth[5] },
    { "3": INK.earth[2], "4": INK.amber[1], "5": INK.amber[2] },
    { "3": INK.olive[1], "4": INK.olive[2], "5": INK.olive[3] },
];
/** What falls from a tree of each kind: green trees lose a dry leaf now and then. */
const FALLING: readonly (readonly LeafKind[])[] = [
    [LeafKind.Green, LeafKind.Green, LeafKind.Light, LeafKind.Dry],
    [LeafKind.Light, LeafKind.Light, LeafKind.Green, LeafKind.Dry],
    [LeafKind.Dry, LeafKind.Dry, LeafKind.Light],
    [LeafKind.Needle],
];
/** Light on a facet: it flashes up, turns a little and is gone. */
const GLINT_VIEWS = [
    [".........", ".........", ".........", ".........", "....8....", ".........", ".........", ".........", "........."],
    [".........", ".........", "....6....", "....8....", "..68886..", "....8....", "....6....", ".........", "........."],
    ["....5....", "....7....", "....8....", "...787...", "578888875", "...787...", "....8....", "....7....", "....5...."],
    [".........", "..5...5..", "...7.7...", "....8....", "...888...", "....8....", "...7.7...", "..5...5..", "........."],
    [".........", ".........", ".........", "....7....", "...787...", "....7....", ".........", ".........", "........."],
];
const TONES_BY_DIGIT: Colors = { "4": 4, "5": 5, "6": 6, "7": 7, "8": 8 };
/** Both birds fly to the right: wings up, level, down, level. */
const BIRD_VIEWS = [
    ["..w..w.....", "..ww.ww....", "...wwww....", "...wwww....", "t.bbbbbbh..", ".tbbbbbb...", "...........", "...........", "..........."],
    ["...........", "..w........", "..www......", "...wwww....", "t.bbbbbbh..", ".tbbbbbb...", "...ddd.....", "..dd.......", "..........."],
    ["...........", "...........", "...........", "...........", "t.bbbbbbh..", ".twwwbbb...", "...dwww....", "...d.dww...", "....d..d..."],
];
const PERCH_VIEWS = [
    ["....bb.", "....bbh", ".wbbbb.", "twwbb..", "..l.l.."],
    [".......", ".......", ".wbbbb.", "twwbbb.", "..l.lbh"],
    ["...bb..", "..hbb..", ".wbbbb.", "twwbb..", "..l.l.."],
];
const CROW: Colors = { b: INK.ink[2], w: INK.steel[0], d: INK.ink[4], t: INK.ink[1], h: INK.amber[2], l: INK.ink[0] };
const GULL: Colors = { b: INK.snow[4], w: INK.snow[3], d: INK.snow[1], t: INK.snow[2], h: INK.amber[3], l: INK.amber[2] };
/** The kinds of birds, in the order of the variants of the bird sprites. */
export enum BirdKind {
    Crow = 0,
    Gull = 1
}
const BUTTERFLY_VIEWS = [
    ["aa.aa", "abkba", ".bkb.", "ab.ba", "....."],
    [".a.a.", ".bkb.", ".bkb.", ".b.b.", "....."],
    ["..a..", "..b..", "..k..", "..b..", "....."],
];
const BUTTERFLIES: readonly Colors[] = [
    { a: INK.snow[4], b: INK.snow[3], k: INK.ink[2] },
    { a: INK.amber[4], b: INK.amber[3], k: INK.ink[2] },
    { a: INK.blue[4], b: INK.blue[3], k: INK.ink[1] },
    { a: INK.fire[4], b: INK.fire[3], k: INK.ink[1] },
];
const FISH_VIEWS = [
    ["......4", "....454", "..3454.", ".34543.", "3.343..", ".33...."],
    [".......", "..4444.", "3455554", "3344443", "..333..", "......."],
    [".33....", "3.343..", ".34543.", "..3454.", "....454", "......4"],
];
const FISH: Colors = { "3": INK.blue[2], "4": INK.steel[2], "5": INK.snow[4] };
/** A ball of dry twigs. The light stays where it is while the twigs turn. */
function drawTumbleweed(canvas: IndexedCanvas, frame: number, frames: number, random: VfxRandom): void {
    const center = canvas.width / 2;
    const radius = center - 0.8;
    const turn = (frame / frames) * Math.PI * 2;
    const drawn = new Uint8Array(canvas.width * canvas.height);
    const draw = (x: number, y: number) => {
        drawn[Math.floor(center + (x * Math.cos(turn) - y * Math.sin(turn)) * radius) +
            Math.floor(center + (x * Math.sin(turn) + y * Math.cos(turn)) * radius) * canvas.width] = 1;
    };
    for (let twig = 0; twig < 17; twig++) {
        const start = random.range(0, Math.PI * 2);
        const end = start + random.range(1.2, 2.6);
        const reach = random.range(0.55, 0.98);
        for (let i = 0; i <= 16; i++) {
            const share = i / 16;
            const angle = start + (end - start) * share * 0.6;
            // Half of the twigs bend around the outside, the others run across.
            if (twig % 2) {
                draw(Math.cos(angle) * 0.98, Math.sin(angle) * 0.98);
            }
            else {
                draw((Math.cos(start) * (1 - share) + Math.cos(end) * share) * reach, (Math.sin(start) * (1 - share) + Math.sin(end) * share) * reach);
            }
        }
    }
    canvas.map((x, y) => {
        const dx = (x + 0.5 - center) / radius;
        const dy = (y + 0.5 - center) / radius;
        const light = 2.9 - dx * 1.1 - dy * 1.9 - (1 - Math.hypot(dx, dy)) * 0.9;
        return drawn[x + y * canvas.width] ? INK.earth[Math.min(5, Math.max(0, Math.round(light)))] : 0;
    });
}
/**
 * A ring that runs outwards over the ground, seen from above. It starts outside of a tank.
 * The tank stands in front of the far part and behind the near one, so these are two pictures.
 */
function drawWave(canvas: IndexedCanvas, frame: number, random: VfxRandom, isNear: boolean): void {
    const center = canvas.width / 2;
    const noise = createNoise(random);
    const radius = center - [18, 12, 7, 3.5, 1.5][frame];
    const thickness = [5, 4.5, 3.5, 2.5, 2][frame];
    canvas.map((x, y) => {
        const dx = x + 0.5 - center;
        const dy = y + 0.5 - center;
        const depth = radius - Math.hypot(dx, dy);
        const isTorn = noise(x * 0.28 + 9, y * 0.28) < frame * 0.14 - 0.1;
        return depth < 0 || depth >= thickness || isTorn || dy > -8 !== isNear ? 0 : Math.max(4, Math.round(8 - frame * 0.5 - (depth / thickness) * 3.4));
    });
}
function drawStrip(canvas: IndexedCanvas): void {
    canvas.map((_x, y) => INK.team[[4, 3, 2][y]]);
}
/** Dark mark of dust that a slammed shutter blows out of the wall. */
function drawRays(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const center = canvas.width / 2;
    const noise = createNoise(random);
    for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const from = 3 + frame * 2.4;
        const to = from + 3.4 - frame * 0.6;
        for (let reach = from; reach < to; reach += 0.5) {
            if (noise(i * 3.7, reach) > frame * 0.16) {
                canvas.set(center + Math.cos(angle) * reach, center + Math.sin(angle) * reach, 6 - frame - Math.floor((to - reach) / 2));
            }
        }
    }
}
/** A low bank of dust that spreads over the ground and tears apart. */
function drawHaze(canvas: IndexedCanvas, frame: number, frames: number, random: VfxRandom): void {
    const age = frame / (frames - 1);
    const noise = createNoise(random);
    const half = 4 + (canvas.width / 2 - 5) * Math.sqrt(age);
    const height = 3 + (canvas.height - 6) * Math.sin(Math.min(1, age * 1.5 + 0.2) * Math.PI * 0.5);
    const foot = canvas.height - 1;
    canvas.map((x, y) => {
        const across = (x + 0.5 - canvas.width / 2) / half;
        const top = height * (1 - across * across) * (0.45 + 0.85 * noise(x * 0.31, frame * 0.35));
        const rise = foot - y - across * across * 2;
        const grain = noise(x * 0.42 + 30, y * 0.5 + frame * 0.3) * 0.7 + noise(x * 0.95, y * 0.95 + 50) * 0.3;
        if (Math.abs(across) >= 1 || rise < 0 || rise > top || grain < 0.1 + age * 0.64) {
            return 0;
        }
        return ditherTone(3.5 + (rise / height) * 2.7 - across * 0.9, TONES, x, y);
    });
}
/** Smoke of a chimney: a small dense ball that swells and tears apart. */
function drawPlume(canvas: IndexedCanvas, frame: number, frames: number, random: VfxRandom): void {
    const age = frame / (frames - 1);
    const center = canvas.width / 2;
    const radius = 2.6 + (center - 3) * Math.pow(age, 0.6);
    const noise = createNoise(random);
    const start = random.range(0, Math.PI * 2);
    const lobes = Array.from({ length: 6 }, (_, i) => {
        const angle = start + (i / 5) * Math.PI * 2 + random.spread(0.4);
        const reach = i ? random.range(0.4, 0.58) : 0;
        return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, size: random.range(0.36, 0.52) };
    });
    canvas.map((x, y) => {
        let bulge = 0;
        let light = 0;
        for (const lobe of lobes) {
            const dx = ((x + 0.5 - center) / radius - lobe.x) / lobe.size;
            const dy = ((y + 0.5 - center) / radius - lobe.y) / lobe.size;
            const depth = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
            if (depth * lobe.size > bulge) {
                bulge = depth * lobe.size;
                light = depth * 0.45 - dx * 0.55 - dy * 0.7;
            }
        }
        const grain = noise(x * 0.36, y * 0.36) * 0.7 + noise(x * 0.9 + 40, y * 0.9) * 0.3;
        return bulge && grain >= (age - 0.3) * 0.95 ? ditherTone(4.4 + light * 2.8, TONES, x, y) : 0;
    });
}
export const STRIP_WIDTHS = [32, 16, 8, 4, 2] as const;
export interface LifeSprites {
    lamp: SpriteRef;
    weld: SpriteRef;
    /** Electric arcs, short to long. */
    arcs: SpriteRef[];
    crate: SpriteRef;
    plank: SpriteRef;
    coin: SpriteRef;
    chevron: SpriteRef;
    star: SpriteRef;
    cross: SpriteRef;
    digit: SpriteRef;
    flag: SpriteRef;
    shutter: SpriteRef;
    /** One sprite for each `LeafKind`. */
    leaves: SpriteRef[];
    glint: SpriteRef;
    bird: SpriteRef;
    perch: SpriteRef;
    butterfly: SpriteRef;
    fish: SpriteRef;
    tumbleweed: SpriteRef;
    farWave: SpriteRef;
    nearWave: SpriteRef;
    rays: SpriteRef;
    haze: SpriteRef;
    plume: SpriteRef;
    /** Three pixels high, as wide as `STRIP_WIDTHS`, in team tones. */
    strips: SpriteRef[];
}
const FLAG_FRAMES = 6;
export const WEED_FRAMES = 12;
export const WAVE_FRAMES = 5;
export function defineLifeSprites(bank: SpriteBank): LifeSprites {
    const views = (name: string, width: number, height: number, images: readonly (readonly string[])[], palettes: readonly Colors[], lift: number = 0) =>
        bank.define(name, { width, height, frames: images.length, variants: palettes.length, lift },
            (canvas, frame, variant) => stamp(canvas, images[frame], palettes[variant]));
    const sign = (name: string, width: number, height: number, images: readonly (readonly string[])[], colors: Colors) =>
        bank.define(name, { width: width + 2, height: height + 2, frames: images.length }, (canvas, frame) => drawSign(canvas, images[frame], colors));
    const wave = (name: string, isNear: boolean) => bank.define(name, { width: 78, height: 78, frames: WAVE_FRAMES },
        (canvas, frame, _variant, random) => drawWave(canvas, frame, random, isNear));
    return {
        lamp: bank.define("lifeLamp", { width: 5, height: 5, frames: 2, variants: LAMPS.length }, drawLamp),
        weld: bank.define("lifeWeld", { width: 15, height: 15, frames: 4 }, drawWeld),
        arcs: [14, 24, 38].map((width) => bank.define("lifeArc" + width, { width, height: 11, variants: 4 },
            (canvas, _frame, _variant, random) => drawArc(canvas, random))),
        crate: views("lifeCrate", 11, 11, CRATE_VIEWS, [CRATE]),
        plank: views("lifePlank", 11, 4, PLANK_VIEWS, [CRATE]),
        coin: views("lifeCoin", 5, 5, COIN_VIEWS, [COIN]),
        chevron: sign("lifeChevron", 11, 7, [CHEVRON], GOLD),
        star: sign("lifeStar", 9, 9, [STAR], GOLD),
        cross: sign("lifeCross", 9, 9, CROSS_VIEWS, GREEN),
        digit: bank.define("lifeDigit", { width: 7, height: 9, frames: DIGITS.length }, drawDigit),
        flag: bank.define("lifeFlag", { width: 20, height: 28, frames: FLAG_FRAMES, lift: 13 },
            (canvas, frame) => drawFlag(canvas, frame, FLAG_FRAMES)),
        shutter: views("lifeShutter", 11, 8, SHUTTER_ACTION.map((view) => SHUTTER_VIEWS[view]), [SHUTTER]),
        leaves: FALLING.map((colors, kind) => kind === LeafKind.Needle
            ? views("lifeNeedle", 3, 3, NEEDLE_VIEWS, [LEAVES[kind]]) : views("lifeLeaf" + kind, 5, 5, LEAF_VIEWS, colors.map((color) => LEAVES[color]))),
        glint: views("lifeGlint", 9, 9, GLINT_VIEWS, [TONES_BY_DIGIT]),
        bird: views("lifeBird", 11, 9, BIRD_VIEWS, [CROW, GULL]),
        perch: views("lifePerch", 7, 5, PERCH_VIEWS, [CROW, GULL], 2),
        butterfly: views("lifeButterfly", 5, 5, BUTTERFLY_VIEWS, BUTTERFLIES),
        fish: views("lifeFish", 7, 6, FISH_VIEWS, [FISH]),
        tumbleweed: bank.define("lifeTumbleweed", { width: 15, height: 15, frames: WEED_FRAMES, variants: 2, lift: 7 },
            (canvas, frame, _variant, random) => drawTumbleweed(canvas, frame, WEED_FRAMES, random)),
        farWave: wave("lifeFarWave", false),
        nearWave: wave("lifeNearWave", true),
        rays: bank.define("lifeRays", { width: 25, height: 25, frames: 4 }, (canvas, frame, _variant, random) => drawRays(canvas, frame, random)),
        haze: bank.define("lifeHaze", { width: 34, height: 14, frames: 7, variants: 4, lift: 5 },
            (canvas, frame, _variant, random) => drawHaze(canvas, frame, 7, random)),
        plume: bank.define("lifePlume", { width: 24, height: 24, frames: 9, variants: 5 },
            (canvas, frame, _variant, random) => drawPlume(canvas, frame, 9, random)),
        strips: STRIP_WIDTHS.map((width) => bank.define("lifeStrip" + width, { width, height: 3 }, drawStrip)),
    };
}
