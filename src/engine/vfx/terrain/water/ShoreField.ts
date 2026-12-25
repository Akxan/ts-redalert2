/** Samples along one side of a map cell. */
export const SHORE_SAMPLES = 4;
const TILE = 256;
const SPACING = TILE / SHORE_SAMPLES;
/** Map cells around the water that belong to the field. */
const MARGIN = 2;
const FAR = 1e6;
/** Water farther from the bank than this is open sea, all the same to the painter. */
const REACH = 2048;
/** What the field is made of, one value per map cell. */
export interface ShoreSource {
    width: number;
    height: number;
    contains(index: number): boolean;
    /** Share of water in one of the `SHORE_SAMPLES`² squares of a cell, 0..1. */
    waterAt(index: number, column: number, row: number): number;
    /** The land of a cell: 0 rock or wall with deep water in front of it, 1 flat beach. */
    softnessOf(index: number): number;
}
/** How far it is to the bank, all over the part of the map that has water. */
export interface ShoreField {
    /** First map cell of the field, and its size in cells. */
    left: number;
    top: number;
    columns: number;
    rows: number;
    /** World units to the bank, positive on the water and negative on land, `SHORE_SAMPLES` per cell. */
    distance: Float32Array;
    /** Softness of the nearest bank, 0..1. */
    softness: Float32Array;
    /** Share of water that the pictures of the map show, 0..1. */
    picture: Float32Array;
}
/** Some cells of the map. */
export type ShoreBox = Pick<ShoreField, "left" | "top" | "columns" | "rows">;
/**
 * The coast of the map runs along the pixels of its tile pictures. Here it becomes a smooth line
 * with the distance to it. Returns nothing for a map without water.
 */
export function createShoreField(source: ShoreSource): ShoreField | undefined {
    const box = findWater(source);
    return box && createField(source, box);
}
function createField(source: ShoreSource, box: ShoreBox): ShoreField {
    const width = box.columns * SHORE_SAMPLES;
    const height = box.rows * SHORE_SAMPLES;
    const { water, softness, land } = readCells(source, box, width, height);
    const cover = blur(water, width, height);
    const weight = blur(blur(land, width, height), width, height);
    const soft = blur(blur(softness, width, height), width, height);
    for (let i = 0; i < soft.length; i++) {
        soft[i] = weight[i] > 0.001 ? soft[i] / weight[i] : 0.5;
    }
    const distance = new Float32Array(cover.length).fill(FAR);
    const fixed = new Uint8Array(cover.length);
    for (let row = 0; row < height; row++) {
        for (let column = 0; column < width; column++) {
            const i = column + row * width;
            const way = Math.min(1, crossing(cover, i, column > 0 ? i - 1 : i, column < width - 1 ? i + 1 : i));
            const other = Math.min(1, crossing(cover, i, row > 0 ? i - width : i, row < height - 1 ? i + width : i));
            if (way < 1 || other < 1) {
                distance[i] = 1 / Math.hypot(way < 1 ? 1 / Math.max(way, 1e-3) : 0, other < 1 ? 1 / Math.max(other, 1e-3) : 0);
                fixed[i] = 1;
            }
        }
    }
    sweep(distance, soft, fixed, width, height);
    // Where the ways to two banks meet the distance has a crease, which open water must not show.
    const even = blur(blur(distance, width, height), width, height);
    for (let i = 0; i < distance.length; i++) {
        const near = Math.min(1, Math.max(0, distance[i] / 2 - 1));
        const value = Math.min(REACH, (distance[i] + (even[i] - distance[i]) * near) * SPACING);
        distance[i] = cover[i] > 0.5 ? value : -value;
    }
    return { ...box, distance, softness: soft, picture: water };
}
/** Cells around a new bank whose way to it can be another one now, and as many beyond them that have a say in that. */
const SEEN_FROM = Math.ceil(REACH / TILE);
/**
 * Some water of the map has become land. Works the field out anew around it.
 * @param cells Numbers of these cells
 * @returns The part of the field that has changed, in cells of the map
 */
export function changeShore(source: ShoreSource, field: ShoreField, cells: readonly number[]): ShoreBox {
    const right = field.left + field.columns, bottom = field.top + field.rows;
    const boxAround = (reach: number): ShoreBox => {
        const xs = cells.map((index) => index % source.width), ys = cells.map((index) => Math.floor(index / source.width));
        const left = Math.max(field.left, Math.min(...xs) - reach), top = Math.max(field.top, Math.min(...ys) - reach);
        return { left, top, columns: Math.min(right, Math.max(...xs) + reach + 1) - left, rows: Math.min(bottom, Math.max(...ys) + reach + 1) - top };
    };
    const changed = boxAround(SEEN_FROM), part = createField(source, boxAround(2 * SEEN_FROM));
    for (const name of ["distance", "softness", "picture"] as const) {
        for (let row = 0; row < changed.rows * SHORE_SAMPLES; row++) {
            const from = (changed.left - part.left) * SHORE_SAMPLES + ((changed.top - part.top) * SHORE_SAMPLES + row) * part.columns * SHORE_SAMPLES;
            const to = (changed.left - field.left) * SHORE_SAMPLES + ((changed.top - field.top) * SHORE_SAMPLES + row) * field.columns * SHORE_SAMPLES;
            field[name].set(part[name].subarray(from, from + changed.columns * SHORE_SAMPLES), to);
        }
    }
    return changed;
}
/** Distance to the bank at a place of the map, in world units. */
export function shoreAt(field: ShoreField, x: number, z: number): number {
    return sampleAt(field, field.distance, x, z);
}
/** Softness of the bank that is nearest to a place of the map, 0..1. */
export function softnessAt(field: ShoreField, x: number, z: number): number {
    return sampleAt(field, field.softness, x, z);
}
function sampleAt(field: ShoreField, values: Float32Array, x: number, z: number): number {
    const width = field.columns * SHORE_SAMPLES;
    const height = field.rows * SHORE_SAMPLES;
    const u = Math.min(width - 1.001, Math.max(0, x / SPACING - field.left * SHORE_SAMPLES - 0.5));
    const v = Math.min(height - 1.001, Math.max(0, z / SPACING - field.top * SHORE_SAMPLES - 0.5));
    const at = Math.floor(u) + Math.floor(v) * width;
    const across = u - Math.floor(u);
    const down = v - Math.floor(v);
    return (values[at] * (1 - across) + values[at + 1] * across) * (1 - down) +
        (values[at + width] * (1 - across) + values[at + width + 1] * across) * down;
}
function findWater(source: ShoreSource): ShoreBox | undefined {
    let left = Infinity;
    let top = Infinity;
    let right = -1;
    let bottom = -1;
    for (let index = 0; index < source.width * source.height; index++) {
        if (source.contains(index) && hasWater(source, index)) {
            const rx = index % source.width;
            const ry = Math.floor(index / source.width);
            left = Math.min(left, rx);
            right = Math.max(right, rx);
            top = Math.min(top, ry);
            bottom = Math.max(bottom, ry);
        }
    }
    if (right < 0) {
        return undefined;
    }
    left = Math.max(0, left - MARGIN);
    top = Math.max(0, top - MARGIN);
    return {
        left,
        top,
        columns: Math.min(source.width, right + MARGIN + 1) - left,
        rows: Math.min(source.height, bottom + MARGIN + 1) - top,
    };
}
function hasWater(source: ShoreSource, index: number): boolean {
    for (let row = 0; row < SHORE_SAMPLES; row++) {
        for (let column = 0; column < SHORE_SAMPLES; column++) {
            if (source.waterAt(index, column, row) > 0.5) {
                return true;
            }
        }
    }
    return false;
}
function readCells(source: ShoreSource, { left, top }: ShoreBox, width: number, height: number) {
    const water = new Float32Array(width * height);
    const land = new Float32Array(width * height);
    const softness = new Float32Array(width * height);
    for (let row = 0; row < height; row++) {
        const ry = top + Math.floor(row / SHORE_SAMPLES);
        for (let column = 0; column < width; column++) {
            const rx = left + Math.floor(column / SHORE_SAMPLES);
            const i = column + row * width;
            const index = nearestCell(source, rx, ry);
            water[i] = index < 0 ? 0 : source.waterAt(index, column % SHORE_SAMPLES, row % SHORE_SAMPLES);
            land[i] = 1 - water[i];
            softness[i] = index < 0 ? 0 : land[i] * source.softnessOf(index);
        }
    }
    return { water, land, softness };
}
/** The map ends in the middle of the sea: beyond its edge everything goes on like at the edge. */
function nearestCell(source: ShoreSource, rx: number, ry: number): number {
    const { width, height } = source;
    for (let ring = 0; ring <= MARGIN + 1; ring++) {
        for (let dy = -ring; dy <= ring; dy++) {
            for (let dx = -ring; dx <= ring; dx += Math.abs(dy) === ring ? 1 : Math.max(1, 2 * ring)) {
                const x = rx + dx;
                const y = ry + dy;
                if (x >= 0 && y >= 0 && x < width && y < height && source.contains(x + y * width)) {
                    return x + y * width;
                }
            }
        }
    }
    return -1;
}
/** Way from a sample to the coast between it and one of two neighbours, in samples. */
function crossing(cover: Float32Array, i: number, before: number, after: number): number {
    const own = cover[i] - 0.5;
    let way = 1;
    for (const next of [before, after]) {
        const other = cover[next] - 0.5;
        if (own > 0 !== other > 0) {
            way = Math.min(way, own / (own - other) || 0);
        }
    }
    return way;
}
/** Weighted mean of 3x3 samples, the edge repeats. */
function blur(values: Float32Array, width: number, height: number): Float32Array {
    const rows = new Float32Array(values.length);
    for (let row = 0; row < height; row++) {
        for (let column = 0; column < width; column++) {
            const i = column + row * width;
            rows[i] = (values[column ? i - 1 : i] + values[i] * 2 + values[column < width - 1 ? i + 1 : i]) / 4;
        }
    }
    const result = new Float32Array(values.length);
    for (let i = 0; i < values.length; i++) {
        result[i] = (rows[i < width ? i : i - width] + rows[i] * 2 + rows[i + width < values.length ? i + width : i]) / 4;
    }
    return result;
}
/**
 * Carries the distances away from the coast ("fast sweeping": |gradient| = 1, solved once towards
 * each corner of the field), and with them how soft the bank is that they come from.
 */
function sweep(distance: Float32Array, softness: Float32Array, fixed: Uint8Array, width: number, height: number): void {
    for (let pass = 0; pass < 4; pass++) {
        const right = (pass & 1) === 0;
        const down = (pass & 2) === 0;
        for (let j = 0; j < height; j++) {
            const row = down ? j : height - 1 - j;
            for (let k = 0; k < width; k++) {
                const column = right ? k : width - 1 - k;
                const i = column + row * width;
                if (fixed[i]) {
                    continue;
                }
                const a = column === 0 ? i + 1 : column === width - 1 ? i - 1 : distance[i - 1] < distance[i + 1] ? i - 1 : i + 1;
                const b = row === 0 ? i + width : row === height - 1 ? i - width : distance[i - width] < distance[i + width] ? i - width : i + width;
                const first = distance[a];
                const second = distance[b];
                const gap = Math.abs(first - second);
                const value = gap >= 1 ? Math.min(first, second) + 1 : (first + second + Math.sqrt(2 - gap * gap)) / 2;
                if (value < distance[i]) {
                    distance[i] = value;
                    const pull = Math.max(0, value - first);
                    const other = Math.max(0, value - second);
                    softness[i] = (softness[a] * pull + softness[b] * other) / (pull + other);
                }
            }
        }
    }
}
