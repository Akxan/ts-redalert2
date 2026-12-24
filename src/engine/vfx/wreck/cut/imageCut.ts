import { createNoise, IndexedCanvas } from "../../core/IndexedCanvas";
import type { VfxRandom } from "../../core/VfxRandom";
import type { GameShades } from "./GameShades";
/** One frame of an image file of the game. */
export interface SourceImage {
    width: number;
    height: number;
    imageData: ArrayLike<number>;
}
export interface ImagePiece {
    canvas: IndexedCanvas;
    /** Centre of the canvas in pixels of the whole image. */
    x: number;
    y: number;
    pixels: number;
}
/** Pieces with fewer pixels are given to a neighbour. */
const MIN_PIXELS = 14;
/** How far a crack wanders off its straight line, in pixels. */
const WANDER = 13;
/** Cracks run around small stones of this size, which gives them hard corners. */
const STONE_WIDTH = 4;
const STONE_HEIGHT = 2;
const STONE_SHIFT = 5;
/**
 * Breaks an image along cracks that run around its stones. Every filled pixel ends up in exactly one piece.
 * @param size Usual width of a piece in pixels
 * @param shadeEdge Colour for a pixel at the lower or right side of a crack
 */
export function shatterImage(image: SourceImage, size: number, random: VfxRandom, shadeEdge: (color: number) => number): ImagePiece[] {
    const { width, height, imageData } = image;
    const columns = Math.max(1, Math.round(width / size));
    const rows = Math.max(1, Math.round(height / size));
    const seeds = Array.from({ length: columns * rows }, (_, i) => ({
        x: (((i % columns) + random.range(0.15, 0.85)) / columns) * width,
        y: ((Math.floor(i / columns) + random.range(0.15, 0.85)) / rows) * height,
    }));
    const noise = createNoise(random);
    const owners = new Int16Array(width * height).fill(-1);
    const findNearest = (x: number, y: number, candidates: readonly number[]): number => {
        let best = candidates[0];
        let nearest = Infinity;
        for (const i of candidates) {
            const distance = (seeds[i].x - x) ** 2 + (seeds[i].y - y) ** 2;
            if (distance < nearest) {
                nearest = distance;
                best = i;
            }
        }
        return best;
    };
    const neighbours = seeds.map((_, i) => seeds.map((_seed, j) => j).filter((j) =>
        Math.abs((i % columns) - (j % columns)) < 2 && Math.abs(Math.floor(i / columns) - Math.floor(j / columns)) < 2));
    for (let i = 0; i < owners.length; i++) {
        if (imageData[i]) {
            const x = i % width;
            const y = Math.floor(i / width);
            const course = Math.floor(y / STONE_HEIGHT);
            const stone = Math.floor((x + (course % 2) * (STONE_WIDTH / 2)) / STONE_WIDTH);
            const px = x + (noise(x * 0.12, y * 0.12) - 0.5) * WANDER + (noise(stone, course) - 0.5) * STONE_SHIFT;
            const py = y + (noise(x * 0.12 + 90, y * 0.12) - 0.5) * WANDER + (noise(stone + 50, course) - 0.5) * STONE_SHIFT;
            const column = Math.min(columns - 1, Math.max(0, Math.floor((px / width) * columns)));
            const row = Math.min(rows - 1, Math.max(0, Math.floor((py / height) * rows)));
            owners[i] = findNearest(px, py, neighbours[column + row * columns]);
        }
    }
    removeHairs(owners, width);
    const areas = new Uint32Array(seeds.length);
    owners.forEach((owner) => owner >= 0 && areas[owner]++);
    const big = seeds.map((_, i) => i).filter((i) => areas[i] >= MIN_PIXELS);
    if (big.length) {
        for (let i = 0; i < owners.length; i++) {
            if (owners[i] >= 0 && areas[owners[i]] < MIN_PIXELS) {
                owners[i] = findNearest(i % width, Math.floor(i / width), big);
            }
        }
    }
    return collectPieces(image, owners, seeds.length, shadeEdge);
}
/** Pixels that stick out of a piece on their own go to the piece around them. */
function removeHairs(owners: Int16Array, width: number): void {
    const around = [-width - 1, -width, -width + 1, -1, 1, width - 1, width, width + 1];
    for (let i = 0; i < owners.length; i++) {
        const owner = owners[i];
        if (owner < 0 || i % width === 0 || i % width === width - 1) {
            continue;
        }
        let same = 0;
        let other = -1;
        let others = 0;
        for (const step of around) {
            const next = owners[i + step] ?? -1;
            if (next === owner) {
                same++;
            }
            else if (next >= 0 && (next === other || !others)) {
                other = next;
                others++;
            }
        }
        if (same <= 2 && others > same) {
            owners[i] = other;
        }
    }
}
function collectPieces(image: SourceImage, owners: Int16Array, count: number, shadeEdge: (color: number) => number): ImagePiece[] {
    const { width, height, imageData } = image;
    const boxes = Array.from({ length: count }, () => ({ left: width, top: height, right: -1, bottom: -1, pixels: 0 }));
    for (let i = 0; i < owners.length; i++) {
        const box = boxes[owners[i]];
        if (box) {
            box.left = Math.min(box.left, i % width);
            box.right = Math.max(box.right, i % width);
            box.top = Math.min(box.top, Math.floor(i / width));
            box.bottom = Math.floor(i / width);
            box.pixels++;
        }
    }
    const pieces: ImagePiece[] = [];
    boxes.forEach((box, owner) => {
        if (!box.pixels) {
            return;
        }
        const canvas = new IndexedCanvas(box.right - box.left + 1, box.bottom - box.top + 1);
        canvas.map((x, y) => {
            const at = x + box.left + (y + box.top) * width;
            if (owners[at] !== owner) {
                return 0;
            }
            const right = x + box.left + 1 < width ? owners[at + 1] : -1;
            const below = owners[at + width] ?? -1;
            const isCrack = (right >= 0 && right !== owner) || (below >= 0 && below !== owner);
            return isCrack ? shadeEdge(imageData[at]) || imageData[at] : imageData[at];
        });
        pieces.push({ canvas, x: box.left + canvas.width / 2, y: box.top + canvas.height / 2, pixels: box.pixels });
    });
    return pieces;
}
/**
 * A flat piece tilted away from the viewer.
 * @param angle 0 shows the drawing itself, PI / 2 its edge
 * @param edge Palette index of the broken side
 */
export function tiltFlat(front: IndexedCanvas, angle: number, thickness: number, edge: number): IndexedCanvas {
    const squash = Math.cos(angle);
    const rim = Math.round(thickness * Math.sin(angle));
    const height = Math.max(1, Math.round(front.height * squash));
    const canvas = new IndexedCanvas(front.width, height + rim);
    const sample = (x: number, y: number) => y < 0 || y >= height ? 0 : front.get(x, Math.min(front.height - 1, Math.floor((y + 0.5) / squash)));
    canvas.map((x, y) => {
        let color = sample(x, y);
        for (let up = 1; up <= rim && !color; up++) {
            color = sample(x, y - up) && edge;
        }
        return color;
    });
    return canvas;
}
/** Views of a flat piece that turns over, from its broad side to its edge. */
export function drawFlatViews(front: IndexedCanvas, frames: number, thickness: number, edge: number): IndexedCanvas[] {
    return Array.from({ length: frames }, (_, frame) => tiltFlat(front, (frame / Math.max(1, frames - 1)) * 1.35, thickness, edge));
}
/**
 * Small flat pieces of an image, `frames` views of each as they turn over. Pieces with something to see
 * on them come first, and all of them are dirty and have lit and dark edges, so that they do not look like holes.
 */
export function cutFragments(image: SourceImage, size: number, count: number, frames: number, random: VfxRandom, shades: GameShades): IndexedCanvas[] {
    const noise = createNoise(random);
    return shatterImage(image, size, random, (color) => color)
        .map((piece) => ({ canvas: piece.canvas, score: rateFragment(piece, shades) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, count)
        .flatMap(({ canvas }, i) => {
            const shape = canvas.data.slice();
            const at = (x: number, y: number) => x >= 0 && y >= 0 && x < canvas.width && y < canvas.height ? shape[x + y * canvas.width] : 0;
            canvas.map((x, y, color) => {
                if (!color) {
                    return 0;
                }
                const light = !at(x, y + 1) || !at(x + 1, y) ? 0.45 : !at(x, y - 1) || !at(x - 1, y) ? 1 : 0.8;
                const dirt = noise(x * 0.3 + i * 20, y * 0.4);
                return shades.shade(color, light, dirt > 0.6 ? 0.66 : dirt > 0.42 ? 0.33 : 0);
            });
            return drawFlatViews(canvas, frames, 2, shades.getMetal(0));
        });
}
/** Large pieces with light and dark parts are worth showing, black ones are not. */
function rateFragment({ canvas, pixels }: ImagePiece, shades: GameShades): number {
    let sum = 0;
    let squares = 0;
    for (const color of canvas.data) {
        if (color) {
            const brightness = shades.getBrightness(color);
            sum += brightness;
            squares += brightness * brightness;
        }
    }
    const mean = sum / pixels;
    const contrast = Math.sqrt(Math.max(0, squares / pixels - mean * mean));
    return Math.sqrt(pixels) * (0.15 + contrast) * Math.min(1, mean / 0.25);
}
