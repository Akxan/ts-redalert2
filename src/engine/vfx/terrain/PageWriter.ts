import type { DataArrayTexture } from "three";
import type { PitLayer } from "./crater/PitLayer";
import { ALL, BLOCK, BLOCK_CELLS, BLOCK_COUNT, BLOCKS, FIRST_CELL } from "./PageWork";
import type { TerrainGrid } from "./TerrainGrid";
import { getTileBit, PAGE, SIDES, STRIDE, type TerrainPage } from "./TerrainPage";
import { COVER_FULL, FLUID_SCALE, RED_SCALE, RELIEF_ZERO, WATER_SCALE } from "./terrainShader";
/** The highest rim is seen this many cells further up the screen. */
export const RIM_CELLS = 3;
const PAGE_CELLS = STRIDE * STRIDE;
/** Textures with one layer per page, one bit each in this order. The last bit is snow cover where no snow lies: it can wait. */
const GROUND = 1;
const MARKS = 2;
const MUDS = 4;
const PITS = 8;
const COVER = 16;
export const ALL_LAYERS = GROUND | MARKS | MUDS | PITS;
/** Untouched ground, little end first. */
const EVEN = RELIEF_ZERO;
const COVERED = COVER_FULL << 16;
/** Set in the byte of the cover where red snow lies. */
const RED_BIT = (COVER_FULL + 1) << 16;
const COVER_BITS = 255 << 16;
/** Cells of a block that the border of a neighbour repeats. */
interface Edge {
    /** Number of the side of the page or of its corner, see `SIDES`. */
    side: number;
    /** Number of the same piece of the border among all parts of the neighbour, its first cell there, and way from it to the cell that it repeats. */
    part: number;
    first: number;
    step: number;
    count: number;
    shift: number;
}
/** Those of every block: none, one, or three in a corner. */
const EDGES: readonly (readonly Edge[])[] = Array.from({ length: BLOCK_COUNT }, (_, b) => {
    const column = b % BLOCKS, row = b >> 3, last = BLOCKS - 1;
    return SIDES.flatMap(({ dx, dz }, side) => {
        if ((dx && column !== (dx < 0 ? 0 : last)) || (dz && row !== (dz < 0 ? 0 : last))) {
            return [];
        }
        const isCorner = side > 3;
        const { start, step, count, shift } = SIDES[getOpposite(side)];
        const piece = isCorner ? 0 : dx ? row : column;
        return [{
            side, part: BLOCK_COUNT + (isCorner ? 4 * BLOCKS + getOpposite(side) - 4 : getOpposite(side) * BLOCKS + piece),
            first: start + piece * BLOCK * step, step, count: isCorner ? count : BLOCK, shift,
        }];
    });
});
/** What a page consists of: its blocks and the pieces of its border. */
const PARTS = BLOCK_COUNT + 4 * BLOCKS + 4;
/** Tiles in whose picture a cell is seen. The rim of a crater is seen a little further up the screen. */
const TILE_BITS = Uint16Array.from({ length: PAGE_CELLS }, (_, i) => {
    const column = i % STRIDE;
    const row = Math.floor(i / STRIDE);
    return getTileBit(column, row) | getTileBit(column - RIM_CELLS, row - RIM_CELLS);
});
/** What is seen of a page, as it was written the last time. */
export class PageView {
    /** Real seconds of that. */
    writtenAt = -Infinity;
    /** Textures that still have to be sent, see `ALL_LAYERS`. */
    private owed = ALL_LAYERS;
    /** Box around all that is seen, one bit per changed tile, depth of the deepest and height of the highest place. */
    left = PAGE + 1;
    right = 0;
    top = PAGE + 1;
    bottom = 0;
    mask = 0;
    depth = 0;
    rim = 0;
    isDug = false;
    /** One of the parts is not the same any more. */
    isStale = true;
    /** Its entry in the table of all pages does not fit any more. */
    isOutdated = true;
    /** Order in which the pages are written, 0 = not in this frame. */
    rank = 0;
    /** The same for every part. */
    private masks = new Uint16Array(PARTS);
    private lowest = new Float32Array(PARTS);
    private highest = new Float32Array(PARTS);
    private dug = new Uint8Array(PARTS);
    /** Columns and rows of a block with something to see, one bit each. */
    private columns = new Uint8Array(BLOCK_COUNT);
    private rows = new Uint8Array(BLOCK_COUNT);
    /** @param isWhite Whether one can see how much snow lies in tracks */
    isOwed(isWhite: boolean): boolean {
        return this.owed > (isWhite ? 0 : COVER) || (this.owed & ALL_LAYERS) > 0;
    }
    /** Notes textures that are not the same any more. */
    owe(layers: number, isWhite: boolean): void {
        this.owed |= layers;
        if (isWhite && this.owed & COVER) {
            this.owed |= MARKS;
        }
    }
    /** Returns the textures that have to be sent, now that this is done. */
    settle(): number {
        const layers = this.owed & ALL_LAYERS;
        this.owed &= layers & MARKS ? 0 : COVER;
        return layers;
    }
    /** Notes what is seen of a part. */
    note(part: number, mask: number, lowest: number, highest: number, dug: number): void {
        const low = Math.fround(lowest), high = Math.fround(highest);
        if (this.masks[part] !== mask || this.lowest[part] !== low || this.highest[part] !== high || this.dug[part] !== dug) {
            this.masks[part] = mask;
            this.lowest[part] = low;
            this.highest[part] = high;
            this.dug[part] = dug;
            this.isStale = true;
        }
    }
    /** The same for where in a block something is seen. */
    noteBox(b: number, columns: number, rows: number): void {
        if (this.columns[b] !== columns || this.rows[b] !== rows) {
            this.columns[b] = columns;
            this.rows[b] = rows;
            this.isStale = true;
        }
    }
    /** Adds up the parts. Returns whether that is not the same any more. */
    sum(): boolean {
        let left = PAGE + 1, right = 0, top = PAGE + 1, bottom = 0, mask = 0, lowest = 0, highest = 0, dug = 0;
        for (let n = 0; n < PARTS; n++) {
            mask |= this.masks[n];
            lowest = Math.min(lowest, this.lowest[n]);
            highest = Math.max(highest, this.highest[n]);
            dug |= this.dug[n];
        }
        for (let b = 0; b < BLOCK_COUNT; b++) {
            const columns = this.columns[b];
            if (columns) {
                const x = (b % BLOCKS) * BLOCK + 1, y = (b >> 3) * BLOCK + 1, rows = this.rows[b];
                left = Math.min(left, x + 31 - Math.clz32(columns & -columns));
                right = Math.max(right, x + 31 - Math.clz32(columns));
                top = Math.min(top, y + 31 - Math.clz32(rows & -rows));
                bottom = Math.max(bottom, y + 31 - Math.clz32(rows));
            }
        }
        const depth = Math.ceil(-lowest), rim = Math.ceil(highest), isDug = dug > 0;
        const isNew = mask !== this.mask || depth !== this.depth || rim !== this.rim || isDug !== this.isDug ||
            left !== this.left || right !== this.right || top !== this.top || bottom !== this.bottom;
        this.left = left;
        this.right = right;
        this.top = top;
        this.bottom = bottom;
        this.mask = mask;
        this.depth = depth;
        this.rim = rim;
        this.isDug = isDug;
        this.isStale = false;
        return isNew;
    }
}
/**
 * Turns the fields of pages into the bytes of the textures. Only what has changed is written, and only textures that differ
 * are sent. The border of a page repeats the bytes of its neighbours, so there are no seams.
 */
export class PageWriter {
    /** What is seen of the pages, by the layer that they have. */
    readonly views: (PageView | undefined)[] = [];
    private grounds: Int32Array;
    private marks: Int32Array;
    private muds: Uint16Array;
    constructor(private grid: TerrainGrid, grounds: DataArrayTexture, marks: DataArrayTexture, muds: DataArrayTexture, private pits: PitLayer) {
        this.grounds = new Int32Array((grounds.image.data as Uint8Array).buffer);
        this.marks = new Int32Array((marks.image.data as Uint8Array).buffer);
        this.muds = new Uint16Array((muds.image.data as Uint8Array).buffer);
    }
    /** Shows nothing of a new page yet but what its neighbours have at its border. */
    add(page: TerrainPage): void {
        const from = page.slot * PAGE_CELLS, to = from + PAGE_CELLS;
        this.grounds.fill(EVEN, from, to);
        this.marks.fill(COVERED, from, to);
        this.muds.fill(0, from, to);
        this.pits.clear(from, to);
        this.views[page.slot] = new PageView();
        for (const other of this.grid.list) {
            if (Math.abs(other.px - page.px) <= 1 && Math.abs(other.pz - page.pz) <= 1 && this.views[other.slot]) {
                this.repeatAll(other, page);
            }
        }
    }
    /** Shows untouched ground at the border of its neighbours. */
    remove(page: TerrainPage): void {
        for (const edge of EDGES.flat()) {
            const other = this.grid.neighbour(page, SIDES[edge.side]);
            const view = other && this.views[other.slot];
            if (view) {
                const from = other.slot * PAGE_CELLS + edge.first;
                for (let k = 0, i = from; k < edge.count; k++, i += edge.step) {
                    this.grounds[i] = EVEN;
                    this.marks[i] = COVERED;
                    this.muds[i] = 0;
                    this.pits.clear(i, i + 1);
                }
                view.owe(ALL_LAYERS, true);
                view.note(edge.part, 0, 0, 0, 0);
            }
        }
        this.views[page.slot] = undefined;
    }
    /**
     * Writes what has changed on a page since the last time.
     * @param isWhite Whether one can see how much snow lies in tracks
     * @returns How many cells that were
     */
    write(page: TerrainPage, isWhite: boolean): number {
        const { work } = page;
        const { dirty } = work;
        const view = this.views[page.slot]!;
        let cells = 0;
        for (let b = 0; b < BLOCK_COUNT; b++) {
            if (dirty[b]) {
                const isAll = (dirty[b] & ALL) > 0;
                const changed = isAll ? this.writeBlock(page, view, b) : this.pits.writeWaves(page, page.slot * PAGE_CELLS, FIRST_CELL[b]) ? PITS : 0;
                dirty[b] = 0;
                cells += isAll ? BLOCK_CELLS : BLOCK_CELLS >> 3;
                if (changed) {
                    view.owe(changed, isWhite || page.isSnowy);
                    for (let n = 0; n < EDGES[b].length; n++) {
                        const other = this.grid.neighbour(page, SIDES[EDGES[b][n].side]);
                        if (other) {
                            this.repeat(page, EDGES[b][n], other, isWhite);
                        }
                    }
                }
            }
        }
        work.isDirty = work.isHasty = false;
        return cells;
    }
    /** Returns the textures that are not the same any more, one bit each. */
    private writeBlock(page: TerrainPage, view: PageView, b: number): number {
        const { relief, fill, water, blood, oil, stain, soot, soil, mire, crust, cover, redSnow, grit } = page;
        const { grounds, marks, muds } = this;
        const shift = page.slot * PAGE_CELLS;
        const first = FIRST_CELL[b];
        let changed = 0, mask = 0, lowest = 0, highest = 0, dug = 0, columns = 0, rows = 0;
        for (let row = 0; row < BLOCK; row++) {
            for (let k = 0, i = first + row * STRIDE; k < BLOCK; k++, i++) {
                const level = relief[i] + fill[i], wet = water[i], bare = soil[i], black = soot[i];
                const red = redSnow[i], lies = Math.min(1, cover[i]), bloody = blood[i], oily = oil[i], dyed = stain[i], mud = mire[i], dry = crust[i];
                const ground = Math.max(0, Math.min(255, RELIEF_ZERO + level + 0.5)) | (Math.min(255, wet * WATER_SCALE + 0.4) << 8) |
                    (Math.min(255, bare * 255) << 16) | (Math.min(255, black * 255) << 24);
                if (grounds[shift + i] !== ground) {
                    grounds[shift + i] = ground;
                    changed |= GROUND;
                }
                const mark = Math.min(255, bloody * FLUID_SCALE) | (Math.min(255, oily * FLUID_SCALE) << 8) |
                    ((red > 0.02 ? COVER_FULL + 1 + Math.min(COVER_FULL, red * RED_SCALE) : lies * COVER_FULL) << 16) | (Math.min(255, dyed * 255) << 24);
                const old = marks[shift + i];
                if (old !== mark) {
                    marks[shift + i] = mark;
                    changed |= getChange(old, mark);
                }
                const soft = Math.min(255, mud * 255) | (Math.min(255, dry * 255) << 8);
                if (muds[shift + i] !== soft) {
                    muds[shift + i] = soft;
                    changed |= MUDS;
                }
                if (isSeen(level, lies, wet, bare, black, dyed, bloody, oily, red, mud, dry)) {
                    lowest = Math.min(lowest, level);
                    highest = Math.max(highest, level + wet);
                    mask |= TILE_BITS[i];
                    dug |= grit[i] > 0 ? 1 : 0;
                    columns |= 1 << k;
                    rows |= 1 << row;
                }
            }
        }
        view.note(b, mask, lowest, highest, dug);
        view.noteBox(b, columns, rows);
        return this.pits.write(page, shift, first) ? changed | PITS : changed;
    }
    /** Copies the bytes of the outermost cells of a block to the border of a neighbour. */
    private repeat(page: TerrainPage, { part, first, step, count, shift }: Edge, other: TerrainPage, isWhite: boolean): void {
        const { grounds, marks, muds, pits } = this;
        const { relief, fill, water, blood, oil, stain, soot, soil, mire, crust, cover, redSnow, grit } = page;
        const view = this.views[other.slot]!;
        const way = (page.slot - other.slot) * PAGE_CELLS + shift;
        let changed = 0, mask = 0, lowest = 0, highest = 0, dug = 0;
        for (let k = 0, i = first; k < count; k++, i += step) {
            const to = other.slot * PAGE_CELLS + i, from = to + way, own = i + shift;
            if (grounds[to] !== grounds[from]) {
                grounds[to] = grounds[from];
                changed |= GROUND;
            }
            if (marks[to] !== marks[from]) {
                changed |= getChange(marks[to], marks[from]);
                marks[to] = marks[from];
            }
            if (muds[to] !== muds[from]) {
                muds[to] = muds[from];
                changed |= MUDS;
            }
            changed |= pits.repeat(from, to) ? PITS : 0;
            const level = relief[own] + fill[own];
            if (isSeen(level, cover[own], water[own], soil[own], soot[own], stain[own], blood[own], oil[own], redSnow[own], mire[own], crust[own])) {
                lowest = Math.min(lowest, level);
                highest = Math.max(highest, level + water[own]);
                mask |= TILE_BITS[i];
                dug |= grit[own] > 0 ? 1 : 0;
            }
        }
        view.note(part, mask, lowest, highest, dug);
        view.owe(changed, isWhite || other.isSnowy);
    }
    private repeatAll(page: TerrainPage, other: TerrainPage): void {
        for (const edge of EDGES.flat()) {
            if (this.grid.neighbour(page, SIDES[edge.side]) === other) {
                this.repeat(page, edge, other, true);
            }
        }
    }
}
/** Which textures have to be sent for a change of the marks: where no snow lies nobody sees how much of it tracks have. */
function getChange(old: number, mark: number): number {
    return (old ^ mark) & ~COVER_BITS || (old | mark) & RED_BIT ? MARKS : COVER;
}
/** Whether a cell looks different from untouched ground. */
function isSeen(level: number, lies: number, wet: number, bare: number, black: number, dyed: number, bloody: number, oily: number, red: number, mud: number, dry: number): boolean {
    return level !== 0 || lies < 0.98 || wet > 0.1 || bare > 0.02 || black > 0.02 || dyed > 0.02 || bloody > 0.01 || oily > 0.02 || red > 0.01 || mud > 0.02 || dry > 0.02;
}
/** Number of the side or corner on the other side of a page. */
function getOpposite(side: number): number {
    return side < 4 ? side ^ 1 : 11 - side;
}
