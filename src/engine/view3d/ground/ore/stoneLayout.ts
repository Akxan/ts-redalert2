import { FRAY, FRAY_SIZE, lodeAt, LODE_LEAST, LODE_MORE, noiseAt, smoothstep } from './oreNoise';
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
/** Share of the places of the lattice that have a stone where there is no lode, and what the best one has on top of it. */
const HEAPS = { least: 0.18, more: 1.75 } as const;
/**
 * How far cells with poor lodes make up for it, 0 not at all, 1 completely: equal bails have to show about equally many stones.
 * `mean` is what a cell has on the average.
 */
const EVENS_OUT = { share: 0.9, mean: 0.46 } as const;
/** So many stones of a cell, taken by chance, lie there as soon as there is anything at all: the last bail has to be seen too. */
const ALWAYS = { count: 5, from: 0.008, step: 0.008 } as const;
/** The stones that are there first and go last: up to `from` completely, from `to` on they are like all others. Radius as a share of the largest lump. */
const FIRST = { from: 0.048, to: 0.07, radius: 0.45, metal: 0.92 } as const;
/** Richness from which on the largest lumps lie there, and boulders. */
const LARGEST_FROM = 0.75, BOULDER_FROM = 0.72;
/** World units by which stones in the middle of a heap lie on others. */
export const PILE = 13;
/** Numbers per stone in the two lists of a cell. */
export const STONE_FLOATS = 3, STONE_BYTES = 12;
/** Of these the one by which a list is in order: whoever draws only a share of it, from its beginning, leaves out what can hardly be seen. */
const ORDER = 9;
/** How much chance has a say in that, beside the size: a field without any small stones would look swept. */
const ORDER_CHANCE = 0.25;
/** The stones of a cell. */
export interface StoneList {
    readonly count: number;
    /** x, y, z in the world. */
    readonly places: Float32Array;
    /** Radius, need, fray along x and z; three dice, share of metal; how high it is piled, its place in the order, two free ones. */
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
    /** By which the first ones are chosen. */
    luck: number;
    lode: number;
    a: number;
    b: number;
    c: number;
    /** Whether it is poor or good ore, before the lode has its say. */
    grade: number;
    metal: number;
    pile: number;
    /** 0 for those that everybody draws, up to 1. */
    order: number;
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
    const { step, cos, sin, loose, seed } = lattice, all: Stone[] = [], isLump = lattice === LUMPS;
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
            const lode = lodeAt(x, z);
            roll(i, j, seed + 77);
            const size = dice[0] / 255;
            let need: number, pile = 0;
            if (isLump) {
                // They lie in heaps with trodden earth between them, and large ones only where there is much.
                need = Math.max(luck / 255 / (heapsOf(lode) * evenAt(x, z)), LARGEST_FROM * size * size * size) + 0.012;
                pile = Math.min(1, Math.max(0, lode * 1.9 - 0.9));
            }
            else {
                need = luck > 118 ? 9 : (BOULDER_FROM + 0.3 * luck / 118) / Math.min(1.25, LODE_LEAST + LODE_MORE * lode);
            }
            all.push({ x, z, radius: size, need, luck, lode, a: dice[1], b: dice[2], c: dice[3], grade: c, metal: 0, pile, order: 1, frayX: 0, frayZ: 0 });
        }
    }
    if (isLump) {
        all.sort((one, other) => one.luck - other.luck);
        for (let i = 0; i < Math.min(ALWAYS.count, all.length); i++) {
            all[i].need = Math.min(all[i].need, ALWAYS.from + ALWAYS.step * i);
            // No brown rock, and at the beginning of the list, so that no level of quality leaves them out.
            all[i].c *= 0.3;
            all[i].order = 0;
        }
    }
    const found = all.filter((stone) => {
        const { x, z, need, lode, radius: size } = stone;
        if (need >= Math.min(most, 1)) {
            return false;
        }
        stone.frayX = noiseAt(x, z, FRAY_SIZE, 0);
        stone.frayZ = noiseAt(x, z, FRAY_SIZE, 1);
        if (isLump) {
            // Where little lies, all of it is gold that can be seen from the usual distance.
            const first = 1 - smoothstep(FIRST.from, FIRST.to, need);
            stone.radius = Math.max(FIRST.radius * first * (0.7 + 0.3 * size), Math.min(1, size * (0.25 + 0.75 * size * size) * (0.6 + 0.6 * lode) + 0.12 * lode));
            stone.metal = FIRST.metal * first;
        }
        stone.order *= 1 - Math.sqrt(stone.radius) * (1 - ORDER_CHANCE) - stone.grade / 255 * ORDER_CHANCE;
        stone.metal = Math.max(stone.metal, Math.min(1, 0.3 + 0.42 * lode + 0.6 * (stone.grade / 255 - 0.5)));
        return need < liesAt(x + (stone.frayX - 0.5) * FRAY, z + (stone.frayZ - 0.5) * FRAY);
    });
    if (!found.length) {
        return NOTHING;
    }
    found.sort((one, other) => one.order - other.order);
    const places = new Float32Array(found.length * STONE_FLOATS), looks = new Uint8Array(found.length * STONE_BYTES);
    found.forEach(({ x, z, radius, need, a, b, c, metal, pile, order, frayX, frayZ }, i) => {
        places.set([x, heightAt(x, z), z], i * STONE_FLOATS);
        looks.set([radius * 255, Math.ceil(need * 255), frayX * 255, frayZ * 255, a, b, c, Math.max(0, metal) * 255, pile * 255, order * 255], i * STONE_BYTES);
    });
    return { count: found.length, places, looks };
}
/** Share of the places of the lattice that have a stone in a full field. More than 1 is as good as 1. */
function heapsOf(lode: number): number {
    return (LODE_LEAST + LODE_MORE * lode) * (HEAPS.least + HEAPS.more * lode);
}
/** By how much more stones there are, because the lodes pass the cells around a place by. Smooth, so that no border is seen. */
function evenAt(x: number, z: number): number {
    const cx = x / TILE - 0.5, cz = z / TILE - 0.5, left = Math.floor(cx), top = Math.floor(cz), right = cx - left, down = cz - top;
    return (evenOf(left, top) * (1 - right) + evenOf(left + 1, top) * right) * (1 - down) + (evenOf(left, top + 1) * (1 - right) + evenOf(left + 1, top + 1) * right) * down;
}
const evens = new Map<number, number>();
function evenOf(rx: number, ry: number): number {
    const key = rx + ry * 4096;
    let even = evens.get(key);
    if (even === undefined) {
        let sum = 0;
        for (let i = 0; i < 16; i++) {
            sum += Math.min(1, heapsOf(lodeAt((rx + ((i & 3) + 0.5) / 4) * TILE, (ry + ((i >> 2) + 0.5) / 4) * TILE)));
        }
        even = Math.pow(EVENS_OUT.mean / (sum / 16), EVENS_OUT.share);
        evens.set(key, even);
    }
    return even;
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
