import { createNoise, IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
import { drawStump, STUMP_LIFT, STUMP_SIZE } from "../../wreck/sprites/stump";
const { ink, smoke, earth, olive } = INK;
/** What a fire leaves behind. All but the glowing spots use the palette row "master". */
export interface RemainsSprites {
    /** Black trunk with a splintered top. */
    stump: SpriteRef;
    /** Pieces of burnt branches, frames turn them towards the viewer. */
    charcoal: SpriteRef;
    /** Seen from above. */
    ash: SpriteRef;
    /** A patch of burnt grass, seen from above. */
    burnt: SpriteRef;
    /** First green that comes back. */
    shoot: SpriteRef;
    /** Two or three glowing pixels. The tones 1 to 8 are for a palette row like "ember". */
    glow: SpriteRef;
}
export function defineRemainsSprites(bank: SpriteBank): RemainsSprites {
    return {
        stump: bank.define("fire.stump", { ...STUMP_SIZE, variants: 4, lift: STUMP_LIFT }, (canvas, _frame, variant, random) =>
            drawStump(canvas, variant, random, [ink[0], smoke[0], smoke[2], smoke[4]], [earth[0], earth[1], earth[2], earth[3]])),
        charcoal: bank.define("fire.charcoal", { width: 17, height: 9, frames: 3, variants: 4 }, (canvas, frame, _variant, random) => drawCharcoal(canvas, [1, 0.7, 0.4][frame], random)),
        ash: bank.define("fire.ash", { width: 30, height: 30, variants: 3 }, (canvas, _frame, _variant, random) => drawAsh(canvas, random)),
        burnt: bank.define("fire.burnt", { width: 26, height: 26, variants: 6 }, (canvas, _frame, _variant, random) => drawBurnt(canvas, random)),
        shoot: bank.define("fire.shoot", { width: 7, height: 5, variants: 6, lift: 2 }, (canvas, _frame, _variant, random) => drawShoot(canvas, random)),
        glow: bank.define("fire.glow", { width: 5, height: 3, frames: 5, variants: 4 }, (canvas, frame, variant) => drawGlow(canvas, frame, variant)),
    };
}
function drawCharcoal(canvas: IndexedCanvas, share: number, random: VfxRandom): void {
    const length = Math.max(3, Math.round(random.int(9, 15) * share));
    const left = Math.floor((canvas.width - length) / 2);
    const bend = random.spread(1.4);
    const thick = random.int(2, 3);
    for (let x = 0; x < length; x++) {
        const y = 4 + Math.round(Math.sin((x / length) * Math.PI) * bend);
        for (let row = 0; row < thick; row++) {
            const crack = (x + row * 2) % 5 === 0;
            canvas.set(left + x, y + row, row === 0 ? (crack ? smoke[4] : smoke[3]) : crack ? smoke[2] : row === thick - 1 ? ink[0] : ink[1]);
        }
    }
    if (share > 0.6) {
        canvas.line(left + length * 0.6, 4, left + length * 0.6 + 2, 1, smoke[1]);
    }
}
/** Streaks of grey that the wind has pulled apart, for the top of burnt ground. */
function drawAsh(canvas: IndexedCanvas, random: VfxRandom): void {
    const noise = createNoise(random);
    const center = canvas.width / 2;
    canvas.map((x, y) => {
        const away = Math.hypot(x + 0.5 - center, y + 0.5 - center) / center;
        const streak = noise((x + y) * 0.13, (x - y) * 0.42) * 0.65 + noise(x * 0.7 + 50, y * 0.7) * 0.35 - away * 0.42;
        return away > 1 || streak < 0.2 ? 0 : streak > 0.52 ? smoke[4] : streak > 0.4 ? smoke[3] : smoke[2];
    });
}
/** Black in the middle, singed brown and ragged at the edge. */
function drawBurnt(canvas: IndexedCanvas, random: VfxRandom): void {
    const noise = createNoise(random);
    const center = canvas.width / 2;
    canvas.map((x, y) => {
        const away = Math.hypot(x + 0.5 - center, y + 0.5 - center) / center + (noise(x * 0.24, y * 0.24) - 0.5) * 0.85;
        const grain = noise(x * 0.85 + 70, y * 0.85);
        return away > 0.84 ? 0
            : away > 0.7 ? (grain > 0.45 ? (grain > 0.62 ? earth[1] : earth[0]) : 0)
                : grain > 0.8 ? smoke[2] : grain > 0.62 ? earth[0] : grain > 0.36 ? smoke[0] : ink[1];
    });
}
function drawShoot(canvas: IndexedCanvas, random: VfxRandom): void {
    for (let i = random.int(2, 3); i >= 0; i--) {
        const x = 3 + random.spread(2.2);
        canvas.line(x, 4, x + random.spread(1.6), 4 - random.int(1, 3), random.pick([olive[3], olive[4], olive[5]]));
    }
}
const GLOW_TONES = [8, 7, 6, 4, 2];
function drawGlow(canvas: IndexedCanvas, frame: number, variant: number): void {
    const tone = GLOW_TONES[frame];
    canvas.set(2, 1, tone);
    if (frame < 4) {
        canvas.set(variant % 2 ? 3 : 1, 1, Math.max(1, tone - 1));
    }
    if (variant > 1 && frame < 3) {
        canvas.set(2, variant === 2 ? 0 : 2, Math.max(1, tone - 2));
    }
}
