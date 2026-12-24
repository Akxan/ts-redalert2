import { createNoise } from "../../core/IndexedCanvas";
import type { VfxRandom } from "../../core/VfxRandom";
import { encodeDirection } from "../solid/directions";
import { CHAR, Shading, type PaintSet } from "../solid/paints";
import { createGrain, createPart, range, type Part } from "../solid/Solid";
import type { SourceImage } from "../cut/imageCut";
/** Voxels from one of its stones to the next. */
const STONE = 7;
/** Distance between the voxels, their pictures overlap. */
const STEP = 1.3;
/** Share of the stones that show the paint of the building. */
const PAINTED = 0.5;
/** Embers shine out between the stones in a few nests: one for so many stones, and how wide the cracks are. */
const STONES_PER_NEST = 110;
const CRACK = 1.4;
interface Stone {
    x: number;
    y: number;
    lift: number;
    /** How much it leans along both axes. */
    leanX: number;
    leanY: number;
    /** Pixel of the picture whose surroundings it shows, -1 for broken concrete. */
    source: number;
    tone: number;
}
/**
 * What is left of a building: broken stones and plates in its own colours, highest in the middle. Never turns.
 * @param length, width Size on the ground in voxels, to the front and to the left
 * @param height Of its middle in voxels
 */
export function createHeap(image: SourceImage, set: PaintSet, length: number, width: number, height: number, random: VfxRandom): Part {
    const { width: imageWidth, imageData } = image;
    const columns = Math.max(2, Math.round(length / STONE));
    const rows = Math.max(2, Math.round(width / STONE));
    const stones: Stone[] = [];
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            stones.push({
                x: ((column + random.range(0.15, 0.85)) / columns - 0.5) * length, y: ((row + random.range(0.15, 0.85)) / rows - 0.5) * width,
                lift: random.range(-0.1, 0.32) * height, leanX: random.spread(0.5), leanY: random.spread(0.5),
                source: random.chance(PAINTED) ? random.int(0, imageData.length - 1) : -1, tone: random.int(1, 3),
            });
        }
    }
    const nests = Array.from({ length: Math.max(1, Math.round((columns * rows) / STONES_PER_NEST)) }, () =>
        ({ x: random.spread(0.42) * length, y: random.spread(0.42) * width, reach: random.range(9, 21) }));
    const noise = createNoise(random);
    const places: number[] = [];
    const facings: number[] = [];
    const paints: number[] = [];
    const glow: number[] = [];
    for (let x = -length / 2; x < length / 2; x += STEP) {
        for (let y = -width / 2; y < width / 2; y += STEP) {
            const edge = Math.min(length / 2 - Math.abs(x), width / 2 - Math.abs(y));
            const rough = noise(x * 0.09 + 50, y * 0.09 + 50);
            // The rim frays out instead of ending in a straight line.
            const slope = Math.min(1, (edge - 5 * (1 - rough)) / (height * 1.7));
            if (slope <= 0) {
                continue;
            }
            const { stone, gap } = findStone(stones, columns, rows, (x / length + 0.5) * columns, (y / width + 0.5) * rows, x, y);
            const { leanX, leanY, lift, source, tone } = stone;
            const tilt = (x - stone.x) * leanX + (y - stone.y) * leanY;
            places.push(x, y, Math.max(0.5, slope * (height * (0.45 + 0.75 * rough) + lift + tilt)));
            facings.push(encodeDirection(-leanX, -leanY, 1));
            const ember = Math.max(...nests.map((nest) => 1 - Math.hypot(x - nest.x, y - nest.y) / nest.reach)) - rough * 0.4;
            const pixel = source < 0 ? 0 : imageData[source + Math.round(x - stone.x) + Math.round((y - stone.y) * 0.7) * imageWidth];
            paints.push(pixel ? set.tones[pixel] : CHAR + tone);
            glow.push(gap < CRACK && ember > 0 ? 255 * Math.sqrt(ember) * (1 - (gap / CRACK) * 0.5) : 0);
        }
    }
    const voxels = { places, facings, paints, grain: createGrain(places, random), glow, set: { ...set, shading: Shading.Rubble } };
    return createPart(voxels, range(facings.length));
}
/** Each stone lies in a cell of its own, so the nearest one is in this cell or beside it. The gap is the way to the next one. */
function findStone(stones: readonly Stone[], columns: number, rows: number, column: number, row: number, x: number, y: number): { stone: Stone; gap: number } {
    let nearest = Infinity;
    let second = Infinity;
    let best = stones[0];
    for (let r = Math.max(0, Math.floor(row) - 1); r <= Math.min(rows - 1, Math.floor(row) + 1); r++) {
        for (let c = Math.max(0, Math.floor(column) - 1); c <= Math.min(columns - 1, Math.floor(column) + 1); c++) {
            const stone = stones[c + r * columns];
            // Plates are longer than wide.
            const distance = Math.abs(stone.x - x) * (stone.leanX > 0 ? 1.4 : 0.8) + Math.abs(stone.y - y) * (stone.leanX > 0 ? 0.8 : 1.4);
            if (distance < nearest) {
                second = nearest;
                nearest = distance;
                best = stone;
            }
            else {
                second = Math.min(second, distance);
            }
        }
    }
    return { stone: best, gap: (second - nearest) / 2 };
}
