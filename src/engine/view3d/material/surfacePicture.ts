/**
 * What surfaces look like from close by: brush marks on paint, courses of bricks, folds of cloth. Every surface has a tile
 * that repeats without a seam and holds, per texel, how much lighter or darker it is, how it leans, and how much it shines.
 */
/** In the order of their numbers in the packs of models. The model tools have the same list. */
export const SURFACE_NAMES = [
    'none', 'plate', 'cast', 'sheet', 'tread', 'concrete', 'plaster', 'brick', 'stone', 'felt', 'tile', 'planks', 'canvas', 'rubber', 'glass',
    'cloth', 'leather', 'skin', 'fur', 'gravel',
    // Not in the packs. They fit models that do not say what they are made of: without courses, which those have in their pictures.
    'grain', 'rough',
    // Lies over all that is as big as a wall: clouds in its tone, runs of the rain in its gloss.
    'stains',
] as const;
export type SurfaceName = typeof SURFACE_NAMES[number];
export const SURFACE_NUMBER = Object.fromEntries(SURFACE_NAMES.map((name, i) => [name, i])) as Record<SurfaceName, number>;
/** Texels along the edge of a tile. */
export const TILE_SIZE = 128;
/** What a texel can say: share by which it is lighter or darker, and slope to both sides. */
export const TONE_RANGE = 0.35, SLOPE_RANGE = 0.8;
/** One spot of a surface. */
interface Spot {
    /** Share by which it is lighter (> 0) or darker. */
    tone: number;
    /** Height in centimetres. */
    height: number;
    /** -1 dull .. 1 shiny, 0 = as the paint says. Of bricks: how much of the spot is mortar, 0..1. */
    gloss: number;
    /** Two patterns of their own, 0..1, instead of the slopes of what is flat anyway. */
    more?: readonly [number, number];
}
type Painter = (u: number, v: number) => Spot;
interface Recipe {
    /** Metres that a tile covers. */
    span: number;
    /** How much steeper than in life it is drawn, so that one sees it. */
    relief: number;
    paint: (span: number) => Painter;
}
const TAU = Math.PI * 2;
const wrap = (i: number, n: number): number => ((i % n) + n) % n;
const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp = (v: number, low = 0, high = 1): number => Math.min(high, Math.max(low, v));
const step = (from: number, to: number, v: number): number => smooth(clamp((v - from) / (to - from)));
/** 0..1, always the same for the same numbers. */
function chance(x: number, y: number, seed: number): number {
    let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed + 1, 0x9e3779b1);
    h = Math.imul(h ^ h >>> 15, 0x85ebca6b);
    h = Math.imul(h ^ h >>> 13, 0xc2b2ae35);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
/** Soft noise 0..1 with so many lumps along the tile. */
function lumps(u: number, v: number, countU: number, countV: number, seed: number): number {
    const x = u * countU, y = v * countV, i = Math.floor(x), j = Math.floor(y), s = smooth(x - i), t = smooth(y - j);
    const at = (a: number, b: number): number => chance(wrap(i + a, countU), wrap(j + b, countV), seed);
    return (at(0, 0) * (1 - s) + at(1, 0) * s) * (1 - t) + (at(0, 1) * (1 - s) + at(1, 1) * s) * t;
}
/** Several of them on top of each other, -1..1. */
function clouds(u: number, v: number, countU: number, countV: number, seed: number, octaves = 3): number {
    let sum = 0, weight = 1, total = 0;
    for (let i = 0; i < octaves; i++) {
        sum += (lumps(u, v, countU << i, countV << i, seed + i * 17) * 2 - 1) * weight;
        total += weight;
        weight *= 0.55;
    }
    return sum / total;
}
/** Way to the nearest and to the second nearest of scattered points, in cells, and the number of the nearest. */
function scatter(u: number, v: number, count: number, seed: number): [near: number, second: number, id: number] {
    const x = u * count, y = v * count, i = Math.floor(x), j = Math.floor(y);
    let near = 9, second = 9, id = 0;
    for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
            const cx = wrap(i + a, count), cy = wrap(j + b, count);
            const way = Math.hypot(i + a + chance(cx, cy, seed) - x, j + b + chance(cx, cy, seed + 1) - y);
            if (way < near) {
                second = near;
                near = way;
                id = cy * count + cx;
            }
            else if (way < second) {
                second = way;
            }
        }
    }
    return [near, second, id];
}
/** Thin straight scratches: how much of one is at this spot, 0..1. */
function scratches(seed: number, count: number, length: number, width: number): (u: number, v: number) => number {
    const lines = Array.from({ length: count }, (_, i) => {
        const angle = chance(i, 1, seed) * Math.PI, own = length * (0.4 + chance(i, 2, seed));
        return { x: chance(i, 3, seed), y: chance(i, 4, seed), dx: Math.cos(angle), dy: Math.sin(angle), half: own / 2, deep: 0.4 + 0.6 * chance(i, 5, seed) };
    });
    return (u, v) => {
        let most = 0;
        for (const { x, y, dx, dy, half, deep } of lines) {
            let a = u - x, b = v - y;
            a -= Math.round(a);
            b -= Math.round(b);
            const along = Math.abs(a * dx + b * dy), aside = Math.abs(a * dy - b * dx);
            if (along < half && aside < width) {
                most = Math.max(most, (1 - aside / width) * deep * step(half, half * 0.6, along));
            }
        }
        return most;
    };
}
/** Rows of blocks, every second one shifted by half: where in its block a spot is, in metres from the nearest edge, and which block. */
function courses(u: number, v: number, columns: number, rows: number, span: number, shift = 0.5): { aside: number; above: number; x: number; y: number; row: number; column: number } {
    const row = Math.floor(v * rows), across = u * columns + (row % 2 ? shift : 0), column = wrap(Math.floor(across), columns);
    const x = across - Math.floor(across), y = v * rows - row;
    return { aside: Math.min(x, 1 - x) * span / columns, above: Math.min(y, 1 - y) * span / rows, x, y, row, column };
}
const RECIPES: Record<SurfaceName, Recipe> = {
    none: { span: 2.56, relief: 0, paint: () => () => ({ tone: 0, height: 0, gloss: 0 }) },
    // Rolled steel below several coats of paint: hardly even, with traces of the brush, of rain and of boots.
    plate: {
        span: 2.56, relief: 3.2,
        paint: () => {
            const scratch = scratches(3, 26, 0.13, 0.006), chip = scratches(4, 34, 0.018, 0.009);
            return (u, v) => {
                const wide = clouds(u, v, 5, 5, 1, 3), run = clouds(u, v, 36, 5, 2, 2), fine = clouds(u, v, 42, 42, 5, 2), s = scratch(u, v), c = chip(u, v);
                return { tone: wide * 0.055 + run * 0.035 + fine * 0.035 + s * 0.16 - c * 0.2, height: wide * 0.55 + fine * 0.06 - c * 0.12, gloss: wide * 0.35 + run * 0.25 - c * 0.8 + s * 0.4 };
            };
        },
    },
    // Poured into sand: coarse skin, thick paint in its dents.
    cast: {
        span: 1.92, relief: 2.6,
        paint: () => (u, v) => {
            const wide = clouds(u, v, 5, 5, 11, 2), skin = clouds(u, v, 26, 26, 12, 3), pit = step(0.3, 0.12, scatter(u, v, 24, 13)[0]) * step(0.35, 0.75, lumps(u, v, 9, 9, 14));
            return { tone: wide * 0.045 + skin * 0.075 - pit * 0.12, height: wide * 0.4 + skin * 0.28 - pit * 0.3, gloss: skin * 0.3 - 0.15 };
        },
    },
    // Thin and rolled: it bulges a little between its rivets.
    sheet: {
        span: 2.56, relief: 3.2,
        paint: () => {
            const scratch = scratches(23, 18, 0.1, 0.006);
            return (u, v) => {
                const bulge = clouds(u, v, 4, 6, 21, 2), run = clouds(u, v, 44, 4, 22, 3), s = scratch(u, v);
                return { tone: bulge * 0.03 + run * 0.06 + s * 0.12, height: bulge * 1.1, gloss: run * 0.4 + bulge * 0.3 };
            };
        },
    },
    // Chequer plate: small bars that stand across each other, worn bright by boots.
    tread: {
        span: 0.96, relief: 1.6,
        paint: () => (u, v) => {
            const count = 12, x = u * count, y = v * count, i = Math.floor(x), j = Math.floor(y), a = x - i - 0.5, b = y - j - 0.5, side = (i + j) % 2 ? 1 : -1;
            const along = (a + side * b) * Math.SQRT1_2, aside = (a - side * b) * Math.SQRT1_2, bar = clamp((1 - Math.hypot(along / 0.46, aside / 0.15)) * 3);
            const worn = clouds(u, v, 3, 3, 31, 2);
            return { tone: bar * (0.16 + worn * 0.08) - 0.05 + worn * 0.04, height: bar * 0.55, gloss: bar * 0.7 - 0.2 };
        },
    },
    // Poured between boards of 15 cm that have left their edges and their grain, with pores and the marks of water.
    concrete: {
        span: 2.4, relief: 1.5,
        paint: () => (u, v) => {
            const rows = 16, row = Math.floor(v * rows), y = v * rows - row, own = chance(row, 0, 41) - 0.5, joint = step(0.1, 0.0, Math.min(y, 1 - y));
            const grain = clouds(u, v, 6, 96, 42 + row % 5, 2), wide = clouds(u, v, 4, 4, 47, 3), run = Math.max(0, clouds(u, v, 22, 2, 48, 2)), pore = step(0.2, 0.08, scatter(u, v, 30, 49)[0]) * step(0.5, 0.8, lumps(u, v, 12, 12, 51));
            return { tone: own * 0.07 + grain * 0.03 + wide * 0.05 - run * 0.06 - joint * 0.1 - pore * 0.2, height: own * 0.35 + grain * 0.08 - joint * 0.35 - pore * 0.5, gloss: 0 };
        },
    },
    // Rubbed smooth by hand, a hair crack here and there.
    plaster: {
        span: 2.56, relief: 2,
        paint: () => {
            const crack = scratches(63, 9, 0.12, 0.006);
            return (u, v) => {
                const wide = clouds(u, v, 5, 5, 61, 3), sand = clouds(u, v, 50, 50, 62, 1), run = Math.max(0, clouds(u, v, 26, 3, 64, 2)), c = crack(u + clouds(u, v, 9, 9, 65, 1) * 0.012, v);
                return { tone: wide * 0.05 + sand * 0.03 - run * 0.035 - c * 0.14, height: wide * 0.5 + sand * 0.09 - c * 0.2, gloss: 0 };
            };
        },
    },
    // Bricks of 24 by 7 cm with joints of a centimetre. Eight and twenty-four of them fill the tile.
    brick: {
        span: 2, relief: 1.5,
        paint: (span) => (u, v) => {
            const { aside, above, row, column } = courses(u, v, 8, 24, span), edge = Math.min(aside, above), mortar = step(0.0125, 0.003, edge + (lumps(u, v, 60, 60, 71) - 0.5) * 0.004);
            const own = chance(column, row, 72) - 0.5, burnt = chance(column, row, 73) > 0.9 ? -0.12 : 0, skin = clouds(u, v, 40, 40, 74, 2);
            return { tone: (own * 0.2 + burnt + skin * 0.06) * (1 - mortar) + mortar * skin * 0.05, height: (0.7 + own * 0.25 + skin * 0.08) * (1 - mortar), gloss: mortar };
        },
    },
    // Hewn blocks of 40 by 20 cm.
    stone: {
        span: 2.4, relief: 1.4,
        paint: (span) => (u, v) => {
            const { aside, above, row, column } = courses(u, v, 6, 12, span), edge = Math.min(aside, above), joint = step(0.014, 0.004, edge + (lumps(u, v, 40, 40, 81) - 0.5) * 0.008), round = step(0, 0.035, edge);
            const own = chance(column, row, 82) - 0.5, skin = clouds(u, v, 24, 24, 83, 3), wide = clouds(u, v, 5, 5, 84, 2);
            return { tone: own * 0.13 + skin * 0.06 + wide * 0.03 - joint * 0.2, height: round * 0.9 + skin * 0.35 + own * 0.3 - joint * 0.4, gloss: 0 };
        },
    },
    // Roofing felt with its grains.
    felt: {
        span: 1.92, relief: 2,
        paint: () => (u, v) => {
            const wide = clouds(u, v, 4, 4, 91, 3), sand = clouds(u, v, 64, 64, 92, 1), bubble = step(0.45, 0.1, scatter(u, v, 5, 93)[0]);
            return { tone: wide * 0.07 + sand * 0.08, height: sand * 0.1 + bubble * 0.6 + wide * 0.3, gloss: bubble * 0.2 };
        },
    },
    // Pantiles of 30 cm, each one lies on the one below. v runs down the roof.
    tile: {
        span: 2.4, relief: 1.1,
        paint: () => (u, v) => {
            const x = u * 8, y = v * 8, column = Math.floor(x), row = Math.floor(y), a = x - column, b = y - row, odd = chance(column, row, 103), own = chance(column, row, 101) - 0.5 + (odd > 0.92 ? -0.55 : odd < 0.05 ? 0.4 : 0), skin = clouds(u, v, 30, 30, 102, 2);
            const wave = Math.sin(a * TAU) * 0.5 + 0.5, seam = step(0.045, 0.0, Math.min(a, 1 - a)), lip = step(0.93, 0.99, b), below = step(0.16, 0.0, b);
            return { tone: own * 0.2 + skin * 0.05 + (wave - 0.5) * 0.08 - seam * 0.1 - below * 0.2 + lip * 0.08, height: wave * 2.6 + b * 1.8 + skin * 0.1 - seam * 0.6, gloss: 0 };
        },
    },
    // Boards of 15 cm along u, nailed at their ends.
    planks: {
        span: 2.4, relief: 1.4,
        paint: () => (u, v) => {
            const rows = 16, row = Math.floor(v * rows), y = v * rows - row, begin = chance(row, 0, 111), x = wrap(u - begin, 1), own = chance(row, x < 0.5 ? 1 : 2, 112) - 0.5;
            const end = Math.min(x, 1 - x, Math.abs(x - 0.5)) * 2.4, gap = Math.max(step(0.1, 0.02, Math.min(y, 1 - y)), step(0.012, 0.003, end));
            const grain = clouds(u, v, 5, 112, 113 + row % 7, 2), knot = step(0.5, 0.1, scatter(u, v, 7, 114)[0]) * (chance(row, 3, 115) > 0.6 ? 1 : 0);
            const nail = end > 0.02 && end < 0.045 && Math.min(Math.abs(y - 0.25), Math.abs(y - 0.75)) < 0.07 ? 1 : 0;
            return { tone: own * 0.16 + grain * 0.09 - gap * 0.3 - knot * 0.1 - nail * 0.22, height: own * 0.25 + grain * 0.12 - gap * 0.9, gloss: 0 };
        },
    },
    // Heavy cloth that hangs over something, with a few long folds.
    canvas: {
        span: 2.56, relief: 1.5,
        paint: () => (u, v) => {
            const bend = clouds(u, v, 3, 3, 121, 2) * 0.09, fold = clouds(u + bend, v - bend, 9, 3, 122, 2), cross = clouds(u - bend, v + bend, 4, 8, 123, 2), wide = clouds(u, v, 4, 4, 124, 2), weave = clouds(u, v, 64, 64, 125, 1);
            return { tone: wide * 0.05 + weave * 0.045 + fold * 0.05, height: fold * 1.7 + cross * 0.9, gloss: 0 };
        },
    },
    rubber: {
        span: 1.28, relief: 2,
        paint: () => (u, v) => {
            const wide = clouds(u, v, 5, 5, 131, 2), sand = clouds(u, v, 48, 48, 132, 2);
            return { tone: wide * 0.06 + sand * 0.05, height: sand * 0.08 + wide * 0.15, gloss: -1 };
        },
    },
    // Panes that are never quite flat: the sky runs across them in slanting bands.
    glass: {
        span: 2.56, relief: 2,
        paint: () => (u, v) => {
            const bend = clouds(u, v, 3, 3, 141, 2), way = wrap((u + v) * 2 + bend * 0.12, 1), band = step(0.08, 0.13, way) * step(0.42, 0.37, way), thin = step(0.5, 0.52, way) * step(0.58, 0.56, way);
            return { tone: band * 0.2 + thin * 0.16 - 0.07 + bend * 0.04, height: bend * 0.5, gloss: 0.2 + band * 0.5 };
        },
    },
    cloth: {
        span: 0.96, relief: 1.6,
        paint: () => (u, v) => {
            const bend = clouds(u, v, 4, 4, 151, 1) * 0.07, fold = clouds(u + bend, v + bend * 0.5, 10, 4, 152, 2), cross = clouds(u, v + bend, 5, 9, 153, 2), weave = clouds(u, v, 48, 48, 154, 1);
            return { tone: fold * 0.09 + cross * 0.04 + weave * 0.05, height: fold * 0.9 + cross * 0.45, gloss: 0 };
        },
    },
    leather: {
        span: 0.64, relief: 1.4,
        paint: () => (u, v) => {
            const [near, second] = scatter(u, v, 22, 161), crease = step(0.16, 0.02, second - near), wide = clouds(u, v, 5, 5, 162, 2);
            return { tone: wide * 0.08 - crease * 0.12, height: wide * 0.25 - crease * 0.12, gloss: 0.3 + wide * 0.4 - crease * 0.5 };
        },
    },
    skin: {
        span: 0.64, relief: 1,
        paint: () => (u, v) => {
            const wide = clouds(u, v, 6, 6, 171, 2), fine = clouds(u, v, 32, 32, 172, 1);
            return { tone: wide * 0.05 + fine * 0.025, height: wide * 0.15 + fine * 0.03, gloss: 0 };
        },
    },
    // Tufts that lie downwards.
    fur: {
        span: 0.64, relief: 1.2,
        paint: () => (u, v) => {
            const bend = clouds(u, v, 5, 3, 181, 2) * 0.05, tuft = clouds(u + bend, v, 34, 7, 182, 2), wide = clouds(u, v, 6, 5, 183, 2);
            return { tone: tuft * 0.14 + wide * 0.06, height: tuft * 0.35 + wide * 0.3, gloss: 0 };
        },
    },
    gravel: {
        span: 1.28, relief: 1.2,
        paint: () => (u, v) => {
            const [near, second, id] = scatter(u, v, 22, 191), gap = step(0.18, 0.02, second - near), own = chance(id, 7, 192) - 0.5;
            return { tone: own * 0.26 - gap * 0.2, height: (1 - near) * 2 - gap * 0.8, gloss: 0 };
        },
    },
    // Wood without joints. Its fibres run along v, up a post or a trunk.
    grain: {
        span: 1.92, relief: 1.2,
        paint: () => (u, v) => {
            const bend = clouds(u, v, 6, 2, 201, 2) * 0.02, fibre = clouds(u + bend, v, 64, 4, 202, 2), wide = clouds(u, v, 9, 2, 203, 2);
            return { tone: fibre * 0.075 + wide * 0.045, height: fibre * 0.16 + wide * 0.2, gloss: 0 };
        },
    },
    // Stone, render or sand, whatever its picture says.
    rough: {
        span: 2.56, relief: 1.7,
        paint: () => (u, v) => {
            const wide = clouds(u, v, 5, 5, 211, 3), skin = clouds(u, v, 34, 34, 212, 2), pore = step(0.22, 0.08, scatter(u, v, 30, 213)[0]) * step(0.5, 0.8, lumps(u, v, 11, 11, 214));
            return { tone: wide * 0.05 + skin * 0.05 - pore * 0.15, height: wide * 0.45 + skin * 0.2 - pore * 0.4, gloss: 0 };
        },
    },
    stains: {
        span: 10, relief: 0,
        paint: () => (u, v) => {
            const bend = clouds(u, v, 5, 7, 221, 2) * 0.006, broad = clouds(u + bend, v, 23, 3, 222, 2), thin = clouds(u + bend, v, 60, 4, 223, 1);
            // Spots of moss, damp and flaking paint, and soft noise that crosses its middle along lines that wander: cracks.
            const spots = lumps(u, v, 12, 12, 225) * 0.5 + lumps(u, v, 43, 43, 226) * 0.32 + lumps(u, v, 107, 107, 227) * 0.18, veins = lumps(u, v, 15, 15, 228) * 0.7 + lumps(u, v, 53, 53, 229) * 0.3;
            return { tone: clouds(u, v, 4, 4, 224, 4) * 0.35, height: 0, gloss: broad * 0.75 + thin * 0.5, more: [spots, veins] };
        },
    },
};
/** Metres that the tile of a surface covers, by number. */
export const SURFACE_SPANS: readonly number[] = SURFACE_NAMES.map((name) => RECIPES[name].span);
/** Four bytes per texel, one tile after the other: tone, slope along u and along v, gloss. 128 in the middle = nothing of it. */
export function paintSurfaces(names: readonly SurfaceName[] = SURFACE_NAMES): Uint8Array {
    const texels = TILE_SIZE * TILE_SIZE, result = new Uint8Array(texels * 4 * names.length), heights = new Float32Array(texels), tones = new Float32Array(texels), patterns: Spot['more'][] = [];
    const byte = (v: number): number => Math.round(127.5 + clamp(v, -1, 1) * 127);
    names.forEach((name, layer) => {
        const { span, relief, paint } = RECIPES[name], spotAt = paint(span), from = layer * texels * 4;
        let sum = 0;
        for (let i = 0; i < texels; i++) {
            const spot = spotAt((i % TILE_SIZE + 0.5) / TILE_SIZE, (Math.floor(i / TILE_SIZE) + 0.5) / TILE_SIZE);
            sum += tones[i] = spot.tone;
            heights[i] = spot.height;
            patterns[i] = spot.more;
            result[from + i * 4 + 3] = byte(spot.gloss);
        }
        // From afar, where only the mean is left, a surface has the colour its model gives it.
        const mean = sum / texels, slope = relief / (2 * span * 100 / TILE_SIZE);
        for (let y = 0; y < TILE_SIZE; y++) {
            for (let x = 0; x < TILE_SIZE; x++) {
                const i = y * TILE_SIZE + x, at = from + i * 4, row = y * TILE_SIZE;
                const right = heights[row + (x + 1) % TILE_SIZE], left = heights[row + (x + TILE_SIZE - 1) % TILE_SIZE];
                const above = heights[(y + 1) % TILE_SIZE * TILE_SIZE + x], below = heights[(y + TILE_SIZE - 1) % TILE_SIZE * TILE_SIZE + x];
                result[at] = byte((tones[i] - mean) / TONE_RANGE);
                const [first, second] = patterns[i] ?? [];
                result[at + 1] = byte(first === undefined ? (left - right) * slope / SLOPE_RANGE : first * 2 - 1);
                result[at + 2] = byte(second === undefined ? (below - above) * slope / SLOPE_RANGE : second * 2 - 1);
            }
        }
    });
    return result;
}
