import type { DataTexture } from "three";
import type { GroundModel } from "../core/GroundModel";
import { type LandSheet, SHEET_CELL as CELL, SHEET_CELLS, sheetOf } from "../terrain/paint/LandSheet";
/** Cells along the side of a tile. */
export const MARK_CELLS = SHEET_CELLS;
const CHANNELS = 4;
const UPLOAD_SECONDS = 0.1;
/** Rows that fade per frame. */
const ROWS_PER_UPDATE = 24;
/** Changed rows that are sent one by one. When there are more, the whole texture is sent, with the snow on its other half. */
const MAX_PARTS = 160;
/** What the weather and the fight leave on the ground, the channels of the texture. */
export enum Mark {
    /** Broken ice. */
    Broken = 0,
    /** Grass that a tornado has laid flat, and what it has scattered. */
    Swept = 1,
    /** The way the tornado took there, 0.5 = none. */
    TurnX = 2,
    TurnZ = 3
}
/** Marks on the whole map that stay when the view moves away, four cells per tile. They lie on one half of a texture, see `markPlace`. */
export class MarkMap {
    readonly texture: DataTexture;
    private readonly sheet: LandSheet;
    private readonly width: number;
    private readonly height: number;
    private data: Uint8Array;
    private clock = 0;
    private row = 0;
    /** Rows that have changed since the last upload. */
    private from = Infinity;
    private to = -1;
    /** What fades in the current pass over the map, and what has piled up for the next one, in steps of the texture. */
    private steps = [0, 0];
    private rest = [0, 0];
    /** Nothing to do before the first mark, and after the last one has gone. */
    private used = false;
    private found = false;
    constructor(ground: GroundModel) {
        this.width = ground.width * MARK_CELLS;
        this.height = ground.height * MARK_CELLS;
        this.sheet = sheetOf(ground);
        this.texture = this.sheet.texture;
        this.data = this.sheet.marks;
        this.data.fill(0);
        for (let i = 0; i < this.data.length; i += CHANNELS) {
            this.data[i + Mark.TurnX] = this.data[i + Mark.TurnZ] = 128;
        }
    }
    /** Breaks the ice around a place, most in the middle. A mark never gets weaker by a new one. @param strength 0 to 1 */
    crack(x: number, z: number, radius: number, strength: number): void {
        this.forCells(x, z, radius, (at, near) => this.raise(at + Mark.Broken, Math.min(1, near * 2.2) * strength));
    }
    /**
     * Lays the grass flat in a wind that turns around a place while it moves on.
     * @param wayX Where it goes, a direction of length 1
     */
    sweep(x: number, z: number, radius: number, strength: number, wayX: number, wayZ: number): void {
        const { data } = this;
        this.forCells(x, z, radius, (at, near, dx, dz) => {
            if (this.raise(at + Mark.Swept, Math.min(1, near * 1.6) * strength)) {
                const turnX = wayX * 0.5 - dz;
                const turnZ = wayZ * 0.5 + dx;
                const length = Math.hypot(turnX, turnZ) || 1;
                data[at + Mark.TurnX] = 128 + (turnX / length) * 127;
                data[at + Mark.TurnZ] = 128 + (turnZ / length) * 127;
            }
        });
    }
    /** The ground of a tile has broken, and whatever was left on it is gone. */
    wipe(rx: number, ry: number): void {
        const { data, width } = this;
        for (let row = ry * MARK_CELLS; this.used && row < (ry + 1) * MARK_CELLS; row++) {
            const at = (rx * MARK_CELLS + row * width) * CHANNELS;
            data.fill(0, at, at + MARK_CELLS * CHANNELS);
            for (let i = at; i < at + MARK_CELLS * CHANNELS; i += CHANNELS) {
                data[i + Mark.TurnX] = data[i + Mark.TurnZ] = 128;
            }
            this.from = Math.min(this.from, row);
            this.to = Math.max(this.to, row);
        }
    }
    /** The same for air that runs over a place in one direction: below a rotor, behind a jet. @param wayX Where it blows, a direction of length 1 */
    comb(x: number, z: number, radius: number, strength: number, wayX: number, wayZ: number): void {
        const { data } = this;
        this.forCells(x, z, radius, (at, near) => {
            if (this.raise(at + Mark.Swept, Math.min(1, near * 1.6) * strength)) {
                data[at + Mark.TurnX] = 128 + wayX * 127;
                data[at + Mark.TurnZ] = 128 + wayZ * 127;
            }
        });
    }
    /** True as long as there are marks of any kind. */
    get isUsed(): boolean {
        return this.used;
    }
    at(mark: Mark, x: number, z: number): number {
        const column = Math.floor(x / CELL);
        const row = Math.floor(z / CELL);
        return column < 0 || row < 0 || column >= this.width || row >= this.height ? 0 : this.data[(column + row * this.width) * CHANNELS + mark] / 255;
    }
    /**
     * @param healing Share of a full mark in the ice that closes per second
     * @param growing Share of the flattened grass that stands up again per second
     */
    update(seconds: number, healing: number, growing: number): void {
        if (this.used) {
            this.fade(seconds, healing, growing);
        }
        this.clock += seconds;
        if (this.to >= 0 && this.clock > UPLOAD_SECONDS) {
            this.clock = 0;
            this.markChanges();
            this.from = Infinity;
            this.to = -1;
        }
    }
    /** Call after the GL context was lost. */
    invalidate(): void {
        this.sheet.sendAll();
    }
    dispose(): void {
        this.sheet.dispose();
    }
    private markChanges(): void {
        const { sheet, from, to } = this;
        if (to - from >= MAX_PARTS) {
            sheet.sendAll();
            return;
        }
        const length = this.width * CHANNELS;
        for (let row = from; row <= to; row++) {
            sheet.sendMarks(row * length, length);
        }
    }
    /** Some rows per frame, by whole steps. */
    private fade(seconds: number, healing: number, growing: number): void {
        const { data, width, height, rest, steps } = this;
        [healing, growing].forEach((rate, i) => {
            rest[i] += rate * 255 * seconds;
            if (this.row === 0) {
                steps[i] = Math.floor(rest[i]);
                rest[i] -= steps[i];
            }
        });
        const end = Math.min(height, this.row + ROWS_PER_UPDATE);
        for (; this.row < end; this.row++) {
            for (let at = this.row * width * CHANNELS; at < (this.row + 1) * width * CHANNELS; at += CHANNELS) {
                for (let i = 0; i < 2; i++) {
                    if (data[at + i]) {
                        this.found = true;
                        if (steps[i]) {
                            data[at + i] = Math.max(0, data[at + i] - steps[i]);
                            this.touch(this.row);
                        }
                    }
                }
            }
        }
        if (end === height) {
            this.row = 0;
            this.used = this.found;
            this.found = false;
        }
    }
    /** @param visit Gets the index of a cell, how close it is, 1 in the middle, and the direction from there */
    private forCells(x: number, z: number, radius: number, visit: (at: number, near: number, dx: number, dz: number) => void): void {
        const { width, height } = this;
        const reach = radius / CELL;
        const cx = x / CELL;
        const cz = z / CELL;
        for (let row = Math.max(0, Math.floor(cz - reach)); row <= Math.min(height - 1, Math.ceil(cz + reach)); row++) {
            for (let column = Math.max(0, Math.floor(cx - reach)); column <= Math.min(width - 1, Math.ceil(cx + reach)); column++) {
                const dx = column + 0.5 - cx;
                const dz = row + 0.5 - cz;
                const far = Math.hypot(dx, dz);
                if (far < reach + 0.5) {
                    visit((column + row * width) * CHANNELS, 1 - far / (reach + 0.5), dx / (far || 1), dz / (far || 1));
                }
            }
        }
    }
    /** @returns True if the mark is stronger than before */
    private raise(at: number, strength: number): boolean {
        const value = Math.round(strength * 255);
        if (value <= this.data[at]) {
            return false;
        }
        this.data[at] = value;
        this.touch(Math.floor(at / CHANNELS / this.width));
        return true;
    }
    private touch(row: number): void {
        this.used = true;
        this.from = Math.min(this.from, row);
        this.to = Math.max(this.to, row);
    }
}
