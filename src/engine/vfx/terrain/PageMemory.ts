import { getTileBit, PAGE, PAGE_TILES, STRIDE, type TerrainPage } from "./TerrainPage";
/** Seconds in which soot is washed off and thrown earth grows over, see `TerrainFlow`. */
const SOOT_SECONDS = 1500;
const CRUMB_SECONDS = 420;
/** And in which the dust of broken rock blows away, see `RoadBed`. */
const DUST_SECONDS = 420;
/** Bare soil up to which that happens. A crater has more and stays. */
const CRATER_SOIL = 0.75;
/** What is less different from untouched ground than this is not worth a byte. */
const LEAST = 0.004;
/** Soot that makes a page worth keeping, and earth that a hit in the next page has thrown over here. */
const BLACK = 0.15;
const THROWN = 0.2;
/** Values that a byte tells apart, 0 means untouched ground. */
const STEPS = 254;
/** Tiles of a page, and levels of how much one is torn up. */
const TILES = PAGE_TILES * PAGE_TILES;
export const MOST_SCARRED = 7;
/** So many torn cells of the 256 of a tile make it one level worse. */
const CELLS_PER_LEVEL = 20;
interface Kept {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly isDug: boolean;
    readonly keptAt: number;
    readonly touchedAt: number;
    /** Least value and width of a step for every field. */
    readonly scales: Float32Array;
    /** Field after field, row after row: a value per cell, or 0 and the number of untouched cells after this one. */
    readonly data: Uint8Array;
    /** How much every tile is torn up, 0 to `MOST_SCARRED`. */
    readonly scars: Uint8Array;
}
let scratch = new Uint8Array(1 << 16);
/**
 * Craters stay for the whole match, but only so many pages of the ground can be drawn and worked on at a time. The others wait here: some
 * kilobytes instead of some hundred, and as good as they were when they come back into view.
 */
export class PageMemory {
    private readonly pages = new Map<number, Kept>();
    /** Goes up when a page comes or goes. */
    version = 0;
    get size(): number {
        return this.pages.size;
    }
    get bytes(): number {
        let sum = 0;
        this.pages.forEach(({ data }) => (sum += data.length));
        return sum;
    }
    keys(): IterableIterator<number> {
        return this.pages.keys();
    }
    has(key: number): boolean {
        return this.pages.has(key);
    }
    scarsOf(key: number): Uint8Array | undefined {
        return this.pages.get(key)?.scars;
    }
    /**
     * Keeps what lies on a page that is given up.
     * @param time Of the match in seconds
     * @returns Whether there is anything that has to stay. Tracks and stains alone would be gone by the time somebody looks
     */
    keep(key: number, page: TerrainPage, time: number): boolean {
        const { left, top, right, bottom, dug: isDug, fields } = page;
        if (page.isUntouched || !(isDug || isTorn(page))) {
            return false;
        }
        const scales = new Float32Array(fields.length * 2);
        let length = 0;
        for (let f = 0; f < fields.length; f++) {
            const field = fields[f], neutral = field === page.cover ? 1 : 0;
            let least = Infinity, most = -Infinity;
            for (let row = top; row <= bottom; row++) {
                for (let i = left + row * STRIDE; i <= right + row * STRIDE; i++) {
                    if (Math.abs(field[i] - neutral) > LEAST) {
                        least = Math.min(least, field[i]);
                        most = Math.max(most, field[i]);
                    }
                }
            }
            // Water that is still stirred up and waves are over when somebody looks again.
            if (least > most || field === page.stir || field === page.swell) {
                continue;
            }
            const step = (most - least) / STEPS || 1;
            scales[f * 2] = least;
            scales[f * 2 + 1] = step;
            length = this.write(field, page, neutral, least, step, length);
        }
        this.pages.set(key, { left, top, right, bottom, isDug, keptAt: time, touchedAt: page.touchedAt, scales, data: scratch.slice(0, length), scars: findScars(page) });
        this.version++;
        return true;
    }
    /** Lays everything back on a page that has just been made. */
    bring(key: number, page: TerrainPage, time: number): boolean {
        const kept = this.pages.get(key);
        if (!kept) {
            return false;
        }
        const { left, top, right, bottom, scales, data } = kept, { fields } = page;
        if (scales.length > fields.length * 2) {
            page.loosen();
        }
        let at = 0;
        for (let f = 0; f < fields.length; f++) {
            const field = fields[f], least = scales[f * 2], step = scales[f * 2 + 1];
            for (let row = top, untouched = 0; step && row <= bottom; row++) {
                for (let i = left + row * STRIDE; i <= right + row * STRIDE; i++) {
                    if (untouched) {
                        untouched--;
                    }
                    else if (data[at]) {
                        field[i] = least + (data[at++] - 1) * step;
                    }
                    else {
                        untouched = data[at + 1];
                        at += 2;
                    }
                }
            }
        }
        page.include(left, top, right, bottom);
        page.dug = kept.isDug;
        page.touchedAt = kept.touchedAt;
        age(page, time - kept.keptAt);
        this.pages.delete(key);
        this.version++;
        return true;
    }
    /** Something that all pages have is gone, like all blood when the player does not want to see any. */
    wipe(fields: readonly number[]): void {
        for (const [key, kept] of this.pages) {
            const { data, scales } = kept, count = (kept.right - kept.left + 1) * (kept.bottom - kept.top + 1), left: Uint8Array[] = [];
            for (let f = 0, at = 0; f * 2 < scales.length; f++) {
                const first = at;
                for (let cells = 0; scales[f * 2 + 1] && cells < count; cells++) {
                    cells += data[at] ? 0 : data[at + 1];
                    at += data[at] ? 1 : 2;
                }
                if (fields.includes(f)) {
                    scales[f * 2] = scales[f * 2 + 1] = 0;
                }
                else {
                    left.push(data.subarray(first, at));
                }
            }
            const rest = new Uint8Array(left.reduce((sum, { length }) => sum + length, 0));
            left.reduce((at, part) => (rest.set(part, at), at + part.length), 0);
            this.pages.set(key, { ...kept, data: rest });
        }
    }
    private write(field: Float32Array, { left, top, right, bottom }: TerrainPage, neutral: number, least: number, step: number, start: number): number {
        let at = start, untouched = 0;
        const room = start + 2 * (right - left + 1) * (bottom - top + 1) + 2;
        if (room > scratch.length) {
            const larger = new Uint8Array(room * 2);
            larger.set(scratch);
            scratch = larger;
        }
        for (let row = top; row <= bottom; row++) {
            for (let i = left + row * STRIDE; i <= right + row * STRIDE; i++) {
                if (Math.abs(field[i] - neutral) > LEAST) {
                    if (untouched) {
                        scratch[at++] = 0;
                        scratch[at++] = untouched - 1;
                        untouched = 0;
                    }
                    scratch[at++] = 1 + Math.round((field[i] - least) / step);
                }
                else if (++untouched === 256) {
                    scratch[at++] = 0;
                    scratch[at++] = 255;
                    untouched = 0;
                }
            }
        }
        if (untouched) {
            scratch[at++] = 0;
            scratch[at++] = untouched - 1;
        }
        return at;
    }
}
/** Whether hits have left something, in contrast to wheels. */
function isTorn({ soot, soil, grit, left, top, right, bottom }: TerrainPage): boolean {
    for (let row = top; row <= bottom; row++) {
        for (let i = left + row * STRIDE; i <= right + row * STRIDE; i++) {
            if (soot[i] > BLACK || (grit[i] > 0 && soil[i] > THROWN)) {
                return true;
            }
        }
    }
    return false;
}
function findScars({ soil, soot }: TerrainPage): Uint8Array {
    const counts = new Uint16Array(TILES);
    for (let row = 1; row <= PAGE; row++) {
        for (let column = 1; column <= PAGE; column++) {
            const i = column + row * STRIDE;
            if (soil[i] >= CRATER_SOIL || soot[i] > BLACK * 2) {
                counts[Math.log2(getTileBit(column, row))]++;
            }
        }
    }
    return Uint8Array.from(counts, (count) => Math.min(MOST_SCARRED, Math.ceil(count / CELLS_PER_LEVEL)));
}
/** What has happened to the marks around the craters while nobody looked. Water and snow find their level by themselves. */
function age({ soot, soil, relief, dust, left, top, right, bottom }: TerrainPage, seconds: number): void {
    const washed = Math.exp(-seconds / SOOT_SECONDS), grown = Math.exp(-seconds / CRUMB_SECONDS), blown = Math.exp(-seconds / DUST_SECONDS);
    for (let row = top; row <= bottom; row++) {
        for (let i = left + row * STRIDE; i <= right + row * STRIDE; i++) {
            soot[i] *= washed;
            if (dust) {
                dust[i] *= blown;
            }
            if (soil[i] < CRATER_SOIL) {
                soil[i] *= grown;
                relief[i] *= grown;
            }
        }
    }
}
