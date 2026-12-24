import { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
import { drawFlatViews } from "../cut/imageCut";
import { bevel, brokenOutline, IRON, place, RUSTY, shorten, STEEL, type Tones } from "./drawing";
const { ink, steel, smoke, earth } = INK;
/** Views from the broad side to the edge. */
const VIEWS = 4;
/** Phases of a rolling wheel, shown one after the other. */
export const WHEEL_PHASES = 2;
/** Angles from which a rolling wheel is seen: disc, two in between, tread. */
export const WHEEL_ANGLES = 4;
/** Parts of machines, for all palette rows made by `VfxPalette` as "master" or `teamRow`. */
export interface PartSprites {
    /** Bent sheets, some with the colours of the player. */
    plate: SpriteRef;
    /** Axles, struts and pipes. */
    pipe: SpriteRef;
    gear: SpriteRef;
    /** A few links of a track. */
    links: SpriteRef;
    /** Images are `phase + angle * WHEEL_PHASES`, variant 0 has a tyre, 1 is the road wheel of a tank. */
    wheel: SpriteRef;
    /** Lies flat on the ground. */
    fallenWheel: SpriteRef;
    blade: SpriteRef;
    /** Oil that dripped on the ground. */
    drop: SpriteRef;
}
export function definePartSprites(bank: SpriteBank): PartSprites {
    const flat = (name: string, width: number, height: number, variants: number, thickness: number, edge: number,
        draw: (canvas: IndexedCanvas, variant: number, random: VfxRandom) => void) =>
        bank.define(name, { width: width + 2, height: height + 4, frames: VIEWS, variants }, (canvas, frame, variant, random) => {
            const front = new IndexedCanvas(width, height);
            draw(front, variant, random);
            place(canvas, drawFlatViews(front, VIEWS, thickness, edge)[frame]);
        });
    return {
        plate: flat("wreck.plate", 13, 11, 8, 2, ink[2], drawPlate),
        pipe: bank.define("wreck.pipe", { width: 15, height: 13, frames: VIEWS, variants: 5 }, (canvas, frame, variant, random) => {
            const front = new IndexedCanvas(13, 9);
            drawPipe(front, variant, random);
            place(canvas, shorten(front, [1, 0.85, 0.6, 0.3][frame]));
        }),
        gear: flat("wreck.gear", 9, 9, 3, 2, ink[1], drawGear),
        links: flat("wreck.links", 13, 7, 4, 1, ink[0], drawLinks),
        wheel: bank.define("wreck.wheel", { width: 12, height: 11, frames: WHEEL_PHASES * WHEEL_ANGLES, variants: 2 }, (canvas, frame, variant) =>
            drawWheelView(canvas, frame % WHEEL_PHASES, Math.floor(frame / WHEEL_PHASES), variant)),
        fallenWheel: bank.define("wreck.fallenWheel", { width: 11, height: 9, variants: 2 }, (canvas, _frame, variant) =>
            drawKeys(canvas, variant ? FALLEN_ROAD_WHEEL : FALLEN_TYRE)),
        blade: flat("wreck.blade", 25, 5, 2, 1, ink[2], drawBlade),
        drop: bank.define("wreck.drop", { width: 11, height: 6, variants: 5 }, (canvas, _frame, variant, random) => drawDrop(canvas, variant, random)),
    };
}
function drawPlate(canvas: IndexedCanvas, variant: number, random: VfxRandom): void {
    const hasTeamColor = variant % 2 === 0;
    const tones: Tones = hasTeamColor ? [INK.team[0], INK.team[1], INK.team[2], INK.team[3]] : variant % 4 === 1 ? STEEL : IRON;
    canvas.polygon(brokenOutline(canvas, random, 6.2, random.range(2.6, 4.6), random.int(4, 6)), 1);
    bevel(canvas, tones);
    // Soot eats into it from one end, bare metal shows along the break.
    const side = random.sign();
    canvas.map((x, _y, current) => {
        const depth = side * (x - canvas.width / 2) + random.spread(1.4);
        return !current ? 0 : depth > 3.4 ? smoke[0] : depth > 2.2 ? smoke[2] : current;
    });
    for (let i = 0; i < 2; i++) {
        const x = random.int(3, canvas.width - 4);
        const y = random.int(3, canvas.height - 4);
        if (canvas.get(x, y)) {
            canvas.set(x, y, tones[0]);
        }
    }
}
function drawPipe(canvas: IndexedCanvas, variant: number, random: VfxRandom): void {
    const tones = variant % 2 ? RUSTY : STEEL;
    const y = 4;
    const bend = variant > 2 ? random.int(6, 9) : canvas.width;
    for (let x = 0; x < canvas.width; x++) {
        const drop = Math.max(0, x - bend);
        canvas.set(x, y + drop, tones[3]);
        canvas.set(x, y + drop + 1, tones[1]);
        if (variant === 0) {
            canvas.set(x, y + drop + 2, tones[0]);
        }
    }
    if (variant < 2) {
        // Flanges at both ends.
        for (const x of [0, canvas.width - 2]) {
            canvas.rect(x, y - 1, 2, 4, tones[2]);
            canvas.rect(x, y + 2, 2, 1, tones[0]);
        }
    }
}
function drawGear(canvas: IndexedCanvas, variant: number, random: VfxRandom): void {
    const center = canvas.width / 2;
    const teeth = [8, 6, 10][variant];
    const turn = random.next();
    canvas.paint((x, y) => {
        const dx = x + 0.5 - center;
        const dy = y + 0.5 - center;
        const radius = Math.hypot(dx, dy);
        const tooth = Math.cos(Math.atan2(dy, dx) * teeth + turn) > 0 ? 4.4 : 3.3;
        return radius < tooth && radius > 1.2 ? 1 : 0;
    });
    bevel(canvas, variant === 1 ? RUSTY : STEEL);
}
function drawLinks(canvas: IndexedCanvas, variant: number, random: VfxRandom): void {
    const count = 3 + (variant % 2);
    let y = canvas.height / 2 - 2;
    for (let i = 0; i < count; i++) {
        const x = i * 3;
        const top = Math.round(y);
        canvas.rect(x, top, 3, 4, ink[2]);
        canvas.rect(x, top, 2, 1, steel[1]);
        canvas.rect(x, top + 1, 1, 2, steel[0]);
        canvas.set(x + 1, top + 2, ink[4]);
        canvas.set(x + 2, top + 3, ink[0]);
        y += random.range(-1.1, 1.1);
    }
}
const TYRE = [
    "..01110..",
    ".0122210.",
    "0121a1210",
    "121bcb121",
    "12acdca21",
    "121bcb121",
    "0121a1210",
    ".0111110.",
    "..00000..",
];
const ROAD_WHEEL = [
    ".........",
    "..01110..",
    ".01bcb10.",
    ".1bcbca1.",
    ".1cbdba1.",
    ".1bcbaa1.",
    ".01aaa10.",
    "..00000..",
    ".........",
];
const FALLEN_TYRE = [
    "...33333...",
    ".332222233.",
    "322abbba223",
    "22acddcb022",
    "12ab11ba012",
    "11220002211",
    ".011111110.",
    "..0000000..",
    "...........",
];
const FALLEN_ROAD_WHEEL = [
    "...........",
    "...accca...",
    ".acbbbbbca.",
    ".cbb121bbb.",
    ".abb1d1bba.",
    ".0abbbbba0.",
    ".001aaa100.",
    "...00000...",
    "...........",
];
const WHEEL_COLORS: Record<string, number> = { 0: ink[0], 1: ink[1], 2: ink[2], 3: ink[4], a: steel[0], b: steel[1], c: steel[2], d: steel[4] };
/** Copies a drawing made of letters. */
function drawKeys(canvas: IndexedCanvas, lines: readonly string[]): void {
    lines.forEach((line, y) => [...line].forEach((key, x) => canvas.set(x, y, WHEEL_COLORS[key] ?? 0)));
}
/** Disc of a wheel. In the second phase the spokes stand between those of the first. */
function drawWheel(phase: number, variant: number): IndexedCanvas {
    const canvas = new IndexedCanvas(9, 9);
    drawKeys(canvas, variant ? ROAD_WHEEL : TYRE);
    if (phase) {
        for (const [x, y] of [[4, 2], [2, 4], [6, 4], [4, 6]]) {
            canvas.set(x, y, ink[1]);
        }
        for (const [x, y] of [[3, 3], [5, 3], [3, 5], [5, 5]]) {
            canvas.set(x, y, steel[0]);
        }
    }
    return canvas;
}
/** A standing wheel: the disc gets narrower while the tread comes into view. */
function drawWheelView(canvas: IndexedCanvas, phase: number, angle: number, variant: number): void {
    const disc = drawWheel(phase, variant);
    const narrow = [1, 0.78, 0.45, 0][angle];
    const tread = [1, 2, 3, 4][angle];
    const width = Math.round(9 * narrow);
    const left = Math.floor((canvas.width - width - tread) / 2);
    for (let y = 0; y < 9; y++) {
        const row = Array.from({ length: 9 }, (_, x) => disc.get(x, y));
        const half = row.filter(Boolean).length / 2;
        if (!half) {
            continue;
        }
        const outer = (4.5 + half) * narrow;
        for (let i = 0; i < tread; i++) {
            canvas.set(left + outer + i, y + 1, (y + i + phase) % 2 ? ink[2] : ink[0]);
        }
        for (let x = 0; x < width; x++) {
            const color = row[Math.floor((x + 0.5) / narrow)];
            if (color) {
                canvas.set(left + x, y + 1, color);
            }
        }
    }
}
/** One bigger spot with a splash or two beside it. */
function drawDrop(canvas: IndexedCanvas, variant: number, random: VfxRandom): void {
    const reach = 1.6 + variant * 0.45;
    canvas.ellipse(5.5, 3, reach, reach / 2, ink[1]);
    canvas.set(5 - Math.round(reach / 2), 2, INK.blue[2]);
    canvas.set(5, 2, steel[0]);
    for (let i = 0; i < 2; i++) {
        canvas.set(5 + random.sign() * random.int(3, 5), random.int(1, 4), ink[1]);
    }
}
function drawBlade(canvas: IndexedCanvas, variant: number): void {
    const length = variant ? canvas.width - 7 : canvas.width;
    canvas.rect(0, 1, length, 2, steel[1]);
    canvas.rect(2, 1, length - 4, 1, steel[2]);
    canvas.rect(0, 1, 3, 3, ink[3]);
    canvas.rect(length - 4, 1, 2, 2, earth[4]);
}
