import * as THREE from 'three';
import { createSolidMesh, skipMeasuring, SolidMaterial } from '@/engine/view3d/material/SolidMaterial';
import type { GroundModel } from '../../core/GroundModel';
import type { LightGrid } from '../../core/LightGrid';
import { rockMap } from '../RockMap';
import { noise, TILE } from './HeapField';
import { GRIT_FRAGMENT_SHADER, GRIT_VERTEX_SHADER } from './rubbleShader';
/** Numbers of a corner: its place, how high the grit lies there, how its surface rises, the light of the map. */
const FLOATS = 7;
/** Down to this height single stones lie on the ground, this high above it. */
const SINGLE = -9, FLAT = 1.5;
/** Holes that are deeper than this have blown the grit out: they show their own layers and rims, and this share of the rest of their depth is free of it. */
const OPEN = 8, BLOWN = 0.9;
/** Keeps the outermost corners on their own side of a wall. */
const INSIDE = 0.01;
/** The grit of one cell. */
export interface Grit {
    readonly cx: number;
    readonly cz: number;
    /** Height above the ground at every corner of its squares, row by row. */
    lies: Float32Array;
    /** What lay there before, nothing if there was none. */
    old?: Float32Array;
    /** Share of the way from there to `lies` that it has done, and how much later than others each corner begins. */
    grown: number;
    delays?: Float32Array;
}
/** No grit at all. */
export const NO_GRIT = -20;
/** Width in world units of the patches in which it comes up one after another, their share of the time, and from what height on it is there first. */
const PATCHES = 62, APART = 0.6, THICK = 16;
/** Height of the grit at a corner as it is shown now. */
export function gritNow({ lies, old, grown, delays }: Grit, corner: number): number {
    if (grown >= 1) {
        return lies[corner];
    }
    const share = Math.min(1, Math.max(0, (grown - (delays ? delays[corner] : 0)) / (1 - APART))), from = old ? old[corner] : NO_GRIT;
    return from + (lies[corner] - from) * share;
}
/** Grit runs out from below the falling rock: first where it lies high, last the thin tongues in the meadow, and everywhere in patches. */
export function findDelays({ cx, cz }: Grit, lies: Float32Array): Float32Array {
    const row = Math.round(Math.sqrt(lies.length)), step = TILE / (row - 1);
    return lies.map((lie, i) => {
        const thin = 1 - Math.min(1, Math.max(0, lie / THICK));
        return APART * (0.65 * thin + 0.35 * noise((cx * TILE + (i % row) * step) / PATCHES, (cz * TILE + Math.floor(i / row) * step) / PATCHES, 74));
    });
}
/** The same heights at the corners of more or fewer squares. */
export function spreadGrit(lies: Float32Array, squares: number): Float32Array {
    const old = Math.round(Math.sqrt(lies.length)) - 1, row = squares + 1, next = new Float32Array(row * row);
    for (let j = 0; j <= squares; j++) {
        for (let i = 0; i <= squares; i++) {
            const x = i / squares * old, z = j / squares * old, left = Math.min(old - 1, Math.floor(x)), back = Math.min(old - 1, Math.floor(z)), fx = x - left, fz = z - back, at = back * (old + 1) + left;
            next[j * row + i] = (lies[at] * (1 - fx) + lies[at + 1] * fx) * (1 - fz) + (lies[at + old + 1] * (1 - fx) + lies[at + old + 2] * fx) * fz;
        }
    }
    return next;
}
/** The gravel on a piece of the map: a skin over the ground that dips into it where the last stones lie. */
export class GritPatch {
    readonly mesh: THREE.Mesh;
    /** Snow, ice, water and dust on it, and how overgrown it is. */
    readonly cover = { value: new THREE.Vector4() };
    readonly old = { value: 0 };
    private readonly material: SolidMaterial;
    private cells: readonly Grit[] = [];
    /** Along the side of a cell. */
    private squares = 0;
    private values = new Float32Array(0);
    private buffer?: THREE.InterleavedBuffer;
    /**
     * @param view What all shaders of the 3D view share
     * @param detail How finely it is painted, 0..2
     */
    constructor(private readonly ground: GroundModel, private readonly light: LightGrid, view: Record<string, THREE.IUniform>, detail: number) {
        const { uPixel3, uNearer, uKnown, uTurn } = view;
        this.material = new SolidMaterial({
            vertex: GRIT_VERTEX_SHADER, fragment: GRIT_FRAGMENT_SHADER, uniforms: { uPixel3, uNearer, uKnown, uTurn, ...rockMap.uniforms, uCover: this.cover, uOld: this.old }, defines: { DETAIL: detail },
        });
        // Its few centimetres throw no shadow that one would miss.
        this.mesh = createSolidMesh(new THREE.BufferGeometry(), this.material, false);
        this.mesh.visible = false;
    }
    /** @param detail How finely it is painted, 0..2 */
    setGrain(detail: number): void {
        this.material.define('DETAIL', detail);
    }
    /**
     * Takes over the grit of these cells.
     * @param squares Of them along the side of a cell
     */
    build(cells: readonly Grit[], squares: number): void {
        const { mesh } = this, row = squares + 1, corners = row * row;
        this.cells = cells;
        this.squares = squares;
        this.values = new Float32Array(cells.length * corners * FLOATS);
        const buffer = this.buffer = new THREE.InterleavedBuffer(this.values, FLOATS), geometry = skipMeasuring(new THREE.BufferGeometry());
        buffer.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0));
        geometry.setAttribute('aLie', new THREE.InterleavedBufferAttribute(buffer, 4, 3));
        const indices = new Uint16Array(cells.length * squares * squares * 6);
        let at = 0;
        cells.forEach((_, cell) => {
            for (let j = 0; j < squares; j++) {
                for (let i = 0; i < squares; i++) {
                    // Divided along the same diagonal as the ground below.
                    const a = cell * corners + j * row + i, b = a + row;
                    indices.set([a, b, b + 1, a, b + 1, a + 1], at);
                    at += 6;
                }
            }
        });
        geometry.setIndex(new THREE.BufferAttribute(indices, 1));
        mesh.geometry.dispose();
        mesh.geometry = geometry;
        cells.forEach((_, cell) => this.place(cell));
    }
    /** Lays the grit of a cell, or of all of them, on the ground as it is now and in the light of now. */
    refresh(cell?: Grit): void {
        const index = cell ? this.cells.indexOf(cell) : -1;
        if (index >= 0) {
            this.place(index);
        }
        else if (!cell) {
            this.cells.forEach((_, i) => this.place(i));
        }
        this.buffer && (this.buffer.needsUpdate = true);
    }
    get isEmpty(): boolean {
        return !this.cells.length;
    }
    dispose(): void {
        this.mesh.geometry.dispose();
        this.mesh.removeFromParent();
        this.material.dispose();
    }
    private place(index: number): void {
        const { squares, values, ground } = this, grit = this.cells[index], { cx, cz } = grit, row = squares + 1, step = TILE / squares, first = index * row * row * FLOATS;
        const tint = this.light.tintAt((cx + 0.5) * TILE, (cz + 0.5) * TILE);
        for (let j = 0; j <= squares; j++) {
            for (let i = 0; i <= squares; i++) {
                const corner = j * row + i, at = first + corner * FLOATS, x = cx * TILE + i * step, z = cz * TILE + j * step;
                const ownX = i < squares ? x : x - INSIDE, ownZ = j < squares ? z : z - INSIDE;
                const lie = gritNow(grit, corner) - BLOWN * Math.max(0, -OPEN - (ground.relief?.(ownX, ownZ) ?? 0));
                values[at] = x;
                values[at + 1] = ground.groundY(ownX, ownZ) + (lie > SINGLE ? Math.max(FLAT, lie) : lie);
                values[at + 2] = z;
                values[at + 3] = lie;
                values[at + 6] = tint;
            }
        }
        for (let j = 0; j <= squares; j++) {
            for (let i = 0; i <= squares; i++) {
                const at = first + (j * row + i) * FLOATS, left = i ? -1 : 0, right = i < squares ? 1 : 0, back = j ? -1 : 0, front = j < squares ? 1 : 0;
                values[at + 4] = (values[at + right * FLOATS + 1] - values[at + left * FLOATS + 1]) / ((right - left) * step);
                values[at + 5] = (values[at + front * row * FLOATS + 1] - values[at + back * row * FLOATS + 1]) / ((front - back) * step);
            }
        }
    }
}
