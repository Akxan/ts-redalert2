import { createNoise, IndexedCanvas, lumpyOutline } from "../core/IndexedCanvas";
import type { PieceModel } from "../core/pieces/LoosePiece";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import { INK } from "../core/VfxPalette";
import type { VfxRandom } from "../core/VfxRandom";
import type { Inks } from "./figureCutter";
/** Letters of the pictures below. */
const LETTERS: Record<string, number> = {
    k: INK.ink[1], K: INK.ink[3], j: INK.ink[4],
    m: INK.steel[0], M: INK.steel[1], n: INK.steel[2], N: INK.steel[3], W: INK.steel[4],
    o: INK.olive[1], O: INK.olive[2], p: INK.olive[3], P: INK.olive[4], q: INK.olive[5],
    e: INK.earth[0], E: INK.earth[1], f: INK.earth[2], F: INK.earth[3], g: INK.earth[4], G: INK.earth[5],
    s: INK.skin[0], S: INK.skin[1], v: INK.skin[2], V: INK.skin[3],
    t: INK.team[0], T: INK.team[1], u: INK.team[2], U: INK.team[3], w: INK.team[4],
    r: INK.red[1], R: INK.red[2], x: INK.red[3], X: INK.red[4],
    a: INK.amber[1], A: INK.amber[2], b: INK.amber[3], B: INK.amber[4],
    c: INK.green[1], C: INK.green[2], d: INK.green[3], D: INK.green[4],
    h: INK.smoke[4], H: INK.smoke[5], i: INK.smoke[6],
};
/** Colour numbers for red edges and snow on pictures in the master palette. */
export const MASTER_INKS: Inks = {
    blood: [INK.red[0], INK.red[1], INK.red[2], INK.red[3]],
    snow: [INK.snow[2], INK.snow[3], INK.snow[4]],
    foam: INK.blue[4],
};
function drawPicture(canvas: IndexedCanvas, rows: readonly string[]): void {
    const left = Math.floor((canvas.width - rows[0].length) / 2);
    const top = Math.floor((canvas.height - rows.length) / 2);
    rows.forEach((row, y) => [...row].forEach((letter, x) => {
        if (LETTERS[letter]) {
            canvas.set(left + x, top + y, LETTERS[letter]);
        }
    }));
}
/** Stands in for soldiers whose own picture is missing. */
const SOLDIER = [
    "....pPPp....",
    "...pPqPPo...",
    "...OpPPpo...",
    "...ovVVSo...",
    "....vVvS....",
    "....svS.....",
    "..uUTvTUu...",
    ".uUwUUUUTu..",
    ".UwUUUUUTTu.",
    ".UuUUUUTtUu.",
    ".UtuUUUTtTu.",
    ".vttuUuTttT.",
    ".Vv.kkkkttv.",
    "....OppOo.v.",
    "....pPpOo...",
    "....pOopO...",
    "...pPo.OpO..",
    "...pOo.OpO..",
    "...pOo..OOo.",
    "...OOo..OOo.",
    "...kKk..kKk.",
    "..kKKk..kKKk",
];
const DOG = [
    "................ff..",
    ".f.............fEfF.",
    ".fE...........fFFkFf",
    "..fE.fFFFFFFffFFFFFk",
    "...fFgGgFFFFFFFFFff.",
    "...fFFFFFFFFFFFFE...",
    "...fFFFFFFFFFFFE....",
    "...EFFEEEEEEfFFE....",
    "...EFE......EfFE....",
    "..EfE........EfE....",
    "..Ef..........Ef....",
    "...Ef.........EEf...",
];
const HELMETS = [
    [[
        "..qPPp..",
        ".qPPppO.",
        "PPppppOo",
        "pOOOOOoo",
        ".ooooo..",
    ], [
        "..PPp.",
        ".PppOo",
        "PppOkk",
        "pOokko",
        ".oooo.",
    ], [
        "o.....o",
        "Okkkkoo",
        "pOkkoO.",
        ".OOOo..",
    ]],
    [[
        "..WNn..",
        ".WNnnM.",
        "NnnnnMm",
        "nMMMMmm",
        ".mmmm..",
    ], [
        "..Nn..",
        ".NnnMm",
        "NnnMkk",
        "nMmkkm",
        ".mmmm.",
    ], [
        "m.....m",
        "Mkkkkmm",
        "nMkkmM.",
        ".MMMm..",
    ]],
    [[
        "..FFfE..",
        ".FgFFfE.",
        "gFFFFFfE",
        "GggFFgGg",
        "EfE..EfE",
    ], [
        "..FfE.",
        ".gFFfE",
        "GgFFkk",
        ".Gfkke",
        "..eee.",
    ], [
        "Gg..gG",
        "EkkkkE",
        ".fkkf.",
        "..ff..",
    ]],
    [[
        "...Bb..",
        "..BbbA.",
        ".BbbbAA",
        "bbbAAAa",
        ".aaaa..",
    ], [
        "..bb..",
        ".BbbAa",
        "BbbAkk",
        "bAakka",
        ".aaaa.",
    ], [
        "a.....a",
        "Akkkkaa",
        "bAkkaA.",
        ".AAAa..",
    ]],
];
export enum Helmet {
    Green = 0,
    Steel = 1,
    Fur = 2,
    Hard = 3
}
/** What they are in the 3D view. */
export const HELMET_MODELS = ["PC_HELMET", "PC_HELMET_STEEL", "PC_USHANKA", "PC_HARDHAT"];
const WEAPON_VIEWS = 3;
export enum Weapon {
    Rifle = 0,
    MachineGun = 1,
    Pistol = 2,
    Launcher = 3,
    JetPack = 4
}
export const WEAPON_MODELS: readonly PieceModel[] = ["PC_RIFLE", "PC_RIFLE_WOOD", { model: "PC_RIFLE", size: 0.55 }, "PC_TUBE", { model: "CANISTER", size: 0.8 }];
const WEAPONS = [
    [[
        ".........m...",
        "fFfKjmjjKjmnn",
        "eff.kKk.kkkkk",
        ".e..K.k......",
    ], [
        "......m...",
        "fFKjmjKjnn",
        "ee.kK.kkkk",
        "...k......",
    ], [
        "..mn",
        ".Kjk",
        "fFk.",
        "ee..",
    ]],
    [[
        "....mmm.......",
        "KjjKMnMMjjMnnN",
        "KKkkKKKKkkkkkk",
        ".k.ooO.k.k....",
        "...oOo.k.k....",
    ], [
        "...mm.....",
        "KjKMnMjnnN",
        "KkkKKkkkkk",
        "..oO.k....",
    ], [
        "...mn",
        "..jMk",
        ".KKk.",
        "KoO..",
    ]],
    [[
        ".mMMnN",
        "KjKkkk",
        "Kk....",
    ], [
        "mMnN",
        "Kkkk",
        "k...",
    ], [
        "mn",
        "Kk",
    ]],
    [[
        "PPq......PPqU.",
        "pPPPPPPPPPPUUu",
        "oOOOOOOOOOOTTt",
        ".o.kK..k....t.",
        "...k..........",
    ], [
        "Pq....PqU.",
        "pPPPPPPUUu",
        "oOOOOOOTTt",
        "..kK.k..t.",
    ], [
        ".qPU",
        "pPUT",
        "oOTk",
        ".ot.",
    ]],
    [[
        ".UU.UU.",
        "wUTwUT.",
        "NnMNnMm",
        "NnMNnMm",
        "NnMNnMm",
        "nMmnMmk",
        ".mk.mk.",
        ".kk.kk.",
    ], [
        ".UU.UU.",
        "NnMNnMm",
        "NnMNnMm",
        "nMmnMmk",
        ".kk.kk.",
    ], [
        ".Nn.Nn.",
        "NnMNnMm",
        "nkmnkmk",
        ".mm.mm.",
    ]],
];
const SKULL = [
    ".iiiH.",
    "iiiiiH",
    "iikikH",
    ".iiih.",
    ".Hhh..",
];
/** Somebody who sank into himself: skull, shoulders and hands look out of the slime. */
const HEAPS = [[
    ".........HiiH.........",
    "i.h.....HkikiH.....h..",
    ".iH.....iikkii....iH.i",
    ".hi......iHHi.....iHih",
    "..iH..HiiiiiiiH..Hi...",
    "...HiiH..iH...HiiH....",
    ".......Hi.iH.iH.......",
    "......h..HiH...h......",
    "........h.H.h.........",
], [
    "............h.........",
    "....HiiH....iH........",
    "...HikikH..iiH..HiH...",
    "...iikkiiHiiH..iiH....",
    "..h.iHHi.iHi.HiiH.....",
    ".HiiH..HiiHiiiH..h....",
    "Hi...i.i.i.H.....iH...",
    ".h....HiHiiiiiiH..h...",
    "........h.h...........",
], [
    ".....h............h...",
    ".i..iH...HiiH....iH...",
    "..iHi...HikikH..HiH.i.",
    "...iH...iikkii..iiHi..",
    "...Hi....iHHi..iiH....",
    "....HiiiiHiHiiiiH.....",
    "......H.i.H.i.H.......",
    ".....i...HiH...i......",
    "......h.h.H.h.h.......",
]];
/** Where the heads of those who lay down point to on the ground, in radians clockwise from the right. The others are mirrored. */
const LYING_ANGLES = [-1.15, -0.7, -0.25, 0.2, 0.65, 1.1];
/** Circles on the ground are drawn half as high as they are wide. */
const FLATNESS = 0.55;
/** The picture of melted remains with bones in a direction, for the right half of a circle. */
export function findLyingBones(angle: number): number {
    const gaps = LYING_ANGLES.map((other) => Math.abs(other - angle));
    return gaps.indexOf(Math.min(...gaps));
}
/** One of the pictures of somebody who melted on his feet. */
export function findHeap(variety: number): number {
    return LYING_ANGLES.length + (variety % HEAPS.length);
}
/** Skull, spine, ribs and limbs of somebody who lies on the ground. */
function drawLyingBones(canvas: IndexedCanvas, angle: number, random: VfxRandom): void {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const at = (along: number, across: number): [number, number] =>
        [canvas.width / 2 + cos * along - sin * across, canvas.height / 2 + (sin * along + cos * across) * FLATNESS];
    /** Two pixels, so that the slime is seen between the ribs. */
    const gap = 2 / Math.hypot(cos, sin * FLATNESS);
    const drawLimb = (start: number, side: number, length: number, spread: number) => {
        let [along, across] = [start, side * 1.6];
        let turn = random.range(0.15, spread);
        for (const tone of [INK.smoke[6], INK.smoke[5]]) {
            const from = at(along, across);
            along += Math.cos(turn) * length * Math.sign(start);
            across += Math.sin(turn) * length * side;
            canvas.line(...from, ...at(along, across), tone);
            turn += random.range(-1.2, 0.7);
        }
    };
    for (const side of [-1, 1]) {
        drawLimb(-5, side, 5, 0.7);
        drawLimb(3.4, side, 4.4, 2);
        for (let rib = -1; rib < 3.5; rib += gap) {
            canvas.line(...at(rib, side), ...at(rib - 0.8, side * 3), INK.smoke[6]);
        }
    }
    canvas.line(...at(-5, 0), ...at(4, 0), INK.smoke[5]);
    canvas.line(...at(-5, -1.6), ...at(-5, 1.6), INK.smoke[6]);
    const skull = new IndexedCanvas(6, 5);
    drawPicture(skull, SKULL);
    const [x, y] = at(7.5, 0);
    canvas.paint((px, py) => skull.get(px - Math.round(x) + 3, py - Math.round(y) + 2));
}
/** Dark with a sick shine: rim, body, depth, and what glints on it. */
const SLIME = [INK.earth[0], INK.earth[1], INK.olive[2], INK.olive[4], INK.olive[5]];
/** What is left after radiation: bones in a pool of slime. */
function drawMelted(canvas: IndexedCanvas, variant: number, random: VfxRandom): void {
    const { width, height } = canvas;
    const noise = createNoise(random);
    const heap = HEAPS[variant - LYING_ANGLES.length];
    const angle = LYING_ANGLES[variant] ?? 0;
    const reach = heap ? 5 : 11;
    // It lies in lumps along the body, and some of it ran away.
    const lumps = Array.from({ length: 14 }, (_, i) => {
        const along = i < 7 ? (i / 3 - 1) * reach : random.spread(reach + 5);
        const across = random.spread(i < 7 ? 2 : 9);
        return {
            x: width / 2 + Math.cos(angle) * along - Math.sin(angle) * across,
            y: height / 2 + (Math.sin(angle) * along + Math.cos(angle) * across) * FLATNESS + (heap ? 2 : 0),
            size: i < 7 ? random.range(3.4, 5.8) : random.range(0.9, 2),
        };
    });
    const depthAt = (x: number, y: number) =>
        lumps.reduce((sum, lump) => sum + lump.size / (1 + ((x - lump.x) ** 2 + ((y - lump.y) * 2) ** 2) * 0.4), 0) - 1.1;
    canvas.map((x, y) => {
        const depth = depthAt(x, y);
        if (depth < 0) {
            return 0;
        }
        const isRim = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => depthAt(x + dx, y + dy) < 0);
        return SLIME[isRim ? 0 : depth + noise(x * 0.45, y * 0.9) * 2.4 > 2.6 ? 2 : 1];
    });
    const bones = new IndexedCanvas(width, height);
    if (heap) {
        drawPicture(bones, heap);
    }
    else {
        drawLyingBones(bones, angle, random);
    }
    canvas.map((x, y, slime) => bones.get(x, y) || (slime && bones.get(x, y - 1) ? SLIME[0] : slime));
    for (let i = 0; i < 14; i++) {
        const x = Math.floor(width * random.range(0.12, 0.88));
        const y = Math.floor(height * random.range(0.25, 0.75));
        if (canvas.get(x, y) === SLIME[2]) {
            canvas.set(x, y, SLIME[4]);
            canvas.set(x + 1, y, SLIME[3]);
        }
    }
}
function drawSpurt(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    for (let ray = 0; ray < 7; ray++) {
        const angle = random.spread(0.5);
        const reach = random.range(0.5, 1) * [4, 9, 13, 15, 16][frame];
        const tail = [0, 0, 4, 8, 12][frame] * random.range(0.6, 1);
        for (let step = Math.floor(tail); step <= reach; step++) {
            const drop = frame * frame * 0.14 * (step / 15);
            const gap = frame > 1 && (step * 3 + ray) % (6 - frame) === 0;
            if (!gap) {
                canvas.set(cx + Math.cos(angle) * step, cy + Math.sin(angle) * step + drop,
                    step > reach - 2 ? 8 - (frame >> 1) : step > reach * 0.5 ? 6 : 4);
            }
        }
    }
    if (frame < 2) {
        canvas.rect(cx - 1, cy - 1, 3, 3 - frame, frame ? 5 : 8);
    }
}
/** Fine drops that drift apart. */
function drawMist(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const reach = [0.35, 0.62, 0.82, 1, 1][frame];
    for (let i = 0; i < 11; i++) {
        const angle = random.next() * Math.PI * 2;
        const distance = Math.sqrt(random.next()) * reach;
        const x = canvas.width * (0.5 + Math.cos(angle) * distance * 0.5);
        const y = canvas.height * (0.5 + Math.sin(angle) * distance * 0.5);
        const tone = random.int(4, 7);
        if (i % 5 >= frame - 1) {
            canvas.set(x, y, tone);
            if (frame < 2 && i & 1) {
                canvas.set(x + 1, y, tone - 1);
            }
        }
    }
}
/** What a spray leaves on the ground, seen from above: it flew to the right. */
function drawSplatter(canvas: IndexedCanvas, random: VfxRandom): void {
    const middle = canvas.height / 2;
    const spots = Array.from({ length: 13 }, (_, i) => {
        const far = i < 3 ? random.range(0.04, 0.2) : Math.pow(random.next(), 0.8) * 0.8 + 0.14;
        const angle = random.spread(i < 3 ? 0.3 : 0.5);
        const width = (i < 3 ? random.range(1.5, 2.4) : random.range(0.5, 1.5)) * (1 - far * 0.35);
        return { x: 3 + Math.cos(angle) * far * canvas.width, y: middle + Math.sin(angle) * far * canvas.width * 0.7, angle, width,
            length: width * (1.2 + far * 2.4) };
    });
    canvas.map((x, y) => {
        let depth = 0;
        for (const spot of spots) {
            const dx = x + 0.5 - spot.x;
            const dy = y + 0.5 - spot.y;
            const along = (Math.cos(spot.angle) * dx + Math.sin(spot.angle) * dy) / spot.length;
            const across = (Math.cos(spot.angle) * dy - Math.sin(spot.angle) * dx) / spot.width;
            depth = Math.max(depth, 1 - along * along - across * across);
        }
        return depth <= 0 ? 0 : depth < 0.35 ? 3 : depth < 0.85 ? 5 : 6;
    });
}
function drawSpot(canvas: IndexedCanvas, variant: number, random: VfxRandom): void {
    const size = 1 + Math.floor(variant / 3);
    const width = Math.min(4, size + random.int(0, 1));
    const height = Math.max(1, size - random.int(1, 2));
    const x = 3 - (width >> 1);
    const y = 2 - (height >> 1);
    for (let row = 0; row < height; row++) {
        const inset = height > 1 && row !== height >> 1 ? 1 : 0;
        canvas.rect(x + inset, y + row, Math.max(1, width - inset * random.int(1, 2)), 1, row ? 3 : 5);
    }
    if (size > 2) {
        canvas.set(x + 1, y, 7);
        canvas.set(x + (random.chance(0.5) ? -1 : width + 1), y + random.int(0, 1), 4);
    }
}
/** Spreads, and the water pulls it apart into threads that get thinner and thinner. */
function drawCloud(canvas: IndexedCanvas, frame: number, frames: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const shape = lumpyOutline(random, 0.2, 4);
    const age = frame / (frames - 1);
    const radius = canvas.width * (0.12 + 0.34 * Math.sqrt(age));
    canvas.map((x, y) => {
        const dx = (x + 0.5 - canvas.width / 2) / radius;
        const dy = ((y + 0.5 - canvas.height / 2) * 2) / radius;
        const distance = Math.hypot(dx, dy) / shape(Math.atan2(dy, dx));
        const thread = noise(x * 0.12 + dy * 0.8 + age * 1.3, y * 0.8 - dx * 0.5) - 0.5;
        const density = (1 - distance) * 1.3 + thread * (0.5 + age * 2.6) * Math.max(0, 1.15 - distance * distance) - age * 1.1;
        return density < 0 ? 0 : density > 0.6 ? 6 : density > 0.12 || age > 0.6 ? 4 : 2;
    });
}
function drawGib(canvas: IndexedCanvas, view: number, random: VfxRandom): void {
    const width = random.int(2, 4);
    const height = Math.max(1, random.int(1, 3) - view);
    const x = 3 - (width >> 1);
    const y = 3 - (height >> 1);
    canvas.rect(x, y, width, height, INK.red[2]);
    canvas.rect(x, y + height - 1, width, 1, INK.red[1]);
    canvas.set(x, y, INK.red[4]);
    if (random.chance(0.35)) {
        canvas.set(x + width - 1, y, INK.snow[2]);
    }
    else if (width > 2 && height > 1) {
        canvas.set(x + width - 1, y + height - 1, 0);
        canvas.set(x + 1, y, INK.red[3]);
    }
}
/** An open parachute, for games without a picture of one. Its cords end in the middle. */
export function drawChute(): IndexedCanvas {
    const canvas = new IndexedCanvas(38, 76);
    const center = 19;
    const base = 21;
    canvas.map((x, y) => {
        const up = (base - y - 0.5) / 14;
        const dx = (x + 0.5 - center) / 16;
        if (up < 0 || dx * dx + up * up > 1) {
            return 0;
        }
        const fold = Math.abs(((dx * 3.2 + 8) % 1) - 0.5) * 2;
        const light = 0.62 - dx * 0.42 + up * 0.3 - (fold < 0.24 ? 0.3 : 0);
        return light > 0.82 ? INK.snow[4] : light > 0.56 ? INK.snow[3] : light > 0.3 ? INK.snow[2] : INK.snow[1];
    });
    for (const side of [-15, -6, 6, 15]) {
        canvas.line(center + side, base, center, canvas.height / 2, INK.steel[1]);
    }
    return canvas;
}
/** A flame of the size that burns on clothes. */
function drawFlame(canvas: IndexedCanvas, frame: number, frames: number, random: VfxRandom): void {
    const phase = random.range(0, 6);
    const turn = (frame / frames) * Math.PI * 2;
    const height = canvas.height * (0.78 + Math.sin(turn + phase) * 0.18);
    canvas.map((x, y) => {
        const up = (canvas.height - 0.5 - y) / height;
        const width = 2.9 * Math.sqrt(Math.max(0, 1 - up)) * (up < 0.15 ? 0.75 : 1);
        const sway = Math.sin(turn + up * 3 + phase) * up * 1.6;
        const heat = 1 - (Math.abs(x + 0.5 - canvas.width / 2 - sway) / width) * 0.6 - up * 0.45;
        return heat < 0.4 || up > 1 ? 0 : heat > 0.72 ? 8 : heat > 0.55 ? 6 : 4;
    });
}
/** Print of one track, seen from above. The more worn, the fewer cleats left a mark. */
function drawTread(canvas: IndexedCanvas, wear: number, random: VfxRandom): void {
    const noise = createNoise(random);
    canvas.map((x, y) => {
        const isCleat = x % 3 !== 2;
        const missing = noise(x * 0.7, y * 0.7) < 0.2 + wear * 0.17;
        return !isCleat || missing ? 0 : y === 0 || y === canvas.height - 1 ? 3 : 5;
    });
}
export interface GoreSprites {
    /** Pointing to the right, for things that fly. */
    drop: SpriteRef;
    spurt: SpriteRef;
    mist: SpriteRef;
    spot: SpriteRef;
    /** Pointing to the right, lies flat. */
    splatter: SpriteRef;
    /** Blood under water, drawn squashed. */
    cloud: SpriteRef;
    gib: SpriteRef;
    /** One variant per `Helmet`. */
    helmet: SpriteRef;
    /** One variant per `Weapon`. */
    weapon: SpriteRef;
    /** Images by `findLyingBones` and `findHeap`. */
    melted: SpriteRef;
    flame: SpriteRef;
    /** Frames from fresh to almost gone. */
    tread: SpriteRef;
}
export function defineGoreSprites(bank: SpriteBank): GoreSprites {
    return {
        drop: bank.define("gore-drop", { width: 6, height: 2, frames: 4, variants: 3 }, (canvas, frame, variant) => {
            const length = Math.max(1, 4 - variant - frame);
            canvas.rect(1, 0, length, length > 3 ? 2 : 1, 6);
            canvas.set(1, 0, 4);
            canvas.set(length, 0, 8);
        }),
        spurt: bank.define("gore-spurt", { width: 34, height: 19, frames: 5, variants: 3 },
            (canvas, frame, _variant, random) => drawSpurt(canvas, frame, random)),
        mist: bank.define("gore-mist", { width: 14, height: 10, frames: 5, variants: 4 },
            (canvas, frame, _variant, random) => drawMist(canvas, frame, random)),
        splatter: bank.define("gore-splatter", { width: 30, height: 22, variants: 8 },
            (canvas, _frame, _variant, random) => drawSplatter(canvas, random)),
        spot: bank.define("gore-spot", { width: 8, height: 5, variants: 12 },
            (canvas, _frame, variant, random) => drawSpot(canvas, variant, random)),
        cloud: bank.define("gore-cloud", { width: 40, height: 20, frames: 8, variants: 2 },
            (canvas, frame, _variant, random) => drawCloud(canvas, frame, 8, random)),
        gib: bank.define("gore-gib", { width: 6, height: 6, frames: 2, variants: 8 },
            (canvas, frame, _variant, random) => drawGib(canvas, frame, random)),
        helmet: bank.define("gore-helmet", { width: 10, height: 7, frames: 3, variants: HELMETS.length },
            (canvas, frame, variant) => drawPicture(canvas, HELMETS[variant][frame])),
        weapon: bank.define("gore-weapon", { width: 16, height: 9, frames: WEAPON_VIEWS, variants: WEAPONS.length },
            (canvas, frame, variant) => drawPicture(canvas, WEAPONS[variant][frame])),
        melted: bank.define("gore-melted", { width: 36, height: 22, variants: LYING_ANGLES.length + HEAPS.length },
            (canvas, _frame, variant, random) => drawMelted(canvas, variant, random)),
        flame: bank.define("gore-flame", { width: 7, height: 9, frames: 6, variants: 2, lift: 4 },
            (canvas, frame, _variant, random) => drawFlame(canvas, frame, 6, random)),
        tread: bank.define("gore-tread", { width: 9, height: 6, frames: 4, variants: 3 },
            (canvas, frame, _variant, random) => drawTread(canvas, frame, random)),
    };
}
/** Drawn figure for units without a usable picture of their own. */
export function drawStandIn(animal: boolean): IndexedCanvas {
    const picture = animal ? DOG : SOLDIER;
    const canvas = new IndexedCanvas(picture[0].length + 4, picture.length + 4);
    drawPicture(canvas, picture);
    return canvas;
}
