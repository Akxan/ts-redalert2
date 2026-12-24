import { createNoise, type IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { TONES } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
/** Snow that the wind has piled up, for the palette row "snow". */
export interface SnowSprites {
    /** A few columns of a cornice, from thin to thick. The pivot is on the edge of the roof. */
    lump: SpriteRef;
    /**
     * A drift against a wall, from flat to high. The first variants lean against walls that face left, the others against
     * walls that face right. The pivot is at the foot of the wall.
     */
    drift: SpriteRef;
    /** A drift around a trunk or a post, with its tail to the right. The pivot is the post. */
    mound: SpriteRef;
}
export const LUMP_SIZES = 6;
export const DRIFT_SIZES = 6;
export const DRIFT_VARIANTS = 4;
/** Height of a surface in pixels, `right` and `down` are pixels on the ground as it lies on the screen. */
type HeightAt = (right: number, down: number) => number;
const DRIFT = { width: 72, height: 52, centerY: 28 };
const MOUND = { width: 42, height: 30, centerY: 18 };
/** Half the length of a drift along its wall. */
const HALF_LENGTH = 24;
export function defineSnowSprites(bank: SpriteBank): SnowSprites {
    return {
        lump: bank.define("outdoors.lump", { width: 8, height: 19, frames: LUMP_SIZES, variants: 5 },
            (canvas, frame, _variant, random) => drawLump(canvas, (frame + 1) / LUMP_SIZES, random)),
        drift: bank.define("outdoors.drift", { width: DRIFT.width, height: DRIFT.height, frames: DRIFT_SIZES, variants: DRIFT_VARIANTS * 2, lift: DRIFT.centerY - DRIFT.height / 2 },
            (canvas, frame, variant, random) => drawSurface(canvas, DRIFT.centerY, driftHeight((frame + 1) / DRIFT_SIZES, variant < DRIFT_VARIANTS ? -1 : 1, random), random)),
        mound: bank.define("outdoors.mound", { width: MOUND.width, height: MOUND.height, frames: DRIFT_SIZES, variants: DRIFT_VARIANTS, lift: MOUND.centerY - MOUND.height / 2 },
            (canvas, frame, _variant, random) => drawSurface(canvas, MOUND.centerY, moundHeight((frame + 1) / DRIFT_SIZES, random), random)),
    };
}
/** Bright on top, blue in the shadow below. */
function drawLump(canvas: IndexedCanvas, size: number, random: VfxRandom): void {
    const middle = canvas.height / 2;
    const over = 1 + size * 2.4, below = size * 6.5;
    const lean = random.spread(0.8), width = 2.6 + size * 1.1;
    canvas.map((x, y) => {
        const right = (x + 0.5 - canvas.width / 2 - lean * size) / width;
        const down = y + 0.5 - middle;
        const round = Math.sqrt(Math.max(0, 1 - right * right));
        if (Math.abs(right) >= 1 || down < -over * (0.6 + 0.4 * round) || down > below * round) {
            return 0;
        }
        const share = (down + over) / (over + below);
        return share < 0.38 ? 8 : share < 0.6 ? 7 : share < 0.8 ? 5 : 3;
    });
}
/** @param side -1: the wall runs down to the right and faces left, 1: the other one */
function driftHeight(size: number, side: number, random: VfxRandom): HeightAt {
    const noise = createNoise(random);
    const height = 2 + size * 8.5, reach = 5 + size * 11, crest = random.spread(0.4);
    return (right, down) => {
        const out = side < 0 ? down - right / 2 : down + right / 2;
        const along = (side < 0 ? down + right / 2 : right / 2 - down) / HALF_LENGTH;
        if (out < 0 || Math.abs(along) >= 1) {
            return 0;
        }
        const way = along < crest ? (along + 1) / (crest + 1) : (1 - along) / (1 - crest);
        const line = way * way * (3 - 2 * way) * (0.8 + 0.4 * noise(along * 3 + 9, 3));
        const depth = out / (reach * (0.35 + 0.75 * line));
        return depth >= 1 ? 0 : height * line * (1 - depth) ** 1.6 + (noise(right * 0.3, down * 0.5) - 0.5) * 1.2 * line;
    };
}
/** Steep where the wind comes from, with a long flat tail behind the post. */
function moundHeight(size: number, random: VfxRandom): HeightAt {
    const noise = createNoise(random);
    const front = 5 + size * 5, tail = 8 + size * 11, height = 1.8 + size * 6.5;
    return (right, down) => {
        const along = (right + 2) / (right < -2 ? front : tail), across = down / (2.2 + size * 3.2);
        const distance = Math.hypot(along, across);
        return distance >= 1 ? 0 : height * (1 - distance * distance) * (0.75 + 0.5 * noise(right * 0.25, down * 0.4));
    };
}
/** From the back to the front, so that what is nearer covers what lies behind it. The light comes from the left. */
function drawSurface(canvas: IndexedCanvas, centerY: number, heightAt: HeightAt, random: VfxRandom): void {
    const noise = createNoise(random);
    for (let x = 0; x < canvas.width; x++) {
        const right = x + 0.5 - canvas.width / 2;
        let last = canvas.height;
        for (let down = -centerY; down < canvas.height - centerY; down += 0.5) {
            const height = heightAt(right, down);
            // The rim runs out in single pixels.
            if (height < 0.6 || (height < 1.3 && (x + Math.floor(down * 2)) % 2)) {
                continue;
            }
            const toRight = (heightAt(right + 1.5, down) - heightAt(right - 1.5, down)) / 3;
            const toFront = heightAt(right, down) - heightAt(right, down + 1);
            const light = 6.2 + Math.max(-2.4, Math.min(1.7, toRight * 3.6)) - Math.max(-0.8, Math.min(1.8, toFront * 0.9)) + (noise(x * 0.7, down * 1.3) - 0.5) * 1.3;
            const y = Math.round(centerY + down - height);
            // A steep slope covers several rows at once.
            for (let row = Math.min(y, last + 1); row <= y; row++) {
                canvas.set(x, row, Math.min(TONES, Math.max(3, Math.round(light))));
            }
            last = y;
        }
    }
}
