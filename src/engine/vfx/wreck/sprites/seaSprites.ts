import { createNoise, IndexedCanvas, lumpyOutline } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { Family, type VfxPalette } from "../../core/VfxPalette";
import { VfxRandom } from "../../core/VfxRandom";
const FOAM_FRAMES = 8;
const FIZZ_FRAMES = 6;
const JET_FRAMES = 14;
const DOME_FRAMES = 11;
/** Colours of dark water, from its shadow to foam. */
const SEA_TONES = [0x082a3c, 0x0f3b52, 0x1a5064, 0x35717f, 0x478290, 0x5c93a0, 0x9cc4c9, 0xe4f1ea];
/** What is seen where a ship went down. */
export interface SeaSprites {
    /** Froth on the water that spreads and breaks up, in tones for the row "water". */
    foam: SpriteRef;
    /** A small patch of it, as along the side of a ship. */
    fizz: SpriteRef;
    /** Rises, swells and bursts, for the row "water". */
    bubble: SpriteRef;
    /** Water that an explosion below the keel throws higher than a ship is long. */
    jet: SpriteRef;
    /** The surface bulges and breaks above an explosion in the depth. For the row "sea", see `getSeaRow`. */
    dome: SpriteRef;
}
export function defineSeaSprites(bank: SpriteBank): SeaSprites {
    return {
        foam: bank.define("wreck.foam", { width: 48, height: 24, frames: FOAM_FRAMES, variants: 3 },
            (canvas, frame, _variant, random) => drawFoam(canvas, frame / (FOAM_FRAMES - 1), random)),
        fizz: bank.define("wreck.fizz", { width: 17, height: 8, frames: FIZZ_FRAMES, variants: 4 },
            (canvas, frame, _variant, random) => drawFoam(canvas, frame / (FIZZ_FRAMES - 1), random)),
        bubble: bank.define("wreck.bubble", { width: 7, height: 7, frames: 5, variants: 2 }, drawBubble),
        jet: bank.define("wreck.jet", { width: 72, height: 128, frames: JET_FRAMES, lift: 50 },
            (canvas, frame, _variant, random) => drawJet(canvas, frame / (JET_FRAMES - 1), random)),
        dome: bank.define("wreck.dome", { width: 90, height: 60, frames: DOME_FRAMES, lift: 8 },
            (canvas, frame, _variant, random) => drawDome(canvas, frame / (DOME_FRAMES - 1), random)),
    };
}
/** Row for water that is not white. */
export function getSeaRow(palette: VfxPalette): number {
    return palette.addRamp("sea", SEA_TONES, Family.Water) ?? palette.row("water");
}
/** Clumps of froth. Its holes grow until it is gone. */
function drawFoam(canvas: IndexedCanvas, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const outline = lumpyOutline(random, 0.16, 6);
    const reach = 0.5 + 0.5 * Math.sqrt(age);
    canvas.map((x, y) => {
        const dx = ((x + 0.5) / canvas.width) * 2 - 1;
        const dy = ((y + 0.5) / canvas.height) * 2 - 1;
        const distance = Math.hypot(dx, dy) / (reach * outline(Math.atan2(dy, dx)));
        const clump = noise(x * 0.34 + 7, y * 0.62) - 0.34 - age * 0.38 - Math.max(0, distance - 0.55) * 0.5;
        return distance > 1 || clump < 0 ? 0 : clump > 0.2 ? 8 : clump > 0.07 ? 7 : 6;
    });
}
function drawBubble(canvas: IndexedCanvas, frame: number, variant: number): void {
    const size = [1, 2, 3, 4, 5][frame] - variant * (frame > 1 ? 1 : 0);
    if (frame === 4) {
        for (const [x, y] of [[1, 2], [5, 2], [3, 0], [0, 4], [6, 4]]) {
            canvas.set(x, y, 7);
        }
        return;
    }
    canvas.ellipse(3.5, 3.5, size / 2 + 0.3, size / 2 + 0.3, 5);
    canvas.set(3 - Math.floor(size / 3), 3 - Math.floor(size / 3), 8);
}
/** Several plumes that shoot up, fan out and come down as curtains. */
function drawJet(canvas: IndexedCanvas, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const base = canvas.height - 14;
    const middle = canvas.width / 2;
    const plumes = [-1, -0.55, -0.12, 0.2, 0.62, 0.95].map((lean, i) => ({
        lean: lean + random.spread(0.12), tall: [0.5, 0.78, 1, 0.88, 0.7, 0.42][i] * random.range(0.92, 1), thick: random.range(0.8, 1.2),
    }));
    const rise = 1 - Math.pow(1 - Math.min(1, (age + 0.05) / 0.36), 2.4);
    const fall = Math.max(0, (age - 0.36) / 0.64);
    canvas.map((x, y) => {
        const up = (base - y) / (base - 4);
        // The foot stands on the water, round towards the viewer.
        if (up < -0.05 * Math.sqrt(Math.max(0, 1 - Math.pow((x + 0.5 - middle) / 13, 2)))) {
            return 0;
        }
        let best = 0;
        let shade = 0;
        for (const { lean, tall, thick } of plumes) {
            const share = Math.max(0, up) / (tall * rise * (1 - 0.35 * fall * fall));
            if (share > 1) {
                continue;
            }
            const center = middle + lean * (4 + 25 * Math.pow(share, 1.6) * rise * (0.6 + 0.6 * fall));
            const half = (2.6 + 7 * Math.pow(1 - share, 4) + 3.4 * share * fall) * thick * (0.55 + 0.45 * rise) * (share > 0.8 ? Math.sqrt((1 - share) / 0.2) : 1);
            const across = (x + 0.5 - center) / half;
            const depth = 1 - Math.abs(across);
            if (depth > best) {
                best = depth;
                shade = (across + (x + 0.5 - middle) / 13) / 2;
            }
        }
        const strand = noise(x * 0.62, y * 0.1 + age * 7);
        const curtain = noise(x * 0.36 + 40, y * 0.17 - age * 9);
        // It thins out from the top, the foot of the column stands longest.
        if (best <= 0.04 || curtain < fall * (0.55 + 0.5 * up)) {
            return 0;
        }
        return Math.max(4, Math.min(8, Math.round(7 - shade * 2.2 + (strand - 0.5) * 3.2 - fall * 0.8)));
    });
    paintFroth(canvas, middle, base, 14 + 20 * Math.sqrt(age), age);
}
/** A smooth hill of water that turns white from the top, bursts and falls back. */
function drawDome(canvas: IndexedCanvas, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const middle = canvas.width / 2;
    const base = canvas.height - 22;
    const swell = Math.min(1, age / 0.42);
    const burst = Math.max(0, (age - 0.4) / 0.6);
    const wide = 12 + 26 * Math.sqrt(swell);
    const tall = 3 + 19 * swell * swell;
    canvas.map((x, y) => {
        const dx = (x + 0.5 - middle) / wide;
        const up = base - y - 0.5;
        const round = Math.sqrt(Math.max(0, 1 - dx * dx));
        if (burst > 0) {
            // Jagged fingers all along the edge, the longest in the middle.
            const finger = noise(x * 0.42 + 9, 3) * 0.75 + noise(x * 1.1, 8) * 0.25;
            const top = tall * round * (0.35 + 1.25 * finger) * (1 - 0.8 * burst * burst);
            const drop = noise(x * 0.5 + 20, y * 0.22 - age * 8);
            return up > top || up < -wide * 0.36 * round || drop < burst * (0.5 + 0.35 * Math.max(0, up / tall)) ? 0
                : Math.max(5, Math.min(8, Math.round(7.3 - dx * 1.4 + (drop - 0.5) * 2.4)));
        }
        const height = up / (up > 0 ? tall : wide * 0.36);
        if (Math.hypot(dx, height) > 1) {
            return 0;
        }
        const crack = Math.abs(noise(x * 0.17 + 30, y * 0.3) - 0.5) < 0.02 + 0.13 * swell * swell * (0.4 + Math.max(0, height));
        const light = 0.62 * height - 0.5 * dx + 0.18 * (noise(x * 0.12, y * 0.4) - 0.5);
        return crack && swell > 0.35 ? 8 : light > 0.62 ? 6 : light > 0.24 ? 5 : light > -0.2 ? 4 : 3;
    });
    paintFroth(canvas, middle, base, wide * (1.02 + 0.14 * burst), 0.15 + burst * 0.85);
}
/** A ring of froth on the water, seen from the angle of the match. */
function paintFroth(canvas: IndexedCanvas, middle: number, base: number, radius: number, age: number): void {
    const noise = createNoise(new VfxRandom(5));
    canvas.paint((x, y) => {
        const distance = Math.hypot((x + 0.5 - middle) / radius, (y + 0.5 - base) / (radius * 0.4));
        const clump = noise(x * 0.42 + 90, y * 0.7) - 0.18 - age * 0.62 - Math.abs(distance - 0.82) * 1.1;
        return distance > 1.1 || clump < 0 || (y < base && distance < 0.72) ? 0 : clump > 0.16 ? 8 : 7;
    });
}
