import type { TerrainGrid } from "../TerrainGrid";
import { Bed, CELL, type TerrainPage } from "../TerrainPage";
import { layerAt, LEAST_GRIT, MATERIALS, MAX_DEPTH } from "./strata";
import { Patch } from "./Patch";
/** Passes over all cells per match second. A crater comes to rest after about half a second. */
const PASSES = 110;
const MOST_PASSES = 70;
/** Share of the earth that is too much for a slope and moves in one pass. */
const PACE = 0.34;
/** No slope below this breaks anywhere. */
const GENTLE = 0.42;
/** How much steeper dry ground stands than soaked ground. */
const SOFTENING = 0.35;
/** Earth on the move in one update that ends a slide when it gets less. */
const REST = 0.4;
/** Where the map itself goes down further than this from one cell to the next, there is a cliff that holds. */
const CLIFF = 40;
/** Slides at the same time. The oldest one stops for a new one. */
const MOST = 12;
/** Below the weight of a heavy tank a wall stands less steep by this share. */
const LOADED = 0.4;
const STRAIGHT = 1 / CELL;
const DIAGONAL = 1 / (CELL * Math.SQRT2);
interface Slide {
    patch: Patch;
    x: number;
    z: number;
    passes: number;
    /** What each cell is made of, and how much steeper or flatter than usual it stands. */
    surface: Uint8Array;
    uneven: Float32Array;
    /** Passes in which a cell still has to be checked: something moved next to it. */
    awake: Uint8Array;
    /** Tracks press smooth again what moves below them. */
    isLoaded: boolean;
}
/** Told where earth comes down and how much of it. */
export type SlideListener = (x: number, z: number, amount: number) => void;
let room = 0;
let relief = new Float32Array(0);
let firm = relief;
let grit = relief;
/** Height of the earth together with the map below it. */
let level = relief;
let moved = relief;
let bed = new Uint8Array(0);
/** Walls that are too steep break off and slide into the hole until they stand. */
export class Landslides {
    onSlide?: SlideListener;
    private active: Slide[] = [];
    private backwards = false;
    constructor(private grid: TerrainGrid) { }
    get count(): number {
        return this.active.length;
    }
    /** Checks all slopes around a place. */
    start(x: number, z: number, reach: number): Slide {
        // A second hit in the same place goes on with the slide of the first one.
        const known = this.active.find((slide) => Math.hypot(slide.x - x, slide.z - z) < reach * 0.3 && slide.patch.width * CELL >= reach * 2);
        if (known) {
            known.passes = 0;
            known.awake.fill(1);
            return known;
        }
        if (this.active.length >= MOST) {
            this.active.shift();
        }
        const slide = this.survey(x, z, reach);
        this.active.push(slide);
        return slide;
    }
    /** Brings everything around a place to rest at once, and nobody hears of it. */
    settle(x: number, z: number, reach: number): void {
        this.run(this.survey(x, z, reach), MOST_PASSES);
    }
    private survey(x: number, z: number, reach: number): Slide {
        const patch = Patch.around(x, z, reach);
        const { left, top, width, size } = patch;
        const surface = new Uint8Array(size);
        const uneven = new Float32Array(size);
        for (let i = 0; i < size; i++) {
            const column = left + (i % width);
            const row = top + Math.floor(i / width);
            surface[i] = this.grid.kindAt((column + 0.5) * CELL, (row + 0.5) * CELL);
            uneven[i] = 0.86 + 0.28 * scatter(column, row);
        }
        return { patch, x, z, passes: 0, surface, uneven, awake: new Uint8Array(size).fill(1), isLoaded: false };
    }
    /** Something heavy stands on the edge. Hits come first: there is only room for this while few slides are on their way. */
    load(x: number, z: number, reach: number, weight: number): void {
        if (this.active.length >= MOST / 2) {
            return;
        }
        const slide = this.start(x, z, reach);
        const { patch: { left, top, width }, uneven } = slide;
        slide.isLoaded = true;
        for (let i = 0; i < uneven.length; i++) {
            const way = Math.hypot((left + (i % width) + 0.5) * CELL - x, (top + Math.floor(i / width) + 0.5) * CELL - z);
            uneven[i] *= 1 - LOADED * weight * Math.max(0, 1 - way / reach);
        }
    }
    /** @param work Cells that may be visited; big slides take longer then */
    update(dt: number, work: number): void {
        for (let n = this.active.length - 1; n >= 0; n--) {
            const slide = this.active[n];
            const passes = Math.max(1, Math.min(Math.round(dt * PASSES), 12, Math.floor(work / slide.patch.size)));
            work -= passes * slide.patch.size;
            slide.passes += passes;
            if (this.run(slide, passes) < REST || slide.passes >= MOST_PASSES) {
                this.active.splice(n, 1);
            }
            if (work <= 0) {
                // The others get their turn first next time.
                this.active.unshift(...this.active.splice(n));
                break;
            }
        }
    }
    /** Returns how much earth moved in the last pass. */
    private run(slide: Slide, passes: number): number {
        const { grid } = this;
        const { patch } = slide;
        const { width, size } = patch;
        makeRoom(size);
        patch.load(grid, getRelief, relief);
        patch.load(grid, getFirm, firm);
        patch.load(grid, getGrit, grit);
        patch.load(grid, getBase, level);
        patch.load(grid, getBed, bed, Bed.Drain);
        for (let i = 0; i < size; i++) {
            level[i] += relief[i];
            // The outermost cells have no neighbours to compare with.
            if (i < width || i >= size - width || i % width === 0 || i % width === width - 1) {
                bed[i] = Bed.Drain;
            }
        }
        moved.fill(0, 0, size);
        const { wetness, mud, frozen } = grid.climate;
        const softness = frozen ? 1 : 1 - SOFTENING * Math.max(wetness, mud);
        let sum = 0;
        let all = 0;
        for (let pass = 0; pass < passes; pass++) {
            sum = this.pass(slide, softness);
            all += sum;
        }
        // Most of what drives past a crater moves nothing there.
        if (all) {
            patch.store(grid, getRelief, relief);
            patch.store(grid, getFirm, firm);
            patch.store(grid, getGrit, grit);
            this.bare(slide);
        }
        return sum;
    }
    /** Every cell gives earth to its lowest neighbour if the way down is too steep. */
    private pass({ patch: { width, size }, surface, uneven, awake }: Slide, softness: number): number {
        this.backwards = !this.backwards;
        const step = this.backwards ? -1 : 1;
        const around = [1, -1, width, -width, width + 1, width - 1, 1 - width, -1 - width];
        let sum = 0;
        for (let k = 0, i = this.backwards ? size - 1 : 0; k < size; k++, i += step) {
            if (!awake[i]) {
                continue;
            }
            awake[i]--;
            if (bed[i] >= Bed.Drain) {
                continue;
            }
            const height = level[i];
            let steepest = GENTLE;
            let to = -1;
            let way = CELL;
            for (let side = 0; side < 8; side++) {
                const other = i + around[side];
                const slope = (height - level[other]) * (side < 4 ? STRAIGHT : DIAGONAL);
                if (slope > steepest && bed[other] < Bed.Drain && height - relief[i] - level[other] + relief[other] < CLIFF) {
                    steepest = slope;
                    to = other;
                    way = side < 4 ? CELL : CELL * Math.SQRT2;
                }
            }
            if (to < 0) {
                continue;
            }
            const loose = Math.max(0, relief[i] - firm[i]);
            const firmness = softness * uneven[i];
            const rests = MATERIALS[layerAt(surface[i], grit[i] * MAX_DEPTH)].rests * firmness;
            let falls = steepest > rests ? Math.min(loose, (steepest - rests) * way * PACE) : 0;
            if (loose - falls < 0.5) {
                const stands = MATERIALS[layerAt(surface[i], -relief[i])].stands * firmness;
                falls = Math.max(falls, (steepest - stands) * way * PACE);
            }
            if (falls < 0.02) {
                continue;
            }
            const source = falls > loose ? Math.min(1, Math.max(LEAST_GRIT, -relief[i] / MAX_DEPTH)) : grit[i];
            const lies = Math.max(0, relief[to] - firm[to]);
            relief[i] -= falls;
            level[i] -= falls;
            firm[i] = Math.min(firm[i], relief[i]);
            grit[i] = source;
            relief[to] += falls;
            level[to] += falls;
            grit[to] = (grit[to] * lies + source * falls) / (lies + falls);
            moved[i] += falls;
            moved[to] += falls;
            sum += falls;
            // One pass for the cells that are still to come in this one, and one more for all of them.
            awake[i] = awake[to] = 2;
            for (let side = 0; side < 8; side++) {
                awake[i + around[side]] = 2;
            }
        }
        return sum;
    }
    /** Nothing grows where earth has moved. */
    private bare(slide: Slide): void {
        const { patch, isLoaded } = slide;
        let place = -1;
        let most = 2;
        let left = patch.width, top = patch.height, right = -1, bottom = -1;
        patch.forRows(this.grid, (page, from, count, at) => {
            for (let k = 0; k < count; k++) {
                const amount = moved[at + k];
                if (amount > 0) {
                    const column = (at + k) % patch.width, row = Math.floor((at + k) / patch.width);
                    left = Math.min(left, column);
                    right = Math.max(right, column);
                    top = Math.min(top, row);
                    bottom = Math.max(bottom, row);
                }
                if (amount > 0.4) {
                    const share = Math.min(1, amount / 3);
                    page.soil[from + k] = Math.max(page.soil[from + k], share);
                    page.cover[from + k] = Math.min(page.cover[from + k], 1 - share);
                    page.damp[from + k] = Math.max(page.damp[from + k], share * 0.8);
                    page.packed[from + k] *= isLoaded ? 1 : 1 - share;
                    page.soot[from + k] *= 1 - share * 0.3;
                    // Any of the places where much comes down, not always the same one.
                    const weight = amount * scatter(from + k, place);
                    if (weight > most) {
                        most = weight;
                        place = at + k;
                    }
                }
            }
        });
        new Patch(patch.left + left, patch.top + top, patch.left + right, patch.top + bottom).forPages(this.grid, (page, box) => {
            page.moving = true;
            this.grid.touch(page, box);
        });
        if (place >= 0 && this.active.includes(slide)) {
            const column = patch.left + (place % patch.width);
            const row = patch.top + Math.floor(place / patch.width);
            this.onSlide?.((column + 0.5) * CELL, (row + 0.5) * CELL, moved[place]);
        }
    }
}
const getRelief = (page: TerrainPage): Float32Array => page.relief;
const getFirm = (page: TerrainPage): Float32Array => page.firm;
const getGrit = (page: TerrainPage): Float32Array => page.grit;
const getBase = (page: TerrainPage): Float32Array => page.base;
const getBed = (page: TerrainPage): Uint8Array => page.bed;
function makeRoom(cells: number): void {
    if (cells > room) {
        room = cells;
        [relief, firm, grit, level, moved] = [0, 0, 0, 0, 0].map(() => new Float32Array(cells));
        bed = new Uint8Array(cells);
    }
}
/** A number from 0 to 1 that is always the same for a place. */
function scatter(x: number, y: number): number {
    const mixed = Math.imul(x * 374761393 + y * 668265263, 1274126177);
    return ((mixed ^ (mixed >>> 15)) >>> 0) / 4294967296;
}
