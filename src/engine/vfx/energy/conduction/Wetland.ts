import * as THREE from "three";
import { WATER_DROP } from "@/engine/view3d/ground/waterShader";
import { Liquid } from "@/game/event/ConductionEvent";
import { viewFrame } from "../../core/ViewFrame";
import type { Bed } from "./CurrentTree";
import { SEEN, type Step, type VoltContext } from "./tools";
const TILE = 256;
/** Cells from where a current goes in to the farthest one that it reaches. */
export const REACH = 4;
/** One more at every edge. */
const SIDE = REACH * 2 + 3;
/** World units from the bank in which it rather runs a little farther out. */
const BRINK = 12;
/** World units up a beach that the waves keep wet, for a flat one. */
const WASHED = 44;
/** Ground that the match calls wet and on which one sees no water. */
const DAMP = 0.3;
/** World units above the ground at which it runs through grass and over stones: on water and puddles it lies flat. */
const ABOVE = 9;
/** World units along which the land goes down to the water. */
const SLOPE = 40;
/** What the current of the moment runs over: water, puddles, mud and blood, as one sees them, and only where the match says that it gets. */
export class Wetland implements Bed {
    /** 0 = it does not get there, else 1 more than the number of the liquid. */
    private readonly cells = new Uint8Array(SIDE * SIDE);
    private left = 0;
    private top = 0;
    private y = 0;
    constructor(private readonly ctx: VoltContext) { }
    /** From now on it is about this current. @param y Height at which it went in, it may be below a bridge */
    enclose(path: readonly Step[], y: number): void {
        const { cells } = this, { rx, ry } = path[0].tile;
        this.left = rx - REACH - 1;
        this.top = ry - REACH - 1;
        this.y = y;
        cells.fill(0);
        for (const { tile, liquid } of path) {
            const at = this.indexOf(tile.rx, tile.ry);
            if (at >= 0) {
                cells[at] = liquid + 1;
            }
        }
    }
    carry(x: number, z: number): number {
        const at = this.indexOf(Math.floor(x / TILE), Math.floor(z / TILE)), kind = at < 0 ? 0 : this.cells[at];
        if (!kind) {
            return 0;
        }
        const bank = this.bankAt(x, z);
        if (bank > 0) {
            return bank > BRINK ? 1 : 0.9;
        }
        const { terrain, weather } = this.ctx, depth = terrain.waterAt(x, z);
        if (depth > 1) {
            return 0.95;
        }
        // The bank inside a cell of water is where it has to end.
        let carried = kind - 1 === Liquid.Wet ? DAMP : 0;
        if (bank > -WASHED) {
            carried = Math.max(carried, 0.6 * (1 + bank / WASHED));
        }
        if (depth > 0.3) {
            carried = Math.max(carried, 0.7);
        }
        const blood = terrain.bloodAt(x, z), mud = terrain.mudAt(x, z);
        if (blood > 0.2) {
            carried = Math.max(carried, 0.8 * blood);
        }
        if (mud > 0.4) {
            carried = Math.max(carried, 0.3 + 0.4 * mud);
        }
        return weather.wetness > 0.3 && kind - 1 !== SEEN ? Math.max(carried, 0.25 + 0.3 * weather.wetness) : carried;
    }
    /** Height of what one sees there from above, water or ground. */
    height(x: number, z: number): number {
        const { ground } = this.ctx, floor = ground.floorY(x, z, this.y);
        if (viewFrame.isSolid) {
            const bank = this.bankAt(x, z);
            if (bank > -SLOPE) {
                return floor - WATER_DROP * Math.min(1, 1 + bank / SLOPE);
            }
        }
        const pool = ground.poolDepth(x, z, floor);
        return floor + (pool > 0 ? pool : ABOVE);
    }
    /** Whether it is a river, a lake or the sea. */
    isOpen(x: number, z: number): boolean {
        return this.bankAt(x, z) > 0;
    }
    /** World units to the bank, below 0 on land. */
    bankAt(x: number, z: number): number {
        const { water: { shore }, ground } = this.ctx;
        if (!shore) {
            return ground.isWater(x, z, this.y) ? TILE : -TILE;
        }
        const { data, width, height } = shore.texture.image as unknown as { data: Uint16Array; width: number; height: number };
        const { x: left, y: top, z: across, w: along } = shore.area;
        const u = Math.min(width - 1.001, Math.max(0, ((x - left) / across) * width - 0.5)), column = Math.floor(u), right = u - column;
        const v = Math.min(height - 1.001, Math.max(0, ((z - top) / along) * height - 0.5)), row = Math.floor(v), down = v - row;
        const at = (column + row * width) * 4, below = at + width * 4, { fromHalfFloat } = THREE.DataUtils;
        const upper = fromHalfFloat(data[at]) * (1 - right) + fromHalfFloat(data[at + 4]) * right;
        return upper * (1 - down) + (fromHalfFloat(data[below]) * (1 - right) + fromHalfFloat(data[below + 4]) * right) * down;
    }
    private indexOf(rx: number, ry: number): number {
        const column = rx - this.left, row = ry - this.top;
        return column < 0 || row < 0 || column >= SIDE || row >= SIDE ? -1 : column + row * SIDE;
    }
}
