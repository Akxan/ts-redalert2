import type { IndexedCanvas } from "../../core/IndexedCanvas";
import type { VfxRandom } from "../../core/VfxRandom";
import type { Tones } from "./drawing";
/** Size of the canvas for a stump. Its foot is `STUMP_LIFT` pixels below the middle. */
export const STUMP_SIZE = { width: 19, height: 21 } as const;
export const STUMP_LIFT = 8;
/**
 * What stands when a trunk has broken: one side is longer than the other and splinters stick out.
 * @param wood Tones of the inside, which shows at the top
 */
export function drawStump(canvas: IndexedCanvas, variant: number, random: VfxRandom, bark: Tones, wood: Tones): void {
    const width = 7 + (variant % 3);
    const left = Math.floor((canvas.width - width) / 2);
    const bottom = canvas.height - 3;
    const isRightLonger = variant % 2 === 1;
    for (let x = 0; x < width; x++) {
        const top = 5 + Math.round((isRightLonger ? width - 1 - x : x) * 0.9) + (x % 2 ? random.int(0, 3) : -random.int(0, 3));
        const depth = random.int(2, 4);
        for (let y = top; y <= bottom; y++) {
            const isCracked = (x * 3 + Math.floor(y / 2) * 5) % 7 === 0;
            const shade = x < 2 ? 3 : x === width - 1 ? 0 : x > width / 2 ? 1 : 2;
            canvas.set(left + x, y, y - top < depth ? wood[y === top ? 3 : x < width / 2 ? 2 : 1] : bark[isCracked ? 0 : shade]);
        }
    }
    // Roots.
    canvas.line(left - 2, bottom + 1, left + 1, bottom, bark[2]);
    canvas.line(left + width - 2, bottom, left + width + 1, bottom + 1, bark[0]);
    canvas.line(left + 1, bottom + 1, left + width - 3, bottom + 1, bark[0]);
    canvas.set(left + 2, bottom + 2, bark[1]);
}
