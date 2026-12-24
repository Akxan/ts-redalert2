/** Cells along the edge of a tile. */
const CELLS_PER_TILE = 4;
/** Edge of a cell in world units. */
export const CELL_SIZE = 64;
const TILE = CELLS_PER_TILE * CELL_SIZE;
/** Burnt cells that are remembered at the same time. */
const MAX_BURNT = 1800;
/** The last changes that a reader can catch up with. */
const LOG_SIZE = 2048;
/** Share of its time after which a burnt cell gets green again. */
const HEALING = 0.5;
/** Seconds in which every burnt cell is looked at once. */
const REFRESH_SECONDS = 2;
const HEAL_STEPS = 15;
/** Read access for everything that draws the ground or what grows on it. */
export interface GrassState {
    /** Edge of a cell in world units. */
    readonly cellSize: number;
    /** In cells. */
    readonly width: number;
    readonly height: number;
    /**
     * Two bytes per cell, row by row, to be used as a texture as it is: flames and burnt ground, 0 to 255.
     * Ground that has just burnt has more than 240 and still glows.
     */
    readonly texels: Uint8Array;
    /** Counts the changes of `texels`. */
    readonly version: number;
    /** @returns The cell that was changed as number `version`, undefined if that is too long ago and all has to be read again */
    changedAt(version: number): number | undefined;
    /** 0 to 1. */
    burningAt(x: number, z: number): number;
    /** 0 to 1. */
    charredAt(x: number, z: number): number;
}
/** What fire has done to the grass of a map, in cells a quarter as wide as a tile. */
export class GrassField implements GrassState {
    readonly cellSize = CELL_SIZE;
    readonly width: number;
    readonly height: number;
    readonly texels: Uint8Array;
    version = 0;
    /** Burnt cells that heal at the same time. */
    limit = MAX_BURNT;
    private log = new Int32Array(LOG_SIZE);
    private burnt = new Int32Array(MAX_BURNT).fill(-1);
    private born = new Float32Array(MAX_BURNT);
    private life = new Float32Array(MAX_BURNT);
    private next = 0;
    private cursor = 0;
    private time = 0;
    /** @param columns, rows Size of the map in tiles */
    constructor(columns: number, rows: number) {
        this.width = columns * CELLS_PER_TILE;
        this.height = rows * CELLS_PER_TILE;
        this.texels = new Uint8Array(this.width * this.height * 2);
    }
    /** @returns -1 outside the map */
    cellAt(x: number, z: number): number {
        const column = Math.floor(x / CELL_SIZE);
        const row = Math.floor(z / CELL_SIZE);
        return column < 0 || row < 0 || column >= this.width || row >= this.height ? -1 : column + row * this.width;
    }
    /** Neither burning nor burnt. */
    isGreen(cell: number): boolean {
        return !this.texels[cell * 2] && !this.texels[cell * 2 + 1];
    }
    burningAt(x: number, z: number): number {
        const cell = this.cellAt(x, z);
        return cell < 0 ? 0 : this.texels[cell * 2] / 255;
    }
    charredAt(x: number, z: number): number {
        const cell = this.cellAt(x, z);
        return cell < 0 ? 0 : this.texels[cell * 2 + 1] / 255;
    }
    changedAt(version: number): number | undefined {
        return version > this.version - LOG_SIZE && version <= this.version ? this.log[version % LOG_SIZE] : undefined;
    }
    /** @param flames 0 to 1 */
    setFlames(cell: number, flames: number): void {
        this.write(cell, 0, Math.round(flames * 255));
    }
    /** Turns a cell black. @param seconds Until it is all green again */
    burnDown(cell: number, seconds: number): void {
        const slot = this.next;
        this.next = (this.next + 1) % this.limit;
        if (this.burnt[slot] >= 0) {
            this.write(this.burnt[slot], 1, 0);
        }
        this.burnt[slot] = cell;
        this.born[slot] = this.time;
        this.life[slot] = seconds;
        this.write(cell, 0, 0);
        this.write(cell, 1, 255);
    }
    /** Turns the four cells around a place black, as far as they are green. @param seconds Until they are all green again */
    scorch(x: number, z: number, seconds: number): void {
        for (let corner = 0; corner < 4; corner++) {
            const cell = this.cellAt(x + ((corner % 2) - 0.5) * CELL_SIZE, z + (Math.floor(corner / 2) - 0.5) * CELL_SIZE);
            if (cell >= 0 && this.isGreen(cell)) {
                this.burnDown(cell, seconds);
            }
        }
    }
    /** There is no grass any more on the tile around a place, and no ash of it. */
    wipe(x: number, z: number): void {
        for (let i = 0; i < CELLS_PER_TILE ** 2; i++) {
            const cell = this.cellAt((Math.floor(x / TILE) * CELLS_PER_TILE + (i % CELLS_PER_TILE)) * CELL_SIZE,
                (Math.floor(z / TILE) * CELLS_PER_TILE + Math.floor(i / CELLS_PER_TILE)) * CELL_SIZE);
            const slot = cell < 0 || this.isGreen(cell) ? -1 : this.burnt.indexOf(cell);
            if (cell >= 0) {
                this.write(cell, 0, 0);
                this.write(cell, 1, 0);
            }
            if (slot >= 0) {
                this.burnt[slot] = -1;
            }
        }
    }
    /** Lets the grass grow back. */
    update(dt: number): void {
        this.time += dt;
        for (let n = Math.ceil((MAX_BURNT * dt) / REFRESH_SECONDS); n > 0; n--) {
            const slot = (this.cursor = (this.cursor + 1) % MAX_BURNT);
            const cell = this.burnt[slot];
            if (cell >= 0) {
                const share = (this.time - this.born[slot]) / this.life[slot];
                const left = share < HEALING ? HEAL_STEPS - Math.min(1, Math.floor(share * 12)) : Math.ceil(((1 - share) / (1 - HEALING)) * (HEAL_STEPS - 1));
                this.write(cell, 1, Math.max(0, left) * 17);
                if (left <= 0) {
                    this.burnt[slot] = -1;
                }
            }
        }
    }
    clear(): void {
        this.texels.fill(0);
        this.burnt.fill(-1);
        this.version += LOG_SIZE + 1;
    }
    private write(cell: number, channel: number, value: number): void {
        const index = cell * 2 + channel;
        if (this.texels[index] !== value) {
            this.texels[index] = value;
            this.version++;
            this.log[this.version % LOG_SIZE] = cell;
        }
    }
}
