import { createNoise, IndexedCanvas } from "../../core/IndexedCanvas";
import type { VfxRandom } from "../../core/VfxRandom";
import { drawSkeleton } from "./branches";
/** Steps in which the fire climbs from the foot to the top. */
export const CLIMB_STEPS = 62;
/** Share of the time in which the last leaves of a tree have caught fire. */
export const CLIMB_END = 0.52;
const CLIMB_START = 0.03;
/** How far, as a share of the height, tongues of the fire run ahead of it. */
const RAGGED = 0.34;
const PIXELS_PER_SPOT = 105;
/** A place on a tree where a flame sits. */
export interface FlameSpot {
    /** Pixels to the right of the foot of the trunk and above it. */
    x: number;
    y: number;
    /** Share of the burning time after which it lights up. */
    from: number;
    /** Small ones on the trunk, large ones in the crown: 0 to 2. */
    size: number;
    isBehind: boolean;
}
/** How a picture of a tree burns: every pixel holds when the fire gets there and the wood that stays. */
export interface CharMap {
    /** `climb step + 1`, 1 to 63, plus 64 times the tone of the wood. 0 = empty. */
    canvas: IndexedCanvas;
    /** None if the picture is empty. */
    spots: readonly FlameSpot[];
}
/** Share of the burning time at which the fire reaches a step. */
export function getMoment(step: number): number {
    return CLIMB_START + (step / CLIMB_STEPS) * (CLIMB_END - CLIMB_START);
}
/** @param footX Pixel of the picture that stands in the middle of the cell, together with `footY` */
export function createCharMap(picture: IndexedCanvas, footX: number, footY: number, random: VfxRandom): CharMap {
    const { width, height } = picture;
    const noise = createNoise(random);
    const { wood, crownEnd } = drawSkeleton({ width, height, isFilled: (x, y) => picture.get(x, y) > 0 }, footX, random);
    const canvas = new IndexedCanvas(width, height);
    const steps: { x: number; y: number; step: number }[] = [];
    canvas.map((x, y) => {
        const tone = wood.get(x, y);
        const isFilled = picture.get(x, y) > 0;
        if (!tone && !isFilled) {
            return 0;
        }
        const rough = noise(x * 0.13, y * 0.1) * 0.75 + noise(x * 0.4 + 40, y * 0.4) * 0.25;
        const climb = Math.min(1, Math.max(0, ((height - 1 - y) / height) * (1 - RAGGED * 0.5) + (rough - 0.3) * RAGGED));
        const step = Math.round(climb * CLIMB_STEPS);
        if (isFilled) {
            steps.push({ x, y, step });
        }
        return step + 1 + tone * 64;
    });
    steps.sort((a, b) => a.step - b.step);
    const count = steps.length && Math.min(30, Math.max(5, Math.round(steps.length / PIXELS_PER_SPOT)));
    const largest = height > 50 ? 2 : 1;
    const spots = Array.from({ length: count }, (_, i): FlameSpot => {
        // The first one is always at the foot.
        const { x, y, step } = steps[Math.floor(((i && i + random.next()) / count) * steps.length)];
        const inCrown = y < crownEnd - 4;
        return {
            x: x - footX, y: footY - y, from: getMoment(step), isBehind: random.chance(0.3),
            size: inCrown ? Math.max(0, largest - (random.chance(0.45) ? 1 : 0)) : 0,
        };
    });
    return { canvas, spots };
}
