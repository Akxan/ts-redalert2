import * as THREE from 'three';
import { Paving, Surface, type GroundModel } from '@/engine/vfx/core/GroundModel';
import type { RiverFlow } from '@/engine/vfx/terrain/water/RiverFlow';
import { SHORE_SAMPLES, type ShoreBox, type ShoreField } from '@/engine/vfx/terrain/water/ShoreField';
import { straightenQuays } from './quays';
const TILE = 256;
/** Farther from the line than this a bank has no character. Only a town goes on behind it. */
const REACH = 520, TOWN_REACH = 1800;
/** Water farther from its banks is open, water nearer than the first value is sheltered. World units. */
const SHELTERED = 260, OPEN = 1500;
/** So far up the beach from the water the meadow finds enough of it, and so much farther at the best places. */
const LAWN = 235, LAWN_MORE = 240;
/** What openness loses with every cell towards a bay. */
const LOSS = 118;
/** Cells around a place that make it a town, and the shares of paved ones from which on it is one. */
const TOWN = 7, TOWN_SHARES = [0.1, 0.17] as const;
/** World units from the edge of a quay to the end of its paving. Behind it there are lawns. */
export const QUAY = 300;
/** The most that a byte of the current stands for. */
export const FASTEST_FLOW = 2;
export function ramp(value: number, from: number, to: number): number {
    const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
}
/** A random number from 0 to 1 that belongs to a place, the same in every match. */
export function chanceAt(x: number, z: number, salt: number): number {
    let n = Math.imul(x | 0, 73856093) ^ Math.imul(z | 0, 19349663) ^ Math.imul(salt | 0, 83492791);
    n = Math.imul(n ^ (n >>> 15), 2246822519);
    n = Math.imul(n ^ (n >>> 13), 3266489917);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
/** Smooth noise, 0..1. @param size World units from knot to knot */
export function noiseAt(x: number, z: number, size: number, salt: number): number {
    const u = x / size, v = z / size, column = Math.floor(u), row = Math.floor(v), fx = ramp(u - column, 0, 1), fz = ramp(v - row, 0, 1);
    return (chanceAt(column, row, salt) * (1 - fx) + chanceAt(column + 1, row, salt) * fx) * (1 - fz)
        + (chanceAt(column, row + 1, salt) * (1 - fx) + chanceAt(column + 1, row + 1, salt) * fx) * fz;
}
/** What a bank is like at a place, all from 0 to 1. */
export interface Trait {
    /** The land breaks off instead of running out into the water: an edge of earth, or a wall in a town. */
    edge: number;
    gravel: number;
    /** Reeds stand in the water and the meadow comes down to it. */
    green: number;
    town: number;
}
/**
 * The banks of a map differ from place to place: sand, gravel, meadows with reeds, edges of earth, walls in towns. Chosen by
 * the place alone, so that every player sees the same. As pictures for the shaders, and to be asked for whoever puts things there.
 */
export class BankTraits {
    /** The line of the coast as the 3D view shows it: like that of the map, but straight at the quays of a town. */
    readonly field: ShoreField;
    /**
     * `SHORE_SAMPLES` texels per cell, in one texture, as the shader of the land uses all the others that a graphics card has to know.
     * Layer 0: world units to the bank and its softness as in the field, openness of the water. Layer 1: edge, gravel, green, town.
     * Green is on the water how much grows there, and on land above 0.5 where the meadow comes down to it.
     */
    readonly picture: THREE.DataArrayTexture;
    /** One texel per cell: the current along x and z around 0.5. */
    readonly water: THREE.DataTexture;
    /** How open the water is, one value per cell of the field, 0..1. */
    readonly open: Float32Array;
    private readonly traits: Uint8Array;
    /** Distances of the map as they were when this was last worked out. */
    private readonly known: Float32Array;
    constructor(private readonly map: ShoreField, ground: GroundModel, flow: Pick<RiverFlow, 'ways'>) {
        this.known = map.distance.slice();
        const { columns, rows } = map, towns = findTowns(map, ground), field = this.field = straightenQuays(map, towns);
        this.open = findOpenness(field);
        this.traits = this.choose(towns);
        this.picture = createLayers(field, this.open, this.sow());
        const water = new Uint8Array(columns * rows * 4);
        for (let i = 0; i < this.open.length; i++) {
            water[i * 4] = Math.round(127.5 + flow.ways[i * 2] / FASTEST_FLOW * 127);
            water[i * 4 + 1] = Math.round(127.5 + flow.ways[i * 2 + 1] / FASTEST_FLOW * 127);
        }
        this.water = new THREE.DataTexture(water, columns, rows);
        this.water.magFilter = this.water.minFilter = THREE.LinearFilter;
        this.water.needsUpdate = true;
    }
    /** The character of the bank next to a place. */
    at(x: number, z: number, target: Trait): Trait {
        const { field: { left, top, columns, rows }, traits } = this, width = columns * SHORE_SAMPLES, height = rows * SHORE_SAMPLES;
        const column = Math.min(width - 1, Math.max(0, Math.floor((x / TILE - left) * SHORE_SAMPLES)));
        const row = Math.min(height - 1, Math.max(0, Math.floor((z / TILE - top) * SHORE_SAMPLES))), at = (column + row * width) * 4;
        target.edge = traits[at] / 255;
        target.gravel = traits[at + 1] / 255;
        target.green = traits[at + 2] / 255;
        target.town = traits[at + 3] / 255;
        return target;
    }
    openAt(x: number, z: number): number {
        const { field: { left, top, columns, rows }, open } = this;
        return open[Math.min(columns - 1, Math.max(0, Math.floor(x / TILE) - left)) + Math.min(rows - 1, Math.max(0, Math.floor(z / TILE) - top)) * columns];
    }
    /** Broken rock has fallen into the water: the bank runs around it now, and it is a bank of stones. */
    reshape(box: ShoreBox): void {
        const { map, known, field, traits } = this, { left, top, columns, rows, distance, softness } = map, width = columns * SHORE_SAMPLES, size = distance.length;
        const data = this.picture.image.data as unknown as Uint16Array, { toHalfFloat } = THREE.DataUtils, full = toHalfFloat(1), none = toHalfFloat(0);
        for (let row = Math.max(0, (box.top - top) * SHORE_SAMPLES); row < Math.min(rows, box.top - top + box.rows) * SHORE_SAMPLES; row++) {
            for (let column = Math.max(0, (box.left - left) * SHORE_SAMPLES); column < Math.min(columns, box.left - left + box.columns) * SHORE_SAMPLES; column++) {
                const i = column + row * width;
                if (distance[i] === known[i]) {
                    continue;
                }
                known[i] = field.distance[i] = distance[i];
                field.softness[i] = softness[i];
                data[i * 4] = toHalfFloat(distance[i]);
                data[i * 4 + 1] = toHalfFloat(softness[i]);
                if (Math.abs(distance[i]) < REACH) {
                    traits[i * 4] = traits[i * 4 + 2] = traits[i * 4 + 3] = 0;
                    traits[i * 4 + 1] = 255;
                    data.fill(none, (size + i) * 4, (size + i) * 4 + 4);
                    data[(size + i) * 4 + 1] = full;
                }
            }
        }
        this.picture.needsUpdate = true;
    }
    dispose(): void {
        this.picture.dispose();
        this.water.dispose();
    }
    /** The same for the shaders, with the lawns that grow where the map only knows a beach. */
    private sow(): Uint8Array {
        const { field: { left, top, columns, distance }, traits } = this, width = columns * SHORE_SAMPLES, sown = traits.slice(), spacing = TILE / SHORE_SAMPLES;
        for (let i = 0; i < distance.length; i++) {
            // An edge of earth is held by the roots of a meadow, it goes on to the very end.
            const way = distance[i], edge = traits[i * 4 + 3] < 40 ? traits[i * 4] / 255 : 0, green = Math.max(traits[i * 4 + 2] / 255, edge);
            if (green > 0 && way <= 0) {
                const x = (left * SHORE_SAMPLES + i % width + 0.5) * spacing, z = (top * SHORE_SAMPLES + Math.floor(i / width) + 0.5) * spacing;
                const lawn = LAWN + LAWN_MORE * ramp(noiseAt(x, z, 1100, 10), 0.45, 0.7), grows = green * ramp(way, -lawn, 85 - lawn) + (noiseAt(x, z, 300, 7) * 0.76 + noiseAt(x, z, 130, 8) * 0.24 - 0.5) * 0.9 * Math.min(1, 1.6 * green) * (1 - edge * ramp(way, -150, -60)) - 0.5 * ramp(way, -34, -8) * (1 - edge);
                sown[i * 4 + 2] = green > 0.1 ? Math.min(1, Math.max(0, grows)) * 255 : 0;
            }
        }
        return sown;
    }
    private choose(towns: Float32Array): Uint8Array {
        const { field: { left, top, columns, distance, softness }, open } = this, width = columns * SHORE_SAMPLES;
        const traits = new Uint8Array(distance.length * 4), spacing = TILE / SHORE_SAMPLES;
        for (let i = 0; i < distance.length; i++) {
            const column = i % width, row = Math.floor(i / width), way = distance[i], cell = Math.floor(column / SHORE_SAMPLES) + Math.floor(row / SHORE_SAMPLES) * columns;
            if (way > REACH || way < -TOWN_REACH || softness[i] < 0.25 || (way < -REACH && !towns[cell])) {
                continue;
            }
            const x = (left * SHORE_SAMPLES + column + 0.5) * spacing, z = (top * SHORE_SAMPLES + row + 0.5) * spacing;
            const calm = 1 - ramp(open[cell], 0.2, 0.7), town = ramp(towns[cell] + (noiseAt(x, z, 420, 9) - 0.5) * 0.04, ...TOWN_SHARES);
            traits[i * 4 + 3] = town * 255;
            if (way < -REACH) {
                continue;
            }
            const gravel = ramp(noiseAt(x, z, 1650, 1) * 0.8 + noiseAt(x, z, 390, 2) * 0.2, 0.55, 0.68) * (1 - town);
            const growth = noiseAt(x, z, 1240, 3) * 0.75 + noiseAt(x, z, 360, 4) * 0.25;
            const green = ramp(growth, 0.45, 0.57) * (0.45 + 0.55 * calm) * (1 - town) * (1 - gravel);
            // The waves of open water would have eaten an edge of earth long ago.
            const edge = ramp(noiseAt(x, z, 1450, 5) * 0.85 + noiseAt(x, z, 330, 6) * 0.15, 0.6, 0.66) * (1 - gravel) * ramp(calm, 0.1, 0.5);
            traits[i * 4] = Math.max(edge, ramp(town, 0.45, 0.55)) * 255;
            traits[i * 4 + 1] = gravel * 255;
            traits[i * 4 + 2] = green * 255;
        }
        return traits;
    }
}
/** @param open One value per cell @param sown Edge, gravel, green and town, a byte each */
function createLayers({ columns, rows, distance, softness }: ShoreField, open: Float32Array, sown: Uint8Array): THREE.DataArrayTexture {
    const width = columns * SHORE_SAMPLES, height = rows * SHORE_SAMPLES, size = width * height, data = new Uint16Array(size * 8), { toHalfFloat } = THREE.DataUtils;
    const shares = Uint16Array.from({ length: 256 }, (_, i) => toHalfFloat(i / 255));
    for (let i = 0; i < size; i++) {
        const u = Math.min(columns - 1, Math.max(0, (i % width + 0.5) / SHORE_SAMPLES - 0.5)), v = Math.min(rows - 1, Math.max(0, (Math.floor(i / width) + 0.5) / SHORE_SAMPLES - 0.5));
        const column = Math.min(columns - 2, Math.floor(u)), row = Math.min(rows - 2, Math.floor(v)), at = column + row * columns, fx = u - column, fz = v - row;
        data[i * 4] = toHalfFloat(distance[i]);
        data[i * 4 + 1] = toHalfFloat(softness[i]);
        data[i * 4 + 2] = toHalfFloat((open[at] * (1 - fx) + open[at + 1] * fx) * (1 - fz) + (open[at + columns] * (1 - fx) + open[at + columns + 1] * fx) * fz);
        for (let k = 0; k < 4; k++) {
            data[(size + i) * 4 + k] = shares[sown[i * 4 + k]];
        }
    }
    const texture = new THREE.DataArrayTexture(data, width, height, 2);
    texture.type = THREE.HalfFloatType;
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
}
/** Wide water is open as far as its bays, which lie the more sheltered the deeper they go into the land. */
function findOpenness({ columns, rows, distance }: ShoreField): Float32Array {
    const open = new Float32Array(columns * rows), stride = columns * SHORE_SAMPLES, middle = SHORE_SAMPLES / 2;
    for (let i = 0; i < open.length; i++) {
        open[i] = Math.max(0, distance[((i % columns) * SHORE_SAMPLES + middle) + (Math.floor(i / columns) * SHORE_SAMPLES + middle) * stride]);
    }
    const pull = (i: number, other: number, loss: number) => (open[i] = Math.max(open[i], open[other] - loss));
    for (let i = 0; i < open.length; i++) {
        i % columns && pull(i, i - 1, LOSS);
        i >= columns && pull(i, i - columns, LOSS);
        i >= columns && i % columns && pull(i, i - columns - 1, LOSS * Math.SQRT2);
        i >= columns && (i + 1) % columns && pull(i, i - columns + 1, LOSS * Math.SQRT2);
    }
    for (let i = open.length - 1; i >= 0; i--) {
        (i + 1) % columns && pull(i, i + 1, LOSS);
        i + columns < open.length && pull(i, i + columns, LOSS);
        i + columns < open.length && (i + 1) % columns && pull(i, i + columns + 1, LOSS * Math.SQRT2);
        i + columns < open.length && i % columns && pull(i, i + columns - 1, LOSS * Math.SQRT2);
    }
    return open.map((value) => Math.min(1, Math.max(0, (value - SHELTERED) / (OPEN - SHELTERED))));
}
/** Share of paved ground around every cell of the field, bridges do not count. */
function findTowns({ left, top, columns, rows }: ShoreField, ground: GroundModel): Float32Array {
    // Sums over all cells above and to the left, so that the sum of any square takes four of them.
    const wide = columns + 2 * TOWN + 1, high = rows + 2 * TOWN + 1, paved = new Uint32Array(wide * high), land = new Uint32Array(wide * high);
    for (let row = 1; row < high; row++) {
        for (let column = 1, pavedHere = 0, landHere = 0; column < wide; column++) {
            const rx = left - TOWN + column - 1, ry = top - TOWN + row - 1, index = rx + ry * ground.width, at = column + row * wide;
            if (rx >= 0 && ry >= 0 && rx < ground.width && ry < ground.height && ground.contains(index) && ground.surfaceOf(index) !== Surface.Water) {
                landHere++;
                pavedHere += Number(ground.surfaceOf(index) === Surface.Hard && ground.pavingOf(index) !== Paving.LowBridge);
            }
            paved[at] = paved[at - wide] + pavedHere;
            land[at] = land[at - wide] + landHere;
        }
    }
    const share = new Float32Array(columns * rows), side = 2 * TOWN + 1;
    const sum = (sums: Uint32Array, at: number) => sums[at + side + side * wide] - sums[at + side] - sums[at + side * wide] + sums[at];
    for (let i = 0; i < share.length; i++) {
        const at = i % columns + Math.floor(i / columns) * wide, count = sum(land, at);
        share[i] = count ? sum(paved, at) / count : 0;
    }
    return share;
}
