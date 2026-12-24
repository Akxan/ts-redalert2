import type { IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import type { VfxRandom } from "../core/VfxRandom";
/** Widths of the waves around small, middle and large things that swim. */
const LAPS = [10, 18, 32];
const FLAME_FRAMES = 6;
export interface SeaArt {
    /** Water that laps against something: a dark line and light crests, for the row "sea". */
    laps: readonly SpriteRef[];
    /** Low flames of all sizes, for the row "fire". */
    flame: SpriteRef;
}
export function defineSeaArt(bank: SpriteBank): SeaArt {
    return {
        laps: LAPS.map((width) => bank.define(`sea.lap${width}`, { width: width + 6, height: Math.ceil(width / 2) + 6, frames: 4 }, drawLap)),
        flame: bank.define("sea.flame", { width: 13, height: 15, frames: FLAME_FRAMES, variants: 5, lift: 5 }, drawFlame),
    };
}
/** Short flat dashes along the lower edge of what swims there. They come and go. */
function drawLap(canvas: IndexedCanvas, frame: number): void {
    const { width, height } = canvas;
    const middle = Math.floor(width / 2);
    const row = Math.floor(height / 2);
    const half = Math.floor(width / 2) - 3;
    canvas.rect(middle - half + 2, row + 1, half * 2 - 4, 1, 2);
    canvas.rect(middle - half + 4, row + 2, Math.max(0, half * 2 - 8), 1, 1);
    const side = frame & 1 ? 1 : -1;
    const out = frame >> 1;
    canvas.rect(side < 0 ? middle - half - out : middle + half - 2 + out, row + 1, 3, 1, out ? 5 : 6);
    canvas.rect(side < 0 ? middle + 1 : middle - 3, row + 2 + (half > 6 ? 1 : 0), half > 4 ? 4 : 2, 1, out ? 4 : 5);
}
/** One or two tongues above a glowing foot. */
function drawFlame(canvas: IndexedCanvas, frame: number, variant: number, random: VfxRandom): void {
    const { width, height } = canvas;
    const base = height - 3;
    const middle = width / 2;
    const tall = [5, 7, 9, 11, 8][variant];
    const beat = (frame / FLAME_FRAMES) * Math.PI * 2;
    const phase = random.next() * 6;
    const tongues = variant === 4 ? [-2.2, 2.4] : [0];
    canvas.map((x, y) => {
        const up = (base - y) / tall;
        if (up < -0.2) {
            return 0;
        }
        let heat = 0;
        tongues.forEach((offset, i) => {
            const reach = 0.78 + 0.22 * Math.sin(beat + phase + i * 2.4);
            const share = Math.max(0, up) / reach;
            const sway = Math.sin(beat + up * 3.2 + phase + i) * 1.5 * up;
            const half = (1.4 + tall * 0.2) * (1 - share * share) * (up < 0.12 ? 1.15 : 1);
            const across = Math.abs(x + 0.5 - middle - offset - sway) / Math.max(0.01, half);
            if (share < 1 && across < 1) {
                heat = Math.max(heat, 8.4 - share * 4.6 - across * 2.4);
            }
        });
        return heat > 0 ? Math.max(2, Math.min(8, Math.round(heat))) : 0;
    });
}
