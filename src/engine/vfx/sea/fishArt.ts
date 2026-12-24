import type { IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import type { VfxPalette } from "../core/VfxPalette";
/** Directions of the map in which each of them swims, the first one along the x axis. A variant for every direction. */
export const FISH_SIDES = 16;
/** World units for a pixel across the screen, and down the screen on level ground. */
const ACROSS = 256 / 30;
const DOWN = 256 / 15;
const TAU = Math.PI * 2;
/** What is seen through the water, darker than any sea, then wet skin and the waves around it. */
const TONES = [0x020e17, 0x061f2d, 0x2c3a43, 0x54666f, 0x93a7ae, 0x79aab5, 0xe4f1ea];
const DEEP = 1;
const DARK = 2;
const SKIN = 3;
const WET_SKIN = 4;
const SHINE = 5;
const WAVE = 6;
const FOAM = 7;
/** A fish from above, in world units. */
interface Shape {
    length: number;
    half: number;
    /** Reach of the fins at its sides, compared with its half width. */
    fins: number;
}
const SMALL: Shape = { length: 46, half: 7.5, fins: 0 };
const SHARK: Shape = { length: 146, half: 15, fins: 2.5 };
/** Narrower than this, in world units to both sides, something would fall between the pixels. */
const THIN = 6.2;
/** The fin on its back: where its foot begins and ends in front of the middle, and its height in pixels. */
const FIN_FRONT = 28;
const FIN_REAR = -8;
const FIN_HEIGHT = 8;
/** How far behind the fin its wake can be seen, and how fast it gets wider. */
const WAKE = 92;
const WAKE_SPREAD = 0.3;
export interface FishArt {
    /** Row of colours for all of them. */
    readonly palette: number;
    /** Dark shapes below the surface. Their frames are beats of the tail. */
    readonly fish: SpriteRef;
    readonly shark: SpriteRef;
    /** The part of a shark that is out of the water, with the waves behind it. */
    readonly fin: SpriteRef;
}
export function defineFish(bank: SpriteBank, palette: VfxPalette): FishArt {
    return {
        palette: palette.addGamePalette("seaFish", (tone) => TONES[Math.min(tone, TONES.length) - 1]) ?? palette.row("water"),
        fish: bank.define("sea.fish", { width: 12, height: 10, frames: 2, variants: FISH_SIDES }, (canvas, frame, side) => drawFish(canvas, SMALL, side, frame / 2)),
        shark: bank.define("sea.shark", { width: 30, height: 20, frames: 4, variants: FISH_SIDES }, (canvas, frame, side) => drawFish(canvas, SHARK, side, frame / 4)),
        fin: bank.define("sea.fin", { width: 36, height: 26, frames: 3, variants: FISH_SIDES }, drawFin),
    };
}
/** @param beat Place in the beat of its tail, 0 to 1 */
function drawFish(canvas: IndexedCanvas, { length, half, fins }: Shape, side: number, beat: number): void {
    const angle = (side / FISH_SIDES) * TAU;
    canvas.map((px, py) => {
        const across = (px + 0.5 - canvas.width / 2) * ACROSS;
        const down = (py + 0.5 - canvas.height / 2) * DOWN;
        const x = (down + across) / 2;
        const z = (down - across) / 2;
        // From the nose to the end of the tail.
        const share = 0.5 - (x * Math.cos(angle) + z * Math.sin(angle)) / length;
        if (share < 0 || share > 1) {
            return 0;
        }
        const sway = Math.sin(beat * TAU - share * 2.4) * half * 1.5 * share * share;
        const out = Math.abs(z * Math.cos(angle) - x * Math.sin(angle) - sway);
        const body = share < 0.3 ? Math.sqrt(1 - Math.pow((0.3 - share) / 0.3, 2)) : 1 - 0.9 * Math.pow((share - 0.3) / 0.62, 1.3);
        const fin = share > 0.32 && share < 0.5 ? fins * (1 - Math.abs(share - 0.44) / 0.12) : 0;
        const tail = share > 0.9 ? 1.1 + fins * 0.25 : 0;
        const width = Math.max(body, fin, tail) * half;
        return out > Math.max(width, THIN) ? 0 : out < width * 0.62 ? DEEP : DARK;
    });
}
function drawFin(canvas: IndexedCanvas, frame: number, side: number): void {
    const angle = (side / FISH_SIDES) * TAU;
    /** A place on the water in front of the middle and to its side. */
    const project = (ahead: number, aside: number): [number, number] => {
        const x = ahead * Math.cos(angle) - aside * Math.sin(angle);
        const z = ahead * Math.sin(angle) + aside * Math.cos(angle);
        return [canvas.width / 2 + (x - z) / ACROSS, canvas.height / 2 + (x + z) / DOWN];
    };
    for (let behind = 0; behind < WAKE; behind += 4) {
        const age = behind / WAKE;
        if ((Math.floor(behind / 8) + frame) % 3 && age < 0.55 + 0.15 * frame) {
            for (const hand of [-1, 1]) {
                canvas.set(...project(FIN_FRONT * 0.4 - behind, hand * (4 + behind * WAKE_SPREAD)), age < 0.3 ? FOAM : WAVE);
            }
        }
    }
    for (let up = 0; up < FIN_HEIGHT; up++) {
        const share = up / (FIN_HEIGHT - 1);
        // Swept back, with a hollow behind.
        const front = FIN_FRONT + (FIN_REAR - FIN_FRONT) * Math.pow(share, 1.25);
        const [x0, y0] = project(front, 0);
        const [x1, y1] = project(FIN_REAR + 8 * Math.sin(share * Math.PI), 0);
        canvas.line(x0, y0 - up, x1, y1 - up, up ? WET_SKIN : SKIN);
        canvas.set(x1, y1 - up, SKIN);
        canvas.set(x0, y0 - up, up > 1 ? SHINE : WET_SKIN);
    }
    canvas.set(...project(FIN_FRONT + 8, 0), FOAM);
}
