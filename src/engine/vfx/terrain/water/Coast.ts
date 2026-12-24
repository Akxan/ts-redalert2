import { TerrainType } from "@/engine/type/TerrainType";
import { Loose } from "@/game/breach/GroundPlan";
import { Hills } from "../../breach/road/roadNoise";
import { Surface, type GroundModel } from "../../core/GroundModel";
import { PART_CELLS, PART_COLUMNS, type TileParts } from "../TileParts";
import { SHORE_SAMPLES, type ShoreField, type ShoreSource } from "./ShoreField";
interface MapTile {
    rx: number;
    ry: number;
    terrainType: number;
}
/** Mask cells along one side of a sample of the shore field. */
const BLOCK = PART_CELLS / SHORE_SAMPLES;
const TILE = 256;
/** Samples that the shade of a bridge reaches beyond it on the side of the viewer. */
const SHADE_REACH = 1;
const SOFTNESS: Record<Surface, number> = {
    [Surface.Soil]: 0.6,
    [Surface.Grass]: 0.6,
    [Surface.Hard]: 0,
    [Surface.Rock]: 0,
    [Surface.Sand]: 1,
    [Surface.Snow]: 0.8,
    [Surface.Water]: 1,
};
/** Rock that has slid into the water has no straight bank: how many samples deep the water comes in between its stones at most, from which height of the noise on, and that noise. */
const WASHED = 1.5, DRY = 0.3, BAYS = new Hills(120, 61);
/** The coast of a map as the pictures of its tiles show it. A river goes on below its bridges. */
export class Coast implements ShoreSource {
    readonly width: number;
    readonly height: number;
    private wet: Uint8Array;
    constructor(private ground: GroundModel, tiles: readonly MapTile[], private parts: TileParts) {
        this.width = ground.width;
        this.height = ground.height;
        this.wet = new Uint8Array(this.width * this.height);
        for (const { rx, ry, terrainType } of tiles) {
            this.wet[rx + ry * this.width] = terrainType === TerrainType.Water ? 1 : 0;
        }
    }
    /** @returns Those of the cells that showed water and are land now, because rock has fallen there */
    dry(cells: readonly number[], { left, top, columns, rows, picture }: ShoreField): number[] {
        const { ground, wet, width } = this, stride = columns * SHORE_SAMPLES;
        return cells.filter((index) => {
            const column = (index % width) - left, row = Math.floor(index / width) - top;
            if (ground.looseOf(index) === Loose.None || column < 0 || row < 0 || column >= columns || row >= rows) {
                return false;
            }
            wet[index] = 0;
            const first = column * SHORE_SAMPLES + row * SHORE_SAMPLES * stride;
            for (let i = 0; i < SHORE_SAMPLES * SHORE_SAMPLES; i++) {
                if (picture[first + (i % SHORE_SAMPLES) + Math.floor(i / SHORE_SAMPLES) * stride] > 0) {
                    return true;
                }
            }
            return false;
        });
    }
    contains(index: number): boolean {
        return this.ground.contains(index);
    }
    waterAt(index: number, column: number, row: number): number {
        const { numbers, masks } = this.parts;
        const mask = this.ground.looseOf(index) === Loose.None ? numbers[index * 2] + numbers[index * 2 + 1] * 256 - 1 : -1;
        if (mask < 0) {
            return this.wet[index] || (this.ground.looseOf(index) === Loose.None ? 0 : this.washedAt(index, column, row));
        }
        const start = ((mask % PART_COLUMNS) + Math.floor(mask / PART_COLUMNS) * PART_COLUMNS * PART_CELLS) * PART_CELLS;
        const stride = PART_COLUMNS * PART_CELLS;
        let count = 0;
        for (let y = row * BLOCK; y < (row + 1) * BLOCK; y++) {
            for (let x = column * BLOCK; x < (column + 1) * BLOCK; x++) {
                count += masks[start + x + y * stride] === Surface.Water ? 1 : 0;
            }
        }
        return count / (BLOCK * BLOCK);
    }
    /** Share of water in a square of a cell with broken rock that lies at the water. */
    private washedAt(index: number, column: number, row: number): number {
        const { wet, width, height } = this, rx = index % width, ry = Math.floor(index / width), last = SHORE_SAMPLES - 1;
        const way = Math.min(
            rx > 0 && wet[index - 1] ? column : Infinity, rx < width - 1 && wet[index + 1] ? last - column : Infinity,
            ry > 0 && wet[index - width] ? row : Infinity, ry < height - 1 && wet[index + width] ? last - row : Infinity);
        if (way >= WASHED) {
            return 0;
        }
        const deep = Math.min(WASHED, 3.4 * (BAYS.at((rx + (column + 0.5) / SHORE_SAMPLES) * TILE, (ry + (row + 0.5) / SHORE_SAMPLES) * TILE) - DRY));
        return Math.min(1, Math.max(0, deep - way));
    }
    softnessOf(index: number): number {
        return SOFTNESS[this.ground.surfaceOf(index)];
    }
    /** Numbers of the tiles where a low bridge crosses the water. */
    findBridges({ left, top, columns, rows }: ShoreField): number[] {
        const bridges: number[] = [];
        for (let ry = top; ry < top + rows; ry++) {
            for (let rx = left; rx < left + columns; rx++) {
                const index = rx + ry * this.width;
                if (this.wet[index] && this.ground.surfaceOf(index) === Surface.Hard) {
                    bridges.push(index);
                }
            }
        }
        return bridges;
    }
}
/** How dark it is below bridges, 0..1 for every sample of the field. */
export function createShade({ left, top, columns, rows, distance }: ShoreField, bridges: number[], width: number): Float32Array {
    const stride = columns * SHORE_SAMPLES;
    const shade = new Float32Array(distance.length);
    for (const index of bridges) {
        const column = ((index % width) - left) * SHORE_SAMPLES;
        const row = (Math.floor(index / width) - top) * SHORE_SAMPLES;
        for (let y = row; y < Math.min(rows * SHORE_SAMPLES, row + SHORE_SAMPLES + SHADE_REACH); y++) {
            shade.fill(1, column + y * stride, Math.min(stride, column + SHORE_SAMPLES + SHADE_REACH) + y * stride);
        }
    }
    return shade;
}
