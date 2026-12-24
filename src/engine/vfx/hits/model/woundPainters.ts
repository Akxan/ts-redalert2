import { lumpyOutline, type IndexedCanvas } from "../../core/IndexedCanvas";
import { around, blacken, PAINTERS, ramp, Stage, type Look, type Painter } from "./markPainters";
const [gun, soot, red, skin] = (["gun", "asphalt", "red", "skin"] as const).map(ramp);
/** The cloth is ripped open: skin shows in the rent, blood runs out of the wound in it, threads hang from its edge. */
function paintRent(canvas: IndexedCanvas, look: Look): void {
    PAINTERS.blood(canvas, look);
    const { random, stage } = look, { width, height } = canvas, isDry = stage === Stage.Cold, centerX = width / 2, centerY = height * 0.32;
    const tilt = random.sign() * random.range(0.35, 1.1), long = width * random.range(0.34, 0.44), wide = width * random.range(0.15, 0.21), cos = Math.cos(tilt), sin = Math.sin(tilt), frayed = lumpyOutline(random, 0.34, 7);
    const inside = (x: number, y: number) => {
        const dx = x + 0.5 - centerX, dy = y + 0.5 - centerY, along = (dx * cos + dy * sin) / long, across = (dy * cos - dx * sin) / wide;
        // Pointed at both ends.
        return (Math.abs(along) ** 1.4 + Math.abs(across) ** 1.4) / frayed(Math.atan2(across, along));
    };
    canvas.paint((x, y) => {
        const distance = inside(x, y);
        // The upper edge throws a shadow into it, the lower one catches the light.
        return distance > 1 ? inside(x, y + 1) <= 1 ? soot[0] : 0 : inside(x, y - 1) > 1 ? skin[2] : distance < 0.36 ? isDry ? red[1] : red[3] : skin[distance > 0.7 ? 3 : 5];
    });
    const x = Math.floor(centerX), y = Math.floor(centerY);
    canvas.rect(x, y, 2, 1, gun[0]);
    canvas.rect(x + (random.chance(0.5) ? 1 : 0), y + 1, 1, Math.round(height * random.range(0.2, 0.42)), isDry ? red[1] : red[3]);
}
/** The cloth is burnt away in the middle, sore skin shows. */
function paintBurn(canvas: IndexedCanvas, { random }: Look): void {
    const { width, height } = canvas;
    blacken(canvas, random, width / 2, height * 0.72, width * 0.48, height * 0.62, 1.25);
    const sore = around(width / 2, height * 0.5, width * 0.17, height * 0.13, lumpyOutline(random, 0.4, 5));
    canvas.paint((x, y) => {
        const distance = sore(x, y);
        return distance > 1 ? 0 : distance > 0.6 ? red[0] : red[1];
    });
}
/** What hits leave on somebody and on what he wears. */
export const WOUND_PAINTERS = { rent: paintRent, burn: paintBurn } satisfies Record<string, Painter>;
