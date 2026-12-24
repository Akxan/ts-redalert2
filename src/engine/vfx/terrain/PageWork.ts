/** Cells along one side of a block, and blocks along one side of a page. */
export const BLOCK = 8;
export const BLOCKS = 8;
export const BLOCK_CELLS = BLOCK * BLOCK;
export const BLOCK_COUNT = BLOCKS * BLOCKS;
/** That of a page. It is made of these blocks, so they cannot ask it. */
const STRIDE = BLOCK * BLOCKS + 2;
/** Match seconds between two steps of a block where something runs. In such a time liquids get one cell further. */
export const SHORTEST = 0.16;
/** Cells that they get further in one step at most, so where something runs there is no longer pause than that. */
export const MOST_SWEEPS = 4;
/** Match seconds between two steps of a block where next to nothing changes. */
const LONGEST = 20;
/** The same while the weather works on the ground, which gets stronger and weaker meanwhile. */
const LONGEST_IN_WEATHER = 2.5;
/** What rests is looked at once a minute, for the case that something else has changed below it. */
const REST = 60;
/** What has to run into a block until it gets a step at once, and match seconds that less than this may wait. */
const MUCH = 0.5;
const LATER = 1;
/** Match seconds that something may wait before a hit, a wheel or a spill changes the same place. */
const BEHIND = 0.5;
/** A block whose turn would come soon joins the others: what is left of its time, as a share of what has passed. */
const EARLY = 0.4;
/** Rounding of match seconds. */
const MOMENT = 1e-6;
/** What the picture has to write again of a block: the waves in its pools, or everything. */
export const WAVES = 1;
export const ALL = 2;
/** The block that a cell belongs to, `BLOCK_COUNT` for those that repeat the neighbours of a page. */
export const BLOCK_OF = Uint8Array.from({ length: STRIDE * STRIDE }, (_, i) => {
    const column = (i % STRIDE) - 1;
    const row = Math.floor(i / STRIDE) - 1;
    const isInside = column >= 0 && row >= 0 && column < STRIDE - 2 && row < STRIDE - 2;
    return isInside ? Math.floor(column / BLOCK) + Math.floor(row / BLOCK) * BLOCKS : BLOCK_COUNT;
});
/** First cell of each block. */
export const FIRST_CELL = Uint16Array.from({ length: BLOCK_COUNT }, (_, b) => 1 + (b % BLOCKS) * BLOCK + (1 + Math.floor(b / BLOCKS) * BLOCK) * STRIDE);
/** Pieces of the sides of a page, one per block along each of them, in the order of `SIDES`. */
export const PIECES = 4 * BLOCKS;
/** Those that a block lies next to. Blocks inside of the page have none. */
export const PIECES_OF: readonly (readonly number[])[] = Array.from({ length: BLOCK_COUNT }, (_, b) => {
    const column = b % BLOCKS, row = Math.floor(b / BLOCKS), last = BLOCKS - 1;
    return [column ? -1 : row, column < last ? -1 : BLOCKS + row, row ? -1 : 2 * BLOCKS + column, row < last ? -1 : 3 * BLOCKS + column].filter((piece) => piece >= 0);
});
/** Blocks that take part in the step of a page, in the order of the page. */
export const turns = new Uint8Array(BLOCK_COUNT);
/** What is found out about the blocks during that step. */
export const notes = {
    stepped: new Uint8Array(BLOCK_COUNT),
    /** Whether anything is not the same any more. */
    moved: new Uint8Array(BLOCK_COUNT),
    /** Whether anything goes on there by itself, whether that could get faster, and whether a liquid runs. */
    lively: new Uint8Array(BLOCK_COUNT),
    pouring: new Uint8Array(BLOCK_COUNT),
    flowing: new Uint8Array(BLOCK_COUNT),
    /** What one sees of the slow changes of a block, see `noticing.ts`. */
    change: new Float32Array(BLOCK_COUNT),
    /** Most that has run into it from others, counted in the same way. The last one is for what leaves the page. */
    arrived: new Float32Array(BLOCK_COUNT + 1),
};
/** A box of cells, columns and rows count from 1. */
export interface CellBox {
    left: number;
    right: number;
    top: number;
    bottom: number;
}
/**
 * What there is to do on a page of the ground. Every block of 8 x 8 cells gets its next step as soon as so much has changed
 * there that one could see it: at once where water runs, after many seconds where soot fades. What rests costs nothing.
 * Liquids have a clock of their own, because everything else on wet ground can wait much longer than they do.
 */
export class PageWork {
    /** The block that is being stepped, and the direction in which that is done. */
    block = 0;
    isBackwards = false;
    /** Blocks that differ from untouched ground, the liquids of each, one bit each in the order of `TerrainPage.fluids`, and those with a pool. */
    readonly used = new Uint8Array(BLOCK_COUNT);
    readonly wet = new Uint8Array(BLOCK_COUNT);
    readonly deep = new Uint8Array(BLOCK_COUNT);
    /** Match seconds up to which a block is worked out, the same for the way of its liquids, and since when these are there. */
    readonly since = new Float64Array(BLOCK_COUNT);
    readonly ran = new Float64Array(BLOCK_COUNT);
    readonly from = new Float64Array(BLOCK_COUNT);
    /** Match seconds of its next step, and of the next one that is not only for its liquids. */
    readonly due = new Float64Array(BLOCK_COUNT).fill(Infinity);
    readonly full = new Float64Array(BLOCK_COUNT).fill(Infinity);
    /** `Climate.mud` at its last full step. */
    readonly mud = new Float32Array(BLOCK_COUNT);
    /** What has run in from other blocks since its last step, and what has changed since it was last drawn. */
    readonly gained = new Float32Array(BLOCK_COUNT);
    private readonly drift = new Float32Array(BLOCK_COUNT);
    /** What the picture has to write again, `WAVES` and `ALL`, and whether there is any such block. */
    readonly dirty = new Uint8Array(BLOCK_COUNT);
    isDirty = false;
    /** Something new is there or something runs, so the picture must not wait long. */
    isHasty = false;
    /** Match seconds of the next step, and how long the block that needs it could wait. */
    next = Infinity;
    pause = SHORTEST;
    /** Number of the last change of the cells along the sides, and of what this page has copied from its neighbours, for each piece. */
    readonly edges = new Float64Array(PIECES);
    readonly copied = new Float64Array(PIECES);
    /** Order in which the pages that need a step get it, 0 = not in this frame. */
    rank = 0;
    /** Something from outside changed the cells of a box. @param pause Match seconds until the blocks that they are in get a step */
    disturb({ left, right, top, bottom }: CellBox, now: number, mud: number, pause: number): void {
        const last = (right - 1) >> 3;
        for (let row = (top - 1) >> 3; row <= (bottom - 1) >> 3; row++) {
            for (let b = ((left - 1) >> 3) + row * BLOCKS; b <= last + row * BLOCKS; b++) {
                this.open(b, now, mud);
                this.full[b] = Math.min(this.full[b], now + pause);
                this.callIn(b, now, this.wet[b] ? SHORTEST : pause);
            }
        }
    }
    /** The picture has to write the cells of a box again. */
    mark({ left, right, top, bottom }: CellBox): void {
        const last = (right - 1) >> 3;
        for (let row = (top - 1) >> 3; row <= (bottom - 1) >> 3; row++) {
            for (let b = ((left - 1) >> 3) + row * BLOCKS; b <= last + row * BLOCKS; b++) {
                this.dirty[b] = ALL;
            }
        }
        this.isDirty = this.isHasty = true;
    }
    /** The same for the waves in its pools. */
    ripple({ left, right, top, bottom }: CellBox): void {
        const last = (right - 1) >> 3;
        for (let row = (top - 1) >> 3; row <= (bottom - 1) >> 3; row++) {
            for (let b = ((left - 1) >> 3) + row * BLOCKS; b <= last + row * BLOCKS; b++) {
                this.dirty[b] |= this.wet[b] & 1 ? WAVES : 0;
            }
        }
        this.isDirty = this.isHasty = true;
    }
    /** Something liquid ran into a block that had no step of its own. */
    receive(b: number, amount: number, now: number, mud: number): void {
        this.open(b, now, mud);
        if (!this.wet[b] || (amount > MUCH && now - this.since[b] > BEHIND)) {
            // It must not dry for the time in which it was not there.
            this.from[b] = now;
            this.full[b] = now + SHORTEST;
        }
        this.ran[b] = this.wet[b] ? this.ran[b] : now;
        this.wet[b] ||= 1;
        this.gained[b] += amount;
        this.callIn(b, now, this.gained[b] > MUCH ? SHORTEST : LATER);
        this.change(b, amount);
    }
    /** Collects the blocks whose turn it is in `turns` and returns how many these are. */
    choose(now: number): number {
        const { used, due, full, since, ran } = this;
        let count = 0;
        for (let b = 0; b < BLOCK_COUNT; b++) {
            if (used[b] && isTurn(due[b], due[b] < full[b] ? ran[b] : since[b], now)) {
                turns[count++] = b;
            }
        }
        return count;
    }
    /** Whether a block is stepped for more than its liquids. */
    isFull(b: number, now: number): boolean {
        return !this.wet[b] || isTurn(this.full[b], this.since[b], now);
    }
    /** The same for those in a box that something new comes to: before that, they have to go through what they have waited for. */
    chooseBehind({ left, right, top, bottom }: CellBox, now: number): number {
        const last = (right - 1) >> 3;
        let count = 0;
        for (let row = (top - 1) >> 3; row <= (bottom - 1) >> 3; row++) {
            for (let b = ((left - 1) >> 3) + row * BLOCKS; b <= last + row * BLOCKS; b++) {
                if (this.used[b] && now - this.since[b] > BEHIND) {
                    this.full[b] = now;
                    turns[count++] = b;
                }
            }
        }
        return count;
    }
    /** Lets the blocks in `turns` forget what they have waited for: too little to be seen. */
    skip(count: number, now: number, mud: number): void {
        for (let k = 0; k < count; k++) {
            this.since[turns[k]] = now;
            this.mud[turns[k]] = mud;
        }
    }
    /** The weather has turned: whatever lies here has to look at it soon. @param isSudden It must not count for the time before */
    wake(now: number, mud: number, isSudden: boolean): void {
        for (let b = 0; b < BLOCK_COUNT; b++) {
            if (this.used[b]) {
                if (isSudden) {
                    this.since[b] = now;
                    this.mud[b] = mud;
                }
                this.full[b] = now;
                this.callIn(b, now, 0);
            }
        }
    }
    /**
     * Plans the next full step of a block after one of `dt` match seconds.
     * @param change What this one has changed, see `noticing.ts`
     * @param isLively Whether anything goes on there at all
     * @param isPouring Whether it could get faster
     */
    plan(b: number, now: number, dt: number, change: number, isLively: boolean, isPouring: boolean, isWeather: boolean): void {
        const longest = isWeather ? LONGEST_IN_WEATHER : LONGEST;
        const pause = !isLively ? REST : change * longest > dt ? dt / change : longest;
        this.since[b] = now;
        this.full[b] = now + Math.max(SHORTEST, isPouring ? Math.min(pause, 2 * dt) : pause);
    }
    /**
     * The same for its liquids, which have to follow.
     * @param isFlowing Whether any of them runs
     * @param arrived What has come in from other blocks after its own turn
     */
    planRun(b: number, now: number, change: number, isFlowing: boolean, arrived: number): void {
        const dt = now - this.ran[b];
        const pause = change * MOST_SWEEPS * SHORTEST > dt ? dt / change : MOST_SWEEPS * SHORTEST;
        this.ran[b] = now;
        this.due[b] = Math.min(this.full[b], now + (isFlowing || arrived > MUCH ? Math.max(SHORTEST, Math.min(pause, 2 * dt)) : arrived ? LATER : Infinity));
        this.gained[b] = 0;
        this.isHasty ||= isFlowing && change > 0.2;
    }
    /** Marks a block for the picture as soon as there is something to see. */
    change(b: number, amount: number): void {
        this.drift[b] += amount;
        if (this.drift[b] > 0.2) {
            this.drift[b] = 0;
            this.dirty[b] = ALL;
            this.isDirty = true;
        }
    }
    /** Nothing is left there. */
    close(b: number): void {
        this.used[b] = this.wet[b] = this.deep[b] = 0;
        this.due[b] = this.full[b] = Infinity;
        this.dirty[b] = ALL;
        this.isDirty = true;
    }
    /** Has to follow after steps and changes: finds the block whose turn is next. */
    settle(now: number): void {
        let next = 0;
        for (let b = 1; b < BLOCK_COUNT; b++) {
            next = this.due[b] < this.due[next] ? b : next;
        }
        this.next = this.due[next];
        this.pause = Math.max(SHORTEST, this.next - Math.min(now, this.next < this.full[next] ? this.ran[next] : this.since[next]));
    }
    /** How long the page has waited for a step compared with how long it could, below 1 if it is not its turn yet. */
    urgencyAt(now: number): number {
        return 1 + (now - this.next + MOMENT) / this.pause;
    }
    private open(b: number, now: number, mud: number): void {
        if (!this.used[b]) {
            this.used[b] = 1;
            this.since[b] = this.ran[b] = now;
            this.mud[b] = mud;
        }
    }
    private callIn(b: number, now: number, pause: number): void {
        const due = now + pause;
        if (due < this.due[b]) {
            this.due[b] = due;
            if (due < this.next) {
                this.next = due;
                this.pause = Math.max(SHORTEST, pause);
            }
        }
    }
}
function isTurn(due: number, last: number, now: number): boolean {
    return due - now <= Math.max(MOMENT, EARLY * (now - last));
}
