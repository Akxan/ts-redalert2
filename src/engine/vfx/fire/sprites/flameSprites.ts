import { createNoise, type IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import type { VfxRandom } from "../../core/VfxRandom";
/** Drawn with the tones of the palette row "fire": 3 red, 4 and 5 orange, 6 amber, 7 yellow, 8 white. */
export interface FlameSprites {
    /** Tongues on a tree, small to large, for loops. */
    tree: readonly SpriteRef[];
    /** Licks along a line of burning grass, small to large, for loops. */
    grass: readonly SpriteRef[];
    /** A handful of leaves that goes up in flames. */
    ball: SpriteRef;
    /** A single leaf that turns over, also for the palette rows "ember" and of smoke. */
    leaf: SpriteRef;
}
export const FLAME_FRAMES = 8;
interface Tongue {
    x: number;
    reach: number;
    height: number;
    /** Pixels between its foot and the lower edge. */
    foot: number;
    phase: number;
    /** How often it shoots up per loop. */
    beat: number;
}
export function defineFlameSprites(bank: SpriteBank): FlameSprites {
    const flame = (name: string, width: number, height: number, variants: number, tongues: number) => bank.define("fire." + name,
        { width, height, frames: FLAME_FRAMES, variants, lift: Math.floor(height / 2) - 1 },
        (canvas, frame, _variant, random) => drawFlame(canvas, frame, random, tongues));
    return {
        tree: [flame("flameSmall", 11, 15, 3, 2), flame("flameMiddle", 19, 25, 3, 3), flame("flameLarge", 29, 37, 3, 5)],
        grass: [flame("lickSmall", 7, 6, 3, 2), flame("lickMiddle", 10, 10, 3, 2), flame("lickLarge", 13, 15, 3, 3)],
        ball: bank.define("fire.ball", { width: 30, height: 30, frames: 9, variants: 3 }, (canvas, frame, _variant, random) => drawBall(canvas, frame, random)),
        leaf: bank.define("fire.leaf", { width: 4, height: 3, frames: 4, variants: 2 }, drawLeaf),
    };
}
/** Several tongues that shoot up one after another, white at the bottom, with bits torn off their tips. */
function drawFlame(canvas: IndexedCanvas, frame: number, random: VfxRandom, count: number): void {
    const { width, height } = canvas;
    const noise = createNoise(random);
    const time = frame / FLAME_FRAMES;
    const tongues: Tongue[] = Array.from({ length: count }, (_, i) => {
        const side = count > 1 ? (i / (count - 1)) * 2 - 1 : 0;
        return {
            x: width / 2 + side * width * 0.24 + random.spread(width * 0.04), reach: width * random.range(0.19, 0.26),
            height: height * random.range(0.68, 0.98) * (1 - 0.34 * Math.abs(side)), foot: height * 0.12 * Math.abs(side),
            phase: random.next(), beat: random.int(1, 2),
        };
    });
    // Scrolls upwards and meets itself again at the end of the loop.
    const grain = (x: number, y: number) => {
        const at = (step: number) => noise(x * 0.36 + 7, y * 0.3 + step * 8);
        return at(time) * (1 - time) + at(time - 1) * time - 0.5;
    };
    canvas.map((x, y) => {
        const rough = grain(x, y);
        let heat = 0;
        for (const { x: center, reach, height: tall, foot, phase, beat } of tongues) {
            const wave = (time * beat + phase) * Math.PI * 2;
            const rise = (height - y - 0.5 - foot) / (tall * (0.82 + 0.18 * Math.sin(wave)));
            if (rise < 0) {
                continue;
            }
            const sway = Math.sin(wave - rise * 3.4) * reach * 0.7 * rise;
            const half = reach * (rise < 0.24 ? 0.5 + Math.sqrt(rise / 0.24) * 0.66 : 1.16 * Math.pow(Math.max(0.02, 1.08 - rise), 0.7));
            const side = Math.abs(x + 0.5 - center - sway) / Math.max(0.5, half);
            // The tips are torn by the draught, the bottom burns quietly.
            heat = Math.max(heat, side > 1.2 ? 0 : 1.2 - side * side * 0.6 - rise * 0.72 + rough * (0.35 + rise * 1.5));
        }
        return heat < 0.2 ? 0 : heat < 0.36 ? 3 : heat < 0.54 ? 4 : heat < 0.68 ? 5 : heat < 0.86 ? 6 : heat < 1.04 ? 7 : 8;
    });
}
const BALL_RADIUS = [0.42, 0.7, 0.88, 0.98, 1, 0.98, 0.95, 0.9, 0.84];
const BALL_HEAT = [9, 8.6, 7.8, 6.8, 5.9, 5, 4.1, 3.1, 2.2];
const BALL_HOLES = [0, 0, 0, 0.1, 0.22, 0.34, 0.46, 0.58, 0.7];
/** Flares up white, tears open and goes out in dark lumps. */
function drawBall(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const center = canvas.width / 2;
    const radius = (center - 0.5) * BALL_RADIUS[frame];
    const lumps = Array.from({ length: 7 }, (_, i) => {
        const angle = (i / 7) * Math.PI * 2 + random.spread(0.4);
        const away = random.range(0.4, 0.62);
        return { x: Math.cos(angle) * away, y: Math.sin(angle) * away, reach: random.range(0.34, 0.5), heat: random.spread(1.1) };
    });
    lumps.push({ x: 0, y: 0, reach: 0.66, heat: 0.6 });
    canvas.map((x, y) => {
        const px = (x + 0.5 - center) / radius;
        const py = (y + 0.5 - center) / radius;
        let inside = -1;
        let warmth = 0;
        for (const { x: lx, y: ly, reach, heat } of lumps) {
            const depth = 1 - Math.hypot(px - lx, py - ly) / reach;
            if (depth > inside) {
                inside = depth;
                warmth = heat;
            }
        }
        const grain = noise(x * 0.42 + frame * 0.2, y * 0.42 + frame * 0.6);
        if (inside < 0 || grain < BALL_HOLES[frame]) {
            return 0;
        }
        const heat = BALL_HEAT[frame] + warmth + inside * 1.7 - Math.hypot(px, py) * 1.8 + py * 0.9 + (grain - 0.5) * 2.2;
        return Math.min(8, Math.max(1, Math.round(heat)));
    });
}
function drawLeaf(canvas: IndexedCanvas, frame: number, variant: number): void {
    const length = [3, 2, 1, 2][frame] + variant;
    canvas.rect(0, 1, Math.min(4, length), 1, frame === 1 ? 7 : 5);
    canvas.set(variant ? 1 : 0, frame < 2 ? 0 : 2, frame % 2 ? 4 : 6);
}
