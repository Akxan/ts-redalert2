import { createNoise, ditherTone, type IndexedCanvas } from "../../core/IndexedCanvas";
import { createBlankSprite, type SpriteBank, type SpriteRef } from "../../core/SpriteBank";
import { PIXEL_IN_WORLD, PIXEL_RISE } from "../../core/SpriteBatch";
import { TONES } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
/** Directions on the map a flash is drawn for. Half of them are mirror images of the others. */
export const FLASH_DIRECTIONS = 32;
const DRAWN_DIRECTIONS = FLASH_DIRECTIONS / 2 + 1;
const PIXELS_PER_UNIT = 30 / 256;
/** Width of a jet of the 3D view for half the width of its drawing. */
const JET_WIDTH = 1.4;
interface Jet {
    /** Away from the barrel to the side, in radians. */
    side: number;
    /** Share of the jet that goes up. */
    rise?: number;
    /** Relative to the length of the whole flash. */
    length: number;
    /** Half the width in pixels. */
    width: number;
}
interface FlashShape {
    name: string;
    /** World units along the barrel. */
    length: number;
    /** Radius of the ball of gas at the muzzle, in pixels. */
    core: number;
    jets: Jet[];
    variants: number;
    frames: number;
}
const SHAPES = {
    rifle: {
        name: "combatFlashRifle", length: 82, core: 2.4, variants: 2, frames: 3,
        jets: [{ side: 0, length: 1, width: 2.4 }, { side: 0.9, length: 0.42, width: 1.4 }, { side: -0.9, length: 0.42, width: 1.4 }],
    },
    auto: {
        name: "combatFlashAuto", length: 112, core: 3.2, variants: 3, frames: 3,
        jets: [
            { side: 0, length: 1, width: 3.1 }, { side: 0.75, length: 0.5, width: 1.9 }, { side: -0.75, length: 0.5, width: 1.9 },
            { side: 0.2, rise: 0.8, length: 0.42, width: 1.7 },
        ],
    },
    needle: {
        name: "combatFlashNeedle", length: 150, core: 2.2, variants: 1, frames: 3,
        jets: [{ side: 0, length: 1, width: 1.7 }, { side: 1.3, length: 0.26, width: 1.5 }, { side: -1.3, length: 0.26, width: 1.5 }],
    },
    flak: {
        name: "combatFlashFlak", length: 140, core: 4, variants: 1, frames: 4,
        jets: [
            { side: 0, length: 1, width: 4 }, { side: 0.55, length: 0.68, width: 2.6 }, { side: -0.55, length: 0.68, width: 2.6 },
            { side: 0, rise: 0.7, length: 0.55, width: 2.4 },
        ],
    },
    cannon: {
        name: "combatFlashCannon", length: 225, core: 5.5, variants: 1, frames: 4,
        jets: [
            { side: 0, length: 1, width: 6.6 }, { side: 1.75, length: 0.42, width: 3.6 }, { side: -1.75, length: 0.42, width: 3.6 },
            { side: 0.28, length: 0.7, width: 3.6 }, { side: -0.28, length: 0.7, width: 3.6 },
        ],
    },
    howitzer: {
        name: "combatFlashHowitzer", length: 330, core: 8, variants: 1, frames: 4,
        jets: [
            { side: 0, length: 1, width: 10 }, { side: 1.6, length: 0.4, width: 5 }, { side: -1.6, length: 0.4, width: 5 },
            { side: 0.34, length: 0.74, width: 6 }, { side: -0.34, length: 0.74, width: 6 }, { side: 0, rise: 0.5, length: 0.6, width: 5.5 },
        ],
    },
} satisfies Record<string, FlashShape>;
export type FlashName = keyof typeof SHAPES;
/** Drawings of one kind of muzzle flash for all directions. */
export interface FlashSprites {
    /** World units from the muzzle to the middle of the drawings. */
    reach: number;
    /** Per direction, see `getFlashDirection`. */
    images: { sprite: SpriteRef; mirrored: boolean }[];
    /** As long and as wide as the jet, for the 3D view. */
    jet: SpriteRef;
}
/** Number of the drawing for a direction on the map. */
export function getFlashDirection(dx: number, dz: number): number {
    const turn = Math.atan2(dz, dx) / (Math.PI * 2);
    return ((Math.round(turn * FLASH_DIRECTIONS) % FLASH_DIRECTIONS) + FLASH_DIRECTIONS) % FLASH_DIRECTIONS;
}
export function defineFlashSprites(bank: SpriteBank): Record<FlashName, FlashSprites> {
    const result = {} as Record<FlashName, FlashSprites>;
    for (const name of Object.keys(SHAPES) as FlashName[]) {
        result[name] = defineFlash(bank, SHAPES[name]);
    }
    return result;
}
function defineFlash(bank: SpriteBank, shape: FlashShape): FlashSprites {
    const size = Math.ceil(shape.length * PIXELS_PER_UNIT * Math.SQRT2 * 1.1 + shape.core * 2) + 4;
    const drawn: SpriteRef[] = [];
    // From "straight away from the viewer" clockwise to "straight at the viewer": everything that points to the right.
    for (let i = 0; i < DRAWN_DIRECTIONS; i++) {
        const angle = -Math.PI * 0.75 + (i / (DRAWN_DIRECTIONS - 1)) * Math.PI;
        drawn.push(bank.define(`${shape.name}${i}`, { width: size, height: size, frames: shape.frames, variants: shape.variants },
            (canvas, frame, _variant, random) => drawFlash(canvas, shape, angle, frame, random)));
    }
    const images = [];
    for (let direction = 0; direction < FLASH_DIRECTIONS; direction++) {
        const step = (direction + FLASH_DIRECTIONS * 0.375) % FLASH_DIRECTIONS;
        const mirrored = step >= DRAWN_DIRECTIONS;
        images.push({ sprite: drawn[mirrored ? FLASH_DIRECTIONS - step : step], mirrored });
    }
    return { reach: shape.length / 2, images, jet: createBlankSprite(shape.name + "Jet", shape.length / PIXEL_IN_WORLD, shape.jets[0].width * JET_WIDTH) };
}
/** A jet as it is seen on the screen, in pixels. */
interface Tongue {
    /** Unit vector along it. */
    x: number;
    y: number;
    pixels: number;
    /** Half the width at its widest point. */
    width: number;
}
const FLASH_LENGTH = [0.62, 1, 1.06, 1];
const FLASH_WIDTH = [1, 1.05, 0.95, 0.7];
const FLASH_HEAT = [11.5, 9.6, 7.4, 5];
const FLASH_HOLES = [0, 0.04, 0.3, 0.5];
function drawFlash(canvas: IndexedCanvas, shape: FlashShape, angle: number, frame: number, random: VfxRandom): void {
    const noise = createNoise(random);
    const step = shape.frames === 3 && frame > 0 ? frame + 1 : frame;
    const project = (side: number, rise: number, length: number) => {
        const dx = Math.cos(angle + side) * (1 - rise);
        const dz = Math.sin(angle + side) * (1 - rise);
        return { x: (dx - dz) * PIXELS_PER_UNIT * length, y: ((dx + dz) * PIXELS_PER_UNIT * length) / 2 - (rise * length) / PIXEL_RISE };
    };
    const middle = project(0, 0, shape.length / 2);
    const startX = canvas.width / 2 - middle.x;
    const startY = canvas.height / 2 - middle.y;
    const tongues = shape.jets.map((jet): Tongue => {
        const length = jet.length * shape.length * FLASH_LENGTH[step] * random.range(0.86, 1.08);
        const end = project(jet.side + random.spread(0.09), jet.rise ?? 0, length);
        const pixels = Math.max(1, Math.hypot(end.x, end.y));
        return { x: end.x / pixels, y: end.y / pixels, pixels, width: jet.width * FLASH_WIDTH[step] };
    });
    canvas.map((x, y) => {
        const px = x + 0.5 - startX;
        const py = y + 0.5 - startY;
        const ball = Math.sqrt(px * px + py * py) / (shape.core * FLASH_WIDTH[step]);
        if (ball >= 1 && !isNear(tongues, px, py)) {
            return 0;
        }
        const grain = noise(x * 0.42 + 7, y * 0.42) * 0.65 + noise(x * 0.95 + 90, y * 0.95) * 0.35 - 0.5;
        let heat = ball < 1 ? FLASH_HEAT[step] - ball * ball * 3 : 0;
        let distance = ball < 1 ? 0 : 1;
        for (const tongue of tongues) {
            const along = (px * tongue.x + py * tongue.y) / tongue.pixels;
            if (along < 0 || along > 1) {
                continue;
            }
            const width = tongue.width * (along < 0.3 ? 0.55 + along * 1.5 : Math.pow((1 - along) / 0.7, 0.75)) * (1 + grain * 0.7);
            const across = Math.abs(px * tongue.y - py * tongue.x) / Math.max(0.6, width);
            if (across < 1) {
                const here = FLASH_HEAT[step] - across * across * 4.4 - along * 3 + grain * 2.4;
                if (here > heat) {
                    heat = here;
                    distance = along;
                }
            }
        }
        if (heat < 2.2 || grain + 0.5 < FLASH_HOLES[step] * (step === 3 ? 1.5 - distance : 0.4 + distance)) {
            return 0;
        }
        return ditherTone(heat, TONES, x, y);
    });
}
/** False where no jet can be, not even with the noise that makes it a third wider in places. */
function isNear(tongues: Tongue[], px: number, py: number): boolean {
    for (const { x, y, pixels, width } of tongues) {
        const along = px * x + py * y;
        if (along >= 0 && along <= pixels && Math.abs(px * y - py * x) < Math.max(0.6, width * 1.35)) {
            return true;
        }
    }
    return false;
}
