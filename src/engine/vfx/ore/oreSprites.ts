import type { IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import type { VfxRandom } from "../core/VfxRandom";
const SIZE = 19;
/** The first images open the crack, in the last ones it crumbles and fills up again. */
const OPENING = 5, CLOSING = 4;
const VARIANTS = 6;
/** Tones: the depth of the crack, its bottom, and the lip that the sun meets. */
const DEEP = 1, FLOOR = 2, LIP = 5;
/** Earth that something from below pushes apart, seen from above. */
export function defineCrack(bank: SpriteBank): SpriteRef {
    return bank.define("ore:crack", { width: SIZE, height: SIZE, frames: OPENING + CLOSING, variants: VARIANTS }, (canvas, frame, _variant, random) => drawCrack(canvas, frame, random));
}
function drawCrack(canvas: IndexedCanvas, frame: number, random: VfxRandom): void {
    const middle = SIZE / 2, open = Math.min(1, (frame + 1) / OPENING), filled = Math.max(0, frame + 1 - OPENING) / (CLOSING + 1);
    // Arms that run away from each other and turn at every stone, one of them forks.
    const arms = random.int(3, 4), first = random.next() * Math.PI * 2;
    for (let arm = 0; arm < arms; arm++) {
        run(canvas, random, middle, middle, first + ((arm + random.spread(0.25)) / arms) * Math.PI * 2, random.range(5, 8.5), open, !arm);
    }
    if (open > 0.5) {
        canvas.rect(Math.floor(middle), Math.floor(middle), 2, 1, DEEP);
    }
    canvas.map((_x, _y, tone) => {
        const chance = random.next();
        return tone && chance < filled ? 0 : tone === DEEP && chance < filled + 0.3 ? FLOOR : tone;
    });
    // The side away from the sun gets light.
    canvas.map((x, y, tone) => tone || !(canvas.get(x, y - 1) === DEEP || canvas.get(x - 1, y) === DEEP) || (x * 5 + y * 3) % 4 === 0 ? tone : LIP);
}
function run(canvas: IndexedCanvas, random: VfxRandom, x: number, y: number, angle: number, length: number, open: number, forks: boolean): void {
    const steps = Math.round(length);
    let way = angle;
    for (let i = 0; i < steps; i++) {
        way = angle + random.spread(0.9);
        x += Math.cos(way);
        y += Math.sin(way);
        if (forks && i === Math.floor(steps / 2)) {
            run(canvas, random, x, y, angle + random.sign() * random.range(0.7, 1.1), length * 0.5, open, false);
        }
        // Its end is as far as it has got.
        if (i < steps * open) {
            canvas.set(Math.floor(x), Math.floor(y), i < steps * open * 0.6 ? DEEP : FLOOR);
        }
    }
}
