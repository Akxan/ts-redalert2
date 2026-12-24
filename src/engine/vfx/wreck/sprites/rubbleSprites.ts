import { createNoise, IndexedCanvas, lumpyOutline } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
import { drawFlatViews } from "../cut/imageCut";
import { bevel, BRICK, brokenOutline, CHARRED, CONCRETE, IRON, place, RUSTY, shorten, WOOD, type Tones } from "./drawing";
const { ink, smoke, earth, steel, snow, blue } = INK;
const VIEWS = 3;
/** What buildings are made of, shown with the palette row "master". */
export interface RubbleSprites {
    /** Lumps of concrete, some with bent iron bars. */
    chunk: SpriteRef;
    brick: SpriteRef;
    beam: SpriteRef;
    plank: SpriteRef;
    glass: SpriteRef;
    /** Piles as they lie on the ground, seen from the angle of the game. One set for each `Fabric`. */
    heaps: Record<Fabric, SpriteRef>;
}
export type Fabric = "concrete" | "steel" | "wood";
export function defineRubbleSprites(bank: SpriteBank): RubbleSprites {
    const heap = (fabric: Fabric) => bank.define("wreck.heap." + fabric, { width: 54, height: 30, variants: 4 },
        (canvas, _frame, _variant, random) => drawHeap(canvas, fabric, random));
    return {
        chunk: bank.define("wreck.chunk", { width: 16, height: 16, frames: VIEWS, variants: 7 }, drawChunk),
        brick: bank.define("wreck.brick", { width: 7, height: 7, frames: VIEWS, variants: 3 }, (canvas, frame, variant) =>
            place(canvas, drawBrick(variant, frame))),
        beam: bank.define("wreck.beam", { width: 23, height: 11, frames: VIEWS, variants: 3 }, (canvas, frame, variant, random) =>
            place(canvas, shorten(drawBeam(variant, random), [1, 0.75, 0.4][frame]))),
        plank: bank.define("wreck.plank", { width: 17, height: 7, frames: VIEWS, variants: 4 }, (canvas, frame, variant, random) =>
            place(canvas, drawFlatViews(drawPlank(variant, random), VIEWS, 1, earth[0])[frame])),
        glass: bank.define("wreck.glass", { width: 5, height: 5, frames: 4, variants: 3 }, drawGlass),
        heaps: { concrete: heap("concrete"), steel: heap("steel"), wood: heap("wood") },
    };
}
/** A lump with a lit top, a left and a dark right side. */
function drawLump(canvas: IndexedCanvas, x: number, y: number, width: number, height: number, tones: Tones, random: VfxRandom): void {
    const slope = random.range(0.25, 0.75);
    const roof = Math.max(1, Math.round(height * random.range(0.35, 0.55)));
    const cut = random.int(0, 1);
    for (let py = 0; py < height; py++) {
        const inset = py === 0 || py === height - 1 ? 1 + cut : 0;
        for (let px = inset; px < width - inset; px++) {
            const isTop = py < roof + (px < width * slope ? 0 : -1);
            canvas.set(x + px, y + py, isTop ? tones[3] : px < width * slope ? tones[2] : tones[1]);
        }
    }
    for (let px = 1; px < width - 1; px++) {
        canvas.set(x + px, y + height - 1, tones[0]);
    }
}
function drawChunk(canvas: IndexedCanvas, frame: number, variant: number, random: VfxRandom): void {
    const reach = random.range(2.6, 5.6);
    const flat = [1, 0.8, 0.62][frame];
    const tones = variant === 6 ? CHARRED : CONCRETE;
    canvas.polygon(brokenOutline(canvas, random, reach, reach * 0.85 * flat, random.int(5, 7)), 1);
    bevel(canvas, tones);
    // The far side of the lump: a second face below a broken edge.
    const edge = canvas.height / 2 + reach * 0.25 * flat;
    canvas.map((x, y, current) => current === tones[2] && y > edge + ((x * 7) % 3) - 1 ? tones[1] : current);
    if (variant % 3 === 1) {
        for (const side of [-1, 1]) {
            const length = random.int(2, 4);
            const y = canvas.height / 2 + random.int(-1, 1);
            for (let i = 0; i < length; i++) {
                canvas.set(canvas.width / 2 + side * (reach * 0.8 + i), y - Math.round(i * i * 0.2), i ? RUSTY[2] : RUSTY[1]);
            }
        }
    }
}
function drawBrick(variant: number, frame: number): IndexedCanvas {
    const tones = variant === 2 ? CONCRETE : BRICK;
    const canvas = new IndexedCanvas([5, 4, 3][frame], [3, 4, 3][frame]);
    canvas.rect(0, 0, canvas.width, canvas.height, tones[2]);
    canvas.rect(0, 0, canvas.width, 1, tones[3]);
    canvas.rect(0, canvas.height - 1, canvas.width, 1, tones[0]);
    canvas.rect(canvas.width - 1, 1, 1, canvas.height - 1, tones[1]);
    return canvas;
}
function drawBeam(variant: number, random: VfxRandom): IndexedCanvas {
    const canvas = new IndexedCanvas(21, 10);
    const bend = variant ? random.int(9, 13) : 99;
    const tones = variant === 1 ? RUSTY : IRON;
    for (let x = 0; x < canvas.width - variant * 3; x++) {
        const drop = Math.max(0, Math.round((x - bend) * 0.7));
        canvas.set(x, 2 + drop, tones[3]);
        canvas.set(x, 3 + drop, tones[2]);
        canvas.set(x, 4 + drop, x % 4 === 1 ? tones[0] : tones[1]);
        canvas.set(x, 5 + drop, tones[2]);
        canvas.set(x, 6 + drop, tones[0]);
    }
    return canvas;
}
function drawPlank(variant: number, random: VfxRandom): IndexedCanvas {
    const canvas = new IndexedCanvas(random.int(10, 15), 4);
    const tones = variant === 3 ? CHARRED : WOOD;
    canvas.map((x, y) => {
        const splinter = x < 2 ? (y + variant) % 2 : x > canvas.width - 3 ? (y + variant + 1) % 2 : 1;
        return !splinter ? 0 : y === 0 ? tones[3] : y === 3 ? tones[0] : (x + y * 3) % 7 === 0 ? tones[1] : tones[2];
    });
    return canvas;
}
function drawGlass(canvas: IndexedCanvas, frame: number, variant: number): void {
    const size = 2 + (variant % 2);
    if (frame === 3) {
        canvas.line(1, 2, 1 + size, 2, blue[4]);
        return;
    }
    for (let i = 0; i < size; i++) {
        canvas.line(1, 1 + i, 1 + (frame === 1 ? i : size - 1 - i), 1 + i, i ? blue[4] : blue[5]);
    }
    if (frame === 0) {
        canvas.set(1, 1, snow[4]);
    }
}
function drawHeap(canvas: IndexedCanvas, fabric: Fabric, random: VfxRandom): void {
    const noise = createNoise(random);
    const outline = lumpyOutline(random, 0.16, 5);
    const centerX = canvas.width / 2;
    const centerY = canvas.height * 0.62;
    const reachX = canvas.width / 2 - 3;
    const reachY = canvas.height * 0.34;
    // Crushed material fills the gaps between the lumps.
    canvas.map((x, y) => {
        const dx = (x + 0.5 - centerX) / reachX;
        const dy = (y + 0.5 - centerY) / reachY;
        const distance = Math.hypot(dx, dy) / outline(Math.atan2(dy, dx));
        const grain = noise(x * 0.4, y * 0.55);
        return distance > 1 || (distance > 0.72 && grain < 0.5) ? 0 : grain > 0.66 ? smoke[3] : grain > 0.4 ? smoke[2] : smoke[1];
    });
    const main = { concrete: CONCRETE, steel: IRON, wood: WOOD }[fabric];
    const lumps = Array.from({ length: 30 }, (_, i) => {
        const angle = i * 2.4 + random.spread(0.5);
        const distance = Math.sqrt((i + 0.5) / 30);
        return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, size: random.range(6, 10) * (1.15 - distance * 0.72) };
    }).sort((a, b) => a.y - b.y);
    lumps.forEach(({ x, y, size }, i) => {
        const mound = (1 - Math.min(1, Math.hypot(x, y))) * 9;
        const px = Math.round(centerX + x * (reachX - 4));
        const py = Math.round(centerY + y * (reachY - 2) - mound);
        const width = Math.max(3, Math.round(size));
        const tones = i % 11 === 5 ? CHARRED : fabric === "concrete" && i % 6 === 1 ? BRICK : i % 5 === 3 ? CONCRETE : main;
        drawLump(canvas, px - Math.floor(width / 2), py - 2, width, Math.max(3, Math.round(width * 0.62)), tones, random);
        if (i % 10 === 4) {
            const piece = fabric === "wood" ? drawPlank(i % 4, random) : drawBeam(i % 3, random);
            piece.rotate(random.sign() * random.range(0.25, 0.8));
            canvas.paint((cx, cy) => piece.get(cx - px + 9, cy - py + 4));
        }
    });
    for (let i = 0; i < 3; i++) {
        const x = Math.round(centerX + random.spread(15));
        const y = Math.round(centerY - random.range(2, 7));
        canvas.line(x, y, x + random.spread(3), y - random.int(3, 5), random.chance(0.6) ? earth[2] : steel[0]);
    }
    canvas.map((x, y, current) => current && !canvas.get(x, y + 1) ? ink[1] : current);
}
