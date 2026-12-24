import type { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
const { ink, steel, earth, snow, olive, blue, red } = INK;
/** Cloth that is tied to something, for the palette row "master". Every variant comes once for each `ClothForce`. */
export interface ClothSprites {
    /** A tarpaulin over a hole in a roof. */
    tarp: SpriteRef;
    /** The loose end of a strap. The pivot is where it is tied, it streams to the right. */
    strap: SpriteRef;
}
export enum ClothForce {
    Calm = 0,
    Windy = 1,
    Stormy = 2
}
export const CLOTH_FRAMES = 8;
const FORCES = 3;
type Tones = readonly number[];
const TARPS: readonly Tones[] = [
    [olive[0], olive[1], olive[2], olive[3], olive[4]],
    [blue[0], blue[1], blue[2], blue[3], blue[4]],
    [ink[2], steel[0], steel[1], steel[2], snow[3]],
];
const STRAPS: readonly Tones[] = [[earth[1], earth[3], earth[5]], [red[1], red[3], red[4]]];
export function defineClothSprites(bank: SpriteBank): ClothSprites {
    return {
        tarp: bank.define("outdoors.tarp", { width: 34, height: 25, frames: CLOTH_FRAMES, variants: TARPS.length * FORCES }, (canvas, frame, variant, random) =>
            drawTarp(canvas, frame / CLOTH_FRAMES, [0.12, 0.6, 1.15][variant % FORCES], TARPS[Math.floor(variant / FORCES)], random)),
        strap: bank.define("outdoors.strap", { width: 27, height: 21, frames: CLOTH_FRAMES, variants: STRAPS.length * FORCES }, (canvas, frame, variant) =>
            drawStrap(canvas, frame / CLOTH_FRAMES, variant % FORCES, STRAPS[Math.floor(variant / FORCES)])),
    };
}
/** @returns The variant of a cloth in a wind of 0 to 1. */
export function getClothVariant(kind: number, gale: number): number {
    return kind * FORCES + (gale < 0.08 ? ClothForce.Calm : gale < 0.5 ? ClothForce.Windy : ClothForce.Stormy);
}
/** It lies on the roof, held by ropes at its corners. The wind lifts it in the middle and at the lower edge. */
function drawTarp(canvas: IndexedCanvas, phase: number, force: number, tones: Tones, random: VfxRandom): void {
    const turn = phase * Math.PI * 2, start = random.range(0, 6);
    const half = 12, centerX = canvas.width / 2, centerY = canvas.height / 2 + 3;
    const heightAt = (along: number, across: number) => force * 4.2 * (1 - along * along) * (0.6 + 0.5 * across) *
        (0.75 + 0.6 * Math.sin(turn + along * 2.4 + start) + 0.3 * Math.sin(turn * 2 - along * 5));
    for (let across = -1; across <= 1; across += 0.05) {
        for (let along = -1; along <= 1; along += 0.035) {
            const rise = heightAt(along, across);
            const x = centerX + (along - across) * half * 0.62, y = centerY + (along + across) * half * 0.31 - rise;
            // Folds of the cloth itself, then the light on what the wind does to it.
            const slope = heightAt(along + 0.12, across) - rise + 0.12 * Math.sin(along * 7 + across * 3 + start);
            const isRim = Math.abs(along) > 0.95 || Math.abs(across) > 0.94;
            canvas.set(x, y, tones[Math.min(4, Math.max(isRim ? 0 : 1, Math.round((isRim ? 1 : 2.6) - slope * 2.6)))]);
        }
    }
    for (const [along, across] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const x = centerX + (along - across) * half * 0.62, y = centerY + (along + across) * half * 0.31;
        canvas.line(x, y, x + Math.sign(along - across) * 2, y + (along + across > 0 ? 1 : 0), ink[0]);
    }
}
function drawStrap(canvas: IndexedCanvas, phase: number, force: ClothForce, [dark, middle, light]: Tones): void {
    const length = 12, turn = phase * Math.PI * 2;
    // From hanging straight down to streaming away.
    const angle = [1.5, 0.75, 0.12][force], beat = [0.05, 0.4, 0.62][force];
    let x = canvas.width / 2, y = canvas.height / 2;
    for (let i = 0; i < length * 2; i++) {
        const along = i / (length * 2), bend = angle + beat * Math.sin(along * 6.5 - turn) * (0.3 + along);
        x += Math.cos(bend) * 0.5;
        y += Math.sin(bend) * 0.5;
        const slope = Math.cos(along * 6.5 - turn);
        canvas.set(x, y, slope > 0.3 && force ? light : middle);
        canvas.set(x, y + 1, dark);
    }
}
