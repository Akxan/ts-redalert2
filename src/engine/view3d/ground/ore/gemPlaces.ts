/**
 * Where the crystals of the map stand. They belong to the world and not to its cells: this lists them for one square of ground
 * after the other, always the same ones, together with how rich the ground has to be so that each of them is seen.
 */

/** World units along a square whose crystals are listed together. No crystal cares about its border. */
export const GEM_SQUARE = 256;
/** Numbers per stone in a list: place, slope of its axis against upright, height and radius in world units, look, chance of its own, least richness. */
export const GEM_STRIDE = 9;
export const GEM_X = 0, GEM_Z = 1, GEM_LEAN_X = 2, GEM_LEAN_Z = 3, GEM_HEIGHT = 4, GEM_RADIUS = 5, GEM_LOOK = 6, GEM_CHANCE = 7, GEM_LEAST = 8;
/** Looks from 0 on: sapphire, emerald, amethyst, ruby, and then the rock they break out of. */
export const GEM_COLORS = 4, GEM_ROCK = 4;
/** Stones that have come up through the same crack, one bunch after the other. */
export interface GemSquare {
    readonly count: number;
    readonly stones: Float32Array;
    /** Three numbers per bunch: its middle, and its first stone. */
    readonly bunches: Float32Array;
}
/** Bunches along one side of a square: about as far apart as the bites of a miner. */
const GRID = 4;
export const GEM_BUNCHES = GRID * GRID;
/** Height of the largest crystal, 1.2 m. */
const TALLEST = 61;
/** From this size on a bunch has lifted the rock around it. */
const LIFTS = 0.45;
/** Share of the bunches that send one or two crystals ahead, and their least richness: even the poorest cell shows that it has gems. */
const HAS_EARLY = 0.45, EARLY = 0.035;
/** Direction of the cracks, neither along the cells nor along the screen, and how far they turn away from it. */
const CRACK_ANGLE = 0.58, CRACK_TURN = 1.15;

/** Steady numbers from 0 to 1 for a spot of the map. */
export class SpotRandom {
    private state = 0;
    start(x: number, z: number, salt: number): this {
        let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1) ^ Math.imul(salt, 0x9e3779b1);
        h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
        h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
        this.state = h ^ (h >>> 16);
        return this;
    }
    next(): number {
        this.state = (this.state + 0x6d2b79f5) | 0;
        let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    /** From -1.5 to 1.5, mostly near 0. */
    middle(): number {
        return this.next() + this.next() + this.next() - 1.5;
    }
}
const random = new SpotRandom(), knots = new SpotRandom();

/** Smooth noise from 0 to 1 over the whole map. */
function broad(x: number, z: number, size: number, salt: number): number {
    const u = x / size, v = z / size, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
    const upper = knots.start(i, j, salt).next() * (1 - s) + knots.start(i + 1, j, salt).next() * s;
    const lower = knots.start(i, j + 1, salt).next() * (1 - s) + knots.start(i + 1, j + 1, salt).next() * s;
    return upper * (1 - t) + lower * t;
}

/** Colours come in patches that run into each other: 0 to 1 from the first one to the last one, and a little beyond. */
function mainColorAt(x: number, z: number): number {
    return (broad(x, z, 420, 2) - 0.5) * 2.1 + 0.5;
}
/** The look that most crystals around a place have. */
export function gemColorAt(x: number, z: number): number {
    return Math.floor(Math.min(0.999, Math.max(0, mainColorAt(x, z))) * GEM_COLORS);
}

const written: number[] = [];
let count = 0;
function put(x: number, z: number, leanX: number, leanZ: number, height: number, radius: number, look: number, chance: number, least: number): void {
    const at = count++ * GEM_STRIDE;
    written[at] = x;
    written[at + 1] = z;
    written[at + 2] = leanX;
    written[at + 3] = leanZ;
    written[at + 4] = height;
    written[at + 5] = radius;
    written[at + 6] = look;
    written[at + 7] = chance;
    written[at + 8] = least;
}

/** Lists the stones of a square of ground. */
export function listGems(squareX: number, squareZ: number): GemSquare {
    const bunches = new Float32Array(GEM_BUNCHES * 3), step = GEM_SQUARE / GRID, r = random;
    count = 0;
    for (let i = 0; i < GEM_BUNCHES; i++) {
        const gx = squareX * GRID + i % GRID, gz = squareZ * GRID + Math.floor(i / GRID), x = (gx + 0.5) * step, z = (gz + 0.5) * step;
        const main = mainColorAt(x, z), second = broad(x, z, 300, 3);
        r.start(gx, gz, 7);
        const angle = CRACK_ANGLE + (broad(x, z, 900, 1) - 0.5) * 2 * CRACK_TURN + r.middle() * 0.5, alongX = Math.cos(angle), alongZ = Math.sin(angle);
        const cx = x + (r.next() - 0.5) * step * 1.15, cz = z + (r.next() - 0.5) * step * 1.15;
        // Few bunches are large, most are small.
        const size = 0.3 + 0.7 * Math.pow(r.next(), 1.5), tall = TALLEST * size, half = 7 + 25 * size * (0.7 + 0.6 * r.next()), gap = 3 + 5 * size;
        // With a stranger here and there.
        const pick = r.next(), tint = pick < 0.78 ? main : pick < 0.92 ? (second - 0.5) * 2 + 0.5 : r.next();
        const color = Math.floor(Math.min(0.999, Math.max(0, tint)) * GEM_COLORS), other = r.next() < 0.25 ? Math.floor(r.next() * GEM_COLORS) : color;
        // Small bunches are wherever there is any ore, the large ones only where there is much of it.
        const least = 0.04 + 0.6 * r.next() * (0.4 + 0.6 * size) + 0.13 * size;
        bunches[i * 3] = cx;
        bunches[i * 3 + 1] = cz;
        bunches[i * 3 + 2] = count;
        const crystals = 4 + Math.floor(9 * size * (0.7 + 0.5 * r.next())), early = r.next() < HAS_EARLY ? 1 + Math.floor(2 * r.next()) : 0;
        for (let k = 0; k < crystals; k++) {
            const isFirst = k === 0, along = isFirst ? r.middle() * 0.2 : r.middle() * 0.9, side = isFirst ? r.middle() * 0.4 : (k & 1 ? 1 : -1) * (0.2 + 0.8 * r.next());
            const height = isFirst ? tall : tall * (0.26 + 0.6 * r.next()) * (1 - 0.4 * Math.min(1, Math.abs(along)));
            // They push each other aside, so they lean away from the crack and from the middle of the bunch.
            const outwards = side * (isFirst ? 0.25 : 0.25 + 0.5 * r.next()), forwards = along * 0.5 + r.middle() * 0.16;
            put(cx + alongX * along * half - alongZ * side * gap, cz + alongZ * along * half + alongX * side * gap,
                alongX * forwards - alongZ * outwards, alongZ * forwards + alongX * outwards,
                height, height * (0.14 + 0.09 * r.next()) + 1.6, r.next() < 0.85 ? color : other, r.next(),
                isFirst ? least + 0.04 : k <= early ? EARLY + EARLY * r.next() : least + 0.2 * r.next());
        }
        // What has lifted the rock has broken it into slabs, and they lean away from the crack too.
        const slabs = size > LIFTS ? 3 + Math.floor(4 * size) : 0;
        for (let k = 0; k < slabs; k++) {
            const along = ((k >> 1) + 0.5 * r.next()) / (slabs >> 1) * 2 - 0.9, side = k & 1 ? 1 : -1, wide = 9 + 15 * size * (0.5 + 0.7 * r.next());
            const away = gap + wide * (0.62 + 0.25 * r.next()), lean = side * (0.22 + 0.3 * r.next()), tilt = r.middle() * 0.18;
            put(cx + alongX * along * half * 1.05 - alongZ * side * away, cz + alongZ * along * half * 1.05 + alongX * side * away,
                alongX * tilt - alongZ * lean, alongZ * tilt + alongX * lean, wide * (0.5 + 0.35 * r.next()), wide, GEM_ROCK, r.next(), Math.max(0.02, least - 0.08));
        }
        const rubble = 2 + Math.floor(3 * r.next() + 2 * size);
        for (let k = 0; k < rubble; k++) {
            const turned = r.next() * Math.PI * 2, away = (0.5 + 0.8 * r.next()) * (half + 8), wide = 2.4 + 5.5 * r.next() * r.next();
            put(cx + Math.cos(turned) * away, cz + Math.sin(turned) * away, r.middle() * 0.6, r.middle() * 0.6,
                wide * (0.6 + 0.5 * r.next()), wide, GEM_ROCK, r.next(), least * (0.4 + 0.6 * r.next()));
        }
    }
    const stones = new Float32Array(count * GEM_STRIDE);
    for (let i = 0; i < stones.length; i++) {
        stones[i] = written[i];
    }
    return { count, stones, bunches };
}
