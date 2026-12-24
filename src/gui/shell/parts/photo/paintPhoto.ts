import { toRgb } from '../brightness';
import { GEM_TONES, ORE_TONES, PHOTO_TONES, ROOF_TONES, type Climate } from './photoTones';
/** What a cell of the ground is. */
export const Ground = { Nothing: 0, Water: 1, Shore: 2, Clear: 3, Rough: 4, Road: 5 } as const;
/** A place on the photo, 0 to 1 from the left and from the top. */
export interface Spot {
    x: number;
    y: number;
}
/** Everything the painter has to know of a battlefield: a coarse grid as seen from above, and what stands on it. */
export interface PhotoGround {
    climate: Climate;
    /** Cells across and down. */
    width: number;
    height: number;
    /** One `Ground` per cell, row by row. */
    kinds: Uint8Array;
    /** Height of every cell, in the steps of the game: a cliff has four. */
    levels: Uint8Array;
    trees: readonly Spot[];
    houses: readonly Spot[];
    ore: readonly Spot[];
    gems: readonly Spot[];
}
type Rgb = readonly [number, number, number];
/** Width of the photo in the side column, by which everything on it is measured. */
const FULL_WIDTH = 232;
/** Steps between two cells that are no slope any more. */
const CLIFF = 3;
const SMALL_PRIME = 16807, LARGE_PRIME = 2147483647;
/** The same numbers every time, so that a map always looks the same. */
export function createDice(seed: number): () => number {
    let state = (seed * 7919 + 13) % LARGE_PRIME || 1;
    return () => (state = (state * SMALL_PRIME) % LARGE_PRIME) / LARGE_PRIME;
}
const roll = createDice(71), TABLE = Float32Array.from({ length: 4096 }, roll);
/** Soft noise, 0 to 1. */
export function softNoise(x: number, y: number): number {
    const column = Math.floor(x), row = Math.floor(y), u = x - column, v = y - row, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    const at = (i: number, j: number): number => TABLE[((j & 63) << 6) | (i & 63)];
    const above = at(column, row) + (at(column + 1, row) - at(column, row)) * a, below = at(column, row + 1) + (at(column + 1, row + 1) - at(column, row + 1)) * a;
    return above + (below - above) * b;
}
const toRgbs = (tones: readonly string[]): Rgb[] => tones.map((tone) => toRgb(tone)!);
const within = (value: number, most: number): number => Math.min(most, Math.max(0, value));
/** Steps from every pixel of water to the land, one per pixel. */
function measureDepth(isWater: Uint8Array, width: number, height: number): Float32Array {
    const depth = new Float32Array(width * height).fill(1e3);
    const spread = (i: number, x: number, y: number, step: number): void => {
        if (!isWater[i]) {
            depth[i] = 0;
            return;
        }
        x - step >= 0 && x - step < width && (depth[i] = Math.min(depth[i], depth[i - step] + 1));
        y - step >= 0 && y - step < height && (depth[i] = Math.min(depth[i], depth[i - step * width] + 1.4));
    };
    for (let i = 0; i < depth.length; i++) {
        spread(i, i % width, Math.floor(i / width), 1);
    }
    for (let i = depth.length - 1; i >= 0; i--) {
        spread(i, i % width, Math.floor(i / width), -1);
    }
    return depth;
}
/** The height most of the land has: from there on it goes up to the hills. */
export function findPlain({ kinds, levels }: PhotoGround): number {
    const counts = new Map<number, number>();
    levels.forEach((level, i) => kinds[i] >= Ground.Shore && counts.set(level, (counts.get(level) ?? 0) + 1));
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}
/** Paints a battlefield as a reconnaissance plane sees it: water with foam, terraces with dark cliffs, woods, houses, ore. Four bytes per pixel. */
export function paintGround(ground: PhotoGround, width: number, height: number): Uint8ClampedArray {
    const { climate, kinds, levels, width: columns, height: rows } = ground, tones = PHOTO_TONES[climate], scale = width / FULL_WIDTH;
    const water = toRgbs(tones.water), sand = toRgbs(tones.sand), low = toRgbs(tones.low), high = toRgbs(tones.high), cliff = toRgbs(tones.cliff), foam = toRgb(tones.foam)!, road = toRgb(tones.road)!;
    const pixels = new Uint8ClampedArray(width * height * 4), count = width * height, kind = new Uint8Array(count), level = new Uint8Array(count), plain = findPlain(ground);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const u = (x + 0.5) / width, v = (y + 0.5) / height;
            // Coasts and edges of the woods are never straight lines from cell to cell.
            const column = within(Math.floor(u * columns + (softNoise(u * 90, v * 52) - 0.5) * 1.7), columns - 1), row = within(Math.floor(v * rows + (softNoise(u * 90 + 31, v * 52 + 17) - 0.5) * 1.7), rows - 1);
            kind[y * width + x] = kinds[row * columns + column];
            level[y * width + x] = levels[row * columns + column];
        }
    }
    const depth = measureDepth(kind.map((value) => (value === Ground.Water ? 1 : 0)), width, height), reach = Math.max(1, Math.ceil(2.4 * scale));
    const put = (i: number, [r, g, b]: Rgb, light = 0): void => {
        pixels[i * 4] = r + light;
        pixels[i * 4 + 1] = g + light;
        pixels[i * 4 + 2] = b + light;
        pixels[i * 4 + 3] = 255;
    };
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x, u = x / width, v = y / height;
            if (kind[i] === Ground.Nothing) {
                continue;
            }
            if (kind[i] === Ground.Water) {
                const deep = depth[i] / scale + (softNoise(u * 40, v * 24) - 0.5) * 3, tone = deep < 1.9 ? 3 : deep < 5 ? 2 : deep < 13 ? 1 : 0;
                put(i, tone === 3 && softNoise(u * 90, v * 60) > 0.6 ? foam : water[tone]);
                continue;
            }
            const south = Math.min(height - 1, y + reach) * width + x, north = Math.max(0, y - 1) * width + x, hill = Math.round((level[i] - plain) / 4);
            if (level[i] - level[south] >= CLIFF && kind[south] !== Ground.Nothing) {
                put(i, cliff[(x + (y >> 1)) % 5 < 2 ? 1 : softNoise(u * 60, v * 20) > 0.5 ? 2 : 0]);
                continue;
            }
            // Light from the upper left.
            const west = y * width + Math.max(0, x - 1), east = y * width + Math.min(width - 1, x + 1), isLand = kind[north] !== Ground.Nothing;
            const light = (isLand && level[i] - level[north] >= CLIFF ? 16 : 0) + (level[i] - level[west] >= CLIFF ? 10 : 0) - (level[i] - level[east] >= CLIFF ? 14 : 0) + within(level[i] - level[Math.max(0, y - reach) * width + Math.max(0, x - reach)] + 2, 4) * 5 - 10;
            if (kind[i] === Ground.Road) {
                put(i, road, light + (softNoise(u * 120, v * 70) - 0.5) * 14);
                continue;
            }
            const grain = softNoise(u * 52, v * 30) * 0.6 + softNoise(u * 13 + 5, v * 8) * 0.4;
            if (kind[i] === Ground.Shore) {
                put(i, sand[within(Math.floor(grain * 3.4 - 0.2), 2)], light);
                continue;
            }
            const tone = within(Math.floor(grain * 5.6 - 0.5 + within(hill, 2) * 0.5 - (kind[i] === Ground.Rough ? 1 : 0)), 4);
            put(i, (hill > 0 ? high : low)[tone], light);
        }
    }
    const isDry = (x: number, y: number): boolean => x > 0 && y > 0 && x < width - 1 && y < height - 1 && kind[Math.floor(y) * width + Math.floor(x)] >= Ground.Shore;
    const dot = (x: number, y: number, tone: Rgb): void => {
        if (x >= 0 && y >= 0 && x < width && y < height && pixels[(Math.floor(y) * width + Math.floor(x)) * 4 + 3]) {
            put(Math.floor(y) * width + Math.floor(x), tone);
        }
    };
    const shade = (left: number, top: number, across: number, down: number): void => {
        for (let y = Math.max(0, top); y < Math.min(height, top + down); y++) {
            for (let x = Math.max(0, left); x < Math.min(width, left + across); x++) {
                for (let k = 0; k < 3; k++) {
                    pixels[(y * width + x) * 4 + k] *= 0.6;
                }
            }
        }
    };
    const dice = createDice(columns * 31 + rows);
    // The ore lies on the ground, what stands on it comes later. No grid of cells is to be seen: every grain has its own place.
    for (const [spots, colours] of [[ground.ore, toRgbs(ORE_TONES)], [ground.gems, toRgbs(GEM_TONES)]] as const) {
        const grains = Math.max(1, Math.round((width * height) / (columns * rows) * 0.55));
        for (const { x, y } of spots) {
            for (let k = 0; k < grains; k++) {
                const left = x * width + (dice() - 0.5) * 2.6 * scale, top = y * height + (dice() - 0.5) * 2 * scale;
                dice() < 0.7 && isDry(left, top) && dot(left, top, colours[Math.floor(dice() * 3)]);
            }
        }
    }
    const roofs = toRgbs(ROOF_TONES), leaves = toRgbs(tones.tree);
    ground.houses.forEach(({ x, y }, n) => {
        const across = Math.max(1, Math.round((3 + dice() * 2) * scale)), down = Math.max(1, Math.round((2 + dice() * 1.6) * scale)), left = Math.round(x * width - across / 2), top = Math.round(y * height - down / 2);
        shade(left + 1, top + 1, across, down);
        for (let j = 0; j < down; j++) {
            for (let k = 0; k < across; k++) {
                const [r, g, b] = roofs[n % 4];
                dot(left + k, top + j, j ? [r, g, b] : [r + 34, g + 32, b + 28]);
            }
        }
    });
    // Round tops, lit from the upper left, with their shadow.
    for (const { x, y } of ground.trees) {
        const radius = Math.max(scale < 0.6 ? 0 : 1, Math.round((0.9 + dice() * 1.1) * scale)), left = Math.round(x * width), top = Math.round(y * height);
        shade(left - radius + 1, top + Math.round(radius * 0.4), radius * 2 + 1, Math.max(1, Math.round(radius * 0.8)));
        for (let j = -radius; j <= radius; j++) {
            for (let k = -radius; k <= radius; k++) {
                if (k * k + j * j <= radius * radius + 0.4) {
                    dot(left + k, top + j, leaves[within(Math.floor(1.7 - (k + j * 1.3) / Math.max(1, radius)), 3)]);
                }
            }
        }
    }
    return pixels;
}
/** The same as a picture, for `MapPhoto`: 232 x 130 in the side column, 96 x 54 in a list. A smaller land stands in its middle. */
export function paintPhoto(ground: PhotoGround, width: number, height: number, across = width, down = height): HTMLCanvasElement {
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = width;
    canvas.height = height;
    if (pen) {
        const image = pen.createImageData(across, down);
        image.data.set(paintGround(ground, across, down));
        pen.putImageData(image, Math.floor((width - across) / 2), Math.floor((height - down) / 2));
    }
    return canvas;
}
