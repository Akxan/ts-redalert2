import { createNoise, type IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import type { VfxPalette } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
/** Six tones of smoke and two of the embers in it. */
const BLACK_SMOKE = [0x0d0c0c, 0x181615, 0x25221f, 0x35312d, 0x49443e, 0x625c53, 0xf3790f, 0xffc64a];
const GRASS_SMOKE = [0x4a4a42, 0x5c5c52, 0x6f6f64, 0x838277, 0x98978b, 0xadaca0, 0xf3790f, 0xffc64a];
const LAST_TONE = 6;
const SMOKE_FRAMES = 10;
export interface SmokeSprites {
    /** Clump with solid edges. It swells, then falls apart instead of fading. */
    clump: SpriteRef;
    /** The same, small, for thin smoke. */
    shred: SpriteRef;
    /** A torn veil that lies in the wind, for burning grass. */
    veil: SpriteRef;
}
/** Palette rows for wood that burns and for grass. If there is no room for them, the ones that look most like them. */
export function addSmokeColors(palette: VfxPalette): { black: number; pale: number } {
    return {
        black: palette.addRamp("fire.black", BLACK_SMOKE) ?? palette.row("oil"),
        pale: palette.addRamp("fire.pale", GRASS_SMOKE) ?? palette.row("smoke"),
    };
}
export function defineSmokeSprites(bank: SpriteBank): SmokeSprites {
    const smoke = (name: string, size: number, lobes: number, embers: number) => bank.define("fire." + name,
        { width: size, height: size, frames: SMOKE_FRAMES, variants: 4 },
        (canvas, frame, _variant, random) => drawClump(canvas, frame / (SMOKE_FRAMES - 1), random, lobes, embers));
    return {
        clump: smoke("clump", 40, 8, 5), shred: smoke("shred", 16, 4, 0),
        veil: bank.define("fire.veil", { width: 34, height: 18, frames: SMOKE_FRAMES, variants: 4 },
            (canvas, frame, _variant, random) => drawVeil(canvas, frame / (SMOKE_FRAMES - 1), random)),
    };
}
/** Threads of smoke with gaps between them. They stretch and get fewer. @param age 0 to 1 */
function drawVeil(canvas: IndexedCanvas, age: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const { width, height } = canvas;
    const swell = 0.45 + 0.55 * Math.min(1, age * 1.6);
    canvas.map((x, y) => {
        const px = ((x + 0.5) / width - 0.5) * 2 / swell;
        const py = ((y + 0.5) / height - 0.5) * 2 / swell;
        const thread = noise(x * 0.15 + 9, y * 0.36) * 0.62 + noise(x * 0.34 + 60, y * 0.62) * 0.38;
        const density = thread - 0.42 * (px * px + py * py) - 0.12 - age * 0.14 - Math.max(0, age - 0.45) * 0.42;
        return density > 0 && px * px + py * py < 1 ? Math.min(LAST_TONE, Math.max(1, Math.round(2.2 + density * 7 - py * 1.3))) : 0;
    });
}
interface Lobe {
    x: number;
    y: number;
    reach: number;
    /** Share of the life after which it shrinks. */
    end: number;
}
/** @param age 0 to 1 */
function drawClump(canvas: IndexedCanvas, age: number, random: VfxRandom, count: number, embers: number): void {
    const center = canvas.width / 2;
    const swell = 0.34 + 0.66 * Math.pow(Math.min(1, age / 0.55), 0.6);
    const start = random.next() * Math.PI * 2;
    const lobes: Lobe[] = Array.from({ length: count }, (_, i) => {
        const angle = start + (i / (count - 1)) * Math.PI * 2 + random.spread(0.35);
        const away = i ? random.range(0.4, 0.62) : 0;
        return {
            x: Math.cos(angle) * away, y: Math.sin(angle) * away * 0.85, reach: i ? random.range(0.3, 0.44) : 0.56,
            end: i ? random.range(0.5, 0.86) : 0.8,
        };
    });
    const noise = createNoise(random);
    const radius = (center - 0.5) * swell;
    canvas.map((x, y) => {
        const px = (x + 0.5 - center) / radius;
        const py = (y + 0.5 - center) / radius;
        const rough = noise(x * 0.5 + 3, y * 0.5) - 0.5;
        let front = 0;
        let light = 0;
        for (const { x: lx, y: ly, reach, end } of lobes) {
            const size = reach * (age < end ? 1 : Math.max(0, 1 - (age - end) / (1.02 - end)));
            const nx = (px - lx) / size;
            const ny = (py - ly) / size;
            const rest = 1 - nx * nx - ny * ny + rough * 0.5;
            if (size > 0 && rest > 0 && Math.sqrt(rest) * size > front) {
                front = Math.sqrt(rest) * size;
                light = -0.42 * nx - 0.62 * ny + 0.3 * Math.sqrt(rest);
            }
        }
        // Lit from above, dark where it comes out of the fire.
        return front ? Math.min(LAST_TONE, Math.max(1, Math.round(2.7 + light * 2.5 - py * 1.1 + rough + age * 0.7))) : 0;
    });
    for (let i = 0; i < embers; i++) {
        const angle = random.next() * Math.PI * 2;
        const away = radius * 0.72 * Math.sqrt(random.next());
        const x = Math.floor(center + Math.cos(angle) * away);
        const y = Math.floor(center + Math.sin(angle) * away);
        if (age < random.range(0.25, 0.7) && canvas.get(x, y)) {
            canvas.set(x, y, 8);
            canvas.set(x + 1, y, canvas.get(x + 1, y) && 7);
        }
    }
}
