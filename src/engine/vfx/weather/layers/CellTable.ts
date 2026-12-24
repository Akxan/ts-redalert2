import * as THREE from "three";
import { viewFrame } from "../../core/ViewFrame";
import { MAX_INSTANCES } from "./WeatherLayer";
/** Square pixels of the classic view that a tile covers. Numbers of things are given for a million of them. */
const TILE_PIXELS = 900;
/** Rows of the table, a picture may not be wider than this on every device. */
const ROW = 2048;
const MOST_CELLS = ROW * 2;
/** The numbers of the cells repeat after so many cells in both directions. */
const NUMBERS = 64;
/**
 * For the vertex shader of things that are scattered over the ground. `enterCell(index)` finds the cell a thing belongs
 * to, false if there is no such thing. Then `cell` is the corner of the cell in tiles, its number and its group, and `own`
 * the number of the thing itself. Things of different groups can have the same one.
 */
export const CELLS = `
uniform highp sampler2D uCells;
/** Things per cell, share of the cells that have the last one of them, tiles along the edge of a cell. */
uniform vec3 uCrowd;
vec4 cell;
uint own;
bool enterCell(int index) {
    int most = int(uCrowd.x + 0.5);
    int row = index / most;
    int number = index - row * most;
    cell = texelFetch(uCells, ivec2(row % ${ROW}, row / ${ROW}), 0);
    own = uint(cell.z + 0.5) * 4096u + uint(number);
    return number < most - 1 || fract(cell.z * 0.61803 + cell.w * 0.37) < uCrowd.y;
}`;
/** Part of the view in its pixels, y down. */
export interface SeenBox {
    left: number;
    right: number;
    top: number;
    bottom: number;
}
/**
 * The ground that is seen, in cells that lie still on the map. Whatever falls or floats is scattered within them, so that
 * every drop and flake stays where it is when the camera walks, turns or zooms.
 */
export class CellTable {
    readonly uniforms: { uCells: THREE.IUniform<THREE.DataTexture>; uCrowd: THREE.IUniform<THREE.Vector3> };
    private readonly data = new Float32Array(MOST_CELLS * 4);
    private count = 0;
    private hasChanged = false;
    /**
     * @param size Tiles of the map in both directions
     * @param edge Tiles along the edge of a cell: large enough to be few, small enough that little is drawn outside of the view
     */
    constructor(private readonly size: THREE.IUniform<THREE.Vector2>, private readonly edge: number) {
        const texture = new THREE.DataTexture(this.data, ROW, MOST_CELLS / ROW, THREE.RGBAFormat, THREE.FloatType);
        texture.colorSpace = THREE.NoColorSpace;
        texture.needsUpdate = true;
        this.uniforms = { uCells: { value: texture }, uCrowd: { value: new THREE.Vector3(1, 1, edge) } };
    }
    begin(): void {
        this.count = 0;
        this.hasChanged = false;
    }
    /**
     * Adds the cells below a part of the view.
     * @param shiftX Tiles that the whole group has floated since the match began
     * @param group Groups are scattered differently
     */
    add({ left, right, top, bottom }: SeenBox, shiftX: number = 0, shiftZ: number = 0, group: number = 0): void {
        const { edge } = this, { uToPixels: { value: p }, uToTiles: { value: t } } = viewFrame.uniforms, { x: width, y: depth } = this.size.value;
        const least = (a: number, b: number) => Math.min(left * a, right * a) + Math.min(top * b, bottom * b);
        const most = (a: number, b: number) => Math.max(left * a, right * a) + Math.max(top * b, bottom * b);
        const reachX = (Math.abs(p.x) + Math.abs(p.y)) * edge / 2, reachY = (Math.abs(p.z) + Math.abs(p.w)) * edge / 2;
        const firstX = Math.floor((Math.max(0, least(t.x, t.y)) - shiftX) / edge), lastX = Math.floor((Math.min(width, most(t.x, t.y)) - shiftX) / edge);
        const firstZ = Math.floor((Math.max(0, least(t.z, t.w)) - shiftZ) / edge), lastZ = Math.floor((Math.min(depth, most(t.z, t.w)) - shiftZ) / edge);
        for (let cz = firstZ; cz <= lastZ; cz++) {
            for (let cx = firstX; cx <= lastX && this.count < MOST_CELLS; cx++) {
                const x = cx * edge + shiftX, z = cz * edge + shiftZ, middleX = x + edge / 2, middleZ = z + edge / 2;
                const atX = middleX * p.x + middleZ * p.y, atY = middleX * p.z + middleZ * p.w;
                if (atX + reachX > left && atX - reachX < right && atY + reachY > top && atY - reachY < bottom) {
                    this.put(x, z, wrap(cx) + wrap(cz) * NUMBERS, group);
                }
            }
        }
    }
    /**
     * @param things Number of things for a million pixels of the map
     * @param groups Number of groups they are divided into
     * @param parts Instances that one thing is made of
     * @returns Number of instances of all cells together
     */
    end(things: number, groups: number = 1, parts: number = 1): number {
        if (this.hasChanged) {
            this.uniforms.uCells.value.needsUpdate = true;
        }
        const wanted = things * this.edge * this.edge * TILE_PIXELS / 1e6 / groups;
        if (!this.count || wanted <= 0) {
            return 0;
        }
        const perCell = Math.min(wanted, Math.max(1, Math.floor(MAX_INSTANCES / parts / this.count))), whole = Math.max(1, Math.ceil(perCell));
        this.uniforms.uCrowd.value.set(whole, perCell - whole + 1, this.edge);
        return whole * this.count * parts;
    }
    dispose(): void {
        this.uniforms.uCells.value.dispose();
    }
    private put(x: number, z: number, number: number, group: number): void {
        const { data } = this, at = this.count++ * 4;
        if (data[at] !== Math.fround(x) || data[at + 1] !== Math.fround(z) || data[at + 2] !== number || data[at + 3] !== group) {
            data[at] = x;
            data[at + 1] = z;
            data[at + 2] = number;
            data[at + 3] = group;
            this.hasChanged = true;
        }
    }
}
function wrap(value: number): number {
    return ((value % NUMBERS) + NUMBERS) % NUMBERS;
}
