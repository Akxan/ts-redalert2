import { FRAY, FRAY_SIZE, lodeAt, LODE_LEAST, LODE_MORE, noiseAt } from './oreNoise';
const TILE = 256;
/** World units between two places for a stone, and the direction of their rows: at an odd angle to the cells. */
interface Lattice {
    readonly step: number;
    readonly cos: number;
    readonly sin: number;
    /** How far a stone may lie from its place, as a share of the step. */
    readonly loose: number;
    readonly seed: number;
}
const LUMPS: Lattice = { step: 35, cos: Math.cos(0.54), sin: Math.sin(0.54), loose: 0.92, seed: 1201 };
const BOULDERS: Lattice = { step: 205, cos: Math.cos(1.13), sin: Math.sin(1.13), loose: 0.7, seed: 4409 };
/** Radius of the stones in world units: a metre is 51.2. */
export const LUMP_RADIUS = { least: 6, most: 23 } as const;
export const BOULDER_RADIUS = { least: 25, most: 42 } as const;
/** Richness from which on boulders lie there. */
const BOULDER_FROM = 0.62;
/** World units by which stones in the middle of a heap lie on others. */
export const PILE = 13;
/** Numbers per stone in the two lists of a cell. */
export const STONE_FLOATS = 3, STONE_BYTES = 12;
/** Of these the one by which a list is in order: by chance, so that any share of it from its beginning is as good as all of it. */
const ORDER = 6;
/** The stones of a cell. */
export interface StoneList {
    readonly count: number;
    /** x, y, z in the world. */
    readonly places: Float32Array;
    /** Radius, need, fray along x and z; three dice, share of metal; how high it is piled, three free ones. */
    readonly looks: Uint8Array;
}
export interface CellStones {
    readonly lumps: StoneList;
    readonly boulders: StoneList;
}
const NOTHING: StoneList = { count: 0, places: new Float32Array(0), looks: new Uint8Array(0) };
const dice = [0, 0, 0, 0];
/** Four numbers 0..255 for a place of a lattice, always the same ones. */
function roll(x: number, y: number, seed: number): void {
    let n = Math.imul(x + seed, 73856093) ^ Math.imul(y - seed, 19349663);
    n = Math.imul(n ^ n >>> 15, 2246822519);
    n = Math.imul(n ^ n >>> 13, 3266489917);
    n ^= n >>> 16;
    dice[0] = n & 255;
    dice[1] = n >>> 8 & 255;
    dice[2] = n >>> 16 & 255;
    dice[3] = n >>> 24;
}
interface Stone {
    x: number;
    z: number;
    radius: number;
    need: number;
    a: number;
    b: number;
    c: number;
    metal: number;
    pile: number;
    /** Where the fray moves the place that it looks at, 0..1 along x and z. */
    frayX: number;
    frayZ: number;
}
/**
 * All stones that a cell can have, as long as they need no more than `most`. They lie on a lattice that all cells share, thrown
 * off it by chance, close together in heaps along the lodes. Each has a number of its own, its need: it is there as soon as the
 * field is that rich around it, so a field thins out stone by stone.
 * @param heightAt Height of the map
 * @param liesAt How much lies at a place, with some room above it: stones that need more are left out
 */
export function layStones(rx: number, ry: number, most: number, heightAt: PlaceNumber, liesAt?: PlaceNumber): CellStones {
    return { lumps: layOut(rx, ry, most, LUMPS, heightAt, liesAt), boulders: most > BOULDER_FROM ? layOut(rx, ry, most, BOULDERS, heightAt, liesAt) : NOTHING };
}
type PlaceNumber = (x: number, z: number) => number;
function layOut(rx: number, ry: number, most: number, lattice: Lattice, heightAt: PlaceNumber, liesAt: PlaceNumber = () => 1): StoneList {
    const { step, cos, sin, loose, seed } = lattice, found: Stone[] = [], isLump = lattice === LUMPS;
    const middleX = (rx + 0.5) * TILE, middleZ = (ry + 0.5) * TILE;
    // The cell in the directions of the lattice.
    const u = (middleX * cos + middleZ * sin) / step, v = (middleZ * cos - middleX * sin) / step;
    const reach = TILE / 2 * (Math.abs(cos) + Math.abs(sin)) / step + 1;
    for (let j = Math.floor(v - reach); j <= v + reach; j++) {
        for (let i = Math.floor(u - reach); i <= u + reach; i++) {
            roll(i, j, seed);
            const [a, b, c, luck] = dice;
            const along = (i + 0.5 + (a / 255 - 0.5) * loose) * step, across = (j + 0.5 + (b / 255 - 0.5) * loose) * step;
            const x = along * cos - across * sin, z = along * sin + across * cos;
            if (Math.floor(x / TILE) !== rx || Math.floor(z / TILE) !== ry) {
                continue;
            }
            const lode = lodeAt(x, z), rich = LODE_LEAST + LODE_MORE * lode;
            roll(i, j, seed + 77);
            const size = dice[0] / 255;
            let need: number, pile = 0;
            if (isLump) {
                // They lie in heaps with trodden earth between them, and large ones only where there is much.
                need = Math.max(luck / 255 / (rich * (0.18 + 1.75 * lode)), 0.4 * size * size * size) + 0.012;
                pile = Math.min(1, Math.max(0, lode * 1.9 - 0.9));
            }
            else {
                need = luck > 118 ? 9 : (BOULDER_FROM + 0.4 * luck / 118) / Math.min(1.25, rich);
            }
            if (need >= Math.min(most, 1)) {
                continue;
            }
            const frayX = noiseAt(x, z, FRAY_SIZE, 0), frayZ = noiseAt(x, z, FRAY_SIZE, 1);
            if (need < liesAt(x + (frayX - 0.5) * FRAY, z + (frayZ - 0.5) * FRAY)) {
                const radius = isLump ? Math.min(1, size * (0.25 + 0.75 * size * size) * (0.6 + 0.6 * lode) + 0.12 * lode) : size;
                found.push({ x, z, radius, need, a: dice[1], b: dice[2], c: dice[3], metal: Math.min(1, 0.3 + 0.42 * lode + 0.6 * (c / 255 - 0.5)), pile, frayX, frayZ });
            }
        }
    }
    if (!found.length) {
        return NOTHING;
    }
    found.sort((one, other) => one.c - other.c);
    const places = new Float32Array(found.length * STONE_FLOATS), looks = new Uint8Array(found.length * STONE_BYTES);
    found.forEach(({ x, z, radius, need, a, b, c, metal, pile, frayX, frayZ }, i) => {
        places.set([x, heightAt(x, z), z], i * STONE_FLOATS);
        looks.set([radius * 255, Math.ceil(need * 255), frayX * 255, frayZ * 255, a, b, c, Math.max(0, metal) * 255, pile * 255], i * STONE_BYTES);
    });
    return { count: found.length, places, looks };
}
/** How many stones from the beginning of a list are drawn for a share of all: for the same share they are always the same ones. */
export function countOf({ count, looks }: StoneList, share: number): number {
    let low = 0, high = count;
    while (low < high) {
        const middle = low + high >> 1;
        if (looks[middle * STONE_BYTES + ORDER] < share * 256) {
            low = middle + 1;
        }
        else {
            high = middle;
        }
    }
    return low;
}
/** World units by which the fray moves a place, for the shader. */
export const STONE_FRAY = FRAY;
