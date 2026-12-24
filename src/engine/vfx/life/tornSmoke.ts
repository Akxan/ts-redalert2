import { createNoise, ditherTone } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import { TONES } from "../core/VfxPalette";
/** Wind that begins to tear smoke off at the chimney, and wind that leaves nothing of it above. 0 to 1, see `WeatherState.gale` */
const TEARING = [0.06, 0.34] as const;
/** @returns 0 to 1, how much of the smoke that rises from a chimney has to make way for smoke that lies flat */
export function getTorn(gale: number): number {
    return Math.min(1, Math.max(0, (gale - TEARING[0]) / (TEARING[1] - TEARING[0])));
}
/** Shreds of smoke that the wind pulls long, for all rows with tones. It flies to the right. */
export function defineTornSmoke(bank: SpriteBank): SpriteRef {
    const frames = 7;
    return bank.define("lifeTornSmoke", { width: 46, height: 20, frames, variants: 4 }, (canvas, frame, _variant, random) => {
        const age = frame / (frames - 1), size = Math.pow(age, 0.7), noise = createNoise(random), start = random.range(0, 6);
        const halfX = 6 + 16 * size, halfY = 2.8 + 5.4 * size;
        canvas.map((x, y) => {
            const across = (x + 0.5 - canvas.width / 2) / halfX;
            const down = (y + 0.5 - canvas.height / 2) / halfY + Math.sin(x * 0.27 + start) * 0.3 * age;
            const body = 1 - across * across - down * down;
            const strands = noise(x * 0.14, y * 0.6) * 0.7 + noise(x * 0.6 + 40, y * 0.9) * 0.3;
            return body > 0 && strands > (1 - body) * 0.6 + age * 0.34 ? ditherTone(4.2 + strands * 2 - down * 2.3, TONES, x, y) : 0;
        });
    });
}
