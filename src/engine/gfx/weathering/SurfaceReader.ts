import { SURFACE_KINDS, SurfaceKind, type PaletteReading } from "./SurfaceKind";
export interface IndexedPicture {
    readonly imageData: Uint8Array;
    readonly width: number;
    readonly height: number;
}
/** `up` of everything that snow can lie on is above. */
export const FACES_SKY = 0.5;
/** Empty space around the picture, so that no filter has to look for the border. */
export const MARGIN = 8;
/** Pixels to both sides that make up a line. */
const REACH = 3;
const LINE = 2 * REACH + 1;
/** How much the outline of the picture counts as a line, next to light steps inside. */
const OUTLINE = 0.35;
/** Strength from which on a line is surely the border of a surface. */
const BORDER = 0.3;
/** Rows between a place and the surroundings above and below it that it is compared with. */
const COMPARE = 5;
/** What speaks for a roof and against a wall. Found with rendered buildings whose surfaces are known; right for four pixels out of five. */
const CUES = {
    bias: 1.28,
    /** Share of upright lines around the place */
    upright: -5.1,
    /** The next lines above and below are parallel. */
    parallel: -3.05,
    /** Along one of the ground axes the surface ends at upright lines. */
    uprightEnds: -2.8,
    lighterThanAbove: 3.05,
    lighterThanBelow: -2.77,
    lighterThanAround: 2.6,
    height: 1.57,
};
/** Fewer pixels in the middle of a wall are no roof, and fewer in the middle of a roof no wall. */
const SMALLEST_ROOF = 90;
const SMALLEST_WALL = 14;
/** Holes up to this height in fences and masts do not count as sky. */
const GAP = 2;
/** Places that are worked on in one go. */
const PORTION = 12000;
/** Shading looks like another material, so the kind of a place is the most frequent one this near. */
const VOTERS = 2;
/** The place itself has more to say. */
const OWN_VOTES = 3;
/**
 * Reads the shape of a building from its picture. Seen from the corner, everything on a roof runs along one of the
 * two ground axes, while walls have upright lines and are framed by two parallel ones. All tables have a margin
 * around the picture and `stride` places per row.
 */
export class SurfaceReader {
    stride = 0;
    size = 0;
    solid = new Uint8Array(0);
    /** `SurfaceKind` */
    kind = new Uint8Array(0);
    /** Brightness, 0 to 1 */
    tone = new Float32Array(0);
    /** The same without the pattern of small dots */
    softTone = new Float32Array(0);
    /** 0 = wall, 1 = roof or yard */
    up = new Float32Array(0);
    /** On walls: rows from the ledge above. 0 on everything that faces the sky */
    run = new Uint8Array(0);
    /** On walls: rows down to its foot */
    foot = new Uint8Array(0);
    /** Rows of opaque pixels up to the sky */
    depth = new Uint8Array(0);
    private readonly island: number[] = [];
    private tables: Float32Array[] = [];
    private rowSums = new Float32Array(0);
    private columnSums = new Float64Array(0);
    /** Opaque pixels in the squares that `average` takes, by the reach of the square. Empty after a new picture. */
    private readonly weights = new Map<number, Float32Array>();
    private spareTables: Float32Array[] = [];
    /** Works in steps, a large picture takes too long for a single frame. */
    *read(picture: IndexedPicture, palette: PaletteReading): Generator<void> {
        this.load(picture, palette);
        yield;
        yield* this.findLines();
        yield* this.findRoofs(picture);
        yield* this.dropIslands();
        this.measureWalls();
        yield;
        yield* this.settleKinds(picture, palette);
    }
    /** Hands out one portion after the other. */
    *inPortions(size: number, work: (from: number, to: number) => void): Generator<void> {
        for (let from = 0; from < size; from += PORTION) {
            work(from, Math.min(size, from + PORTION));
            yield;
        }
    }
    private load({ imageData, width, height }: IndexedPicture, { tones }: PaletteReading): void {
        const stride = (this.stride = width + 2 * MARGIN), size = (this.size = stride * (height + 2 * MARGIN));
        if (this.solid.length < size) {
            for (const name of ["solid", "kind", "run", "foot", "depth"] as const) {
                this[name] = new Uint8Array(size);
            }
            for (const name of ["tone", "softTone", "up", "rowSums"] as const) {
                (this[name] as Float32Array) = new Float32Array(size);
            }
            this.columnSums = new Float64Array(size);
            this.weights.clear();
            this.spareTables = [];
            this.tables = Array.from({ length: 8 }, () => new Float32Array(size));
        }
        this.spareTables.push(...this.weights.values());
        this.weights.clear();
        const { solid, tone } = this;
        solid.fill(0, 0, size);
        tone.fill(0, 0, size);
        for (let y = 0, source = 0; y < height; y++) {
            for (let x = 0, place = (y + MARGIN) * stride + MARGIN; x < width; x++, source++, place++) {
                const index = imageData[source];
                if (index) {
                    solid[place] = 1;
                    tone[place] = tones[index];
                }
            }
        }
    }
    /** Light steps that keep their direction over seven pixels: upright, and along both ground axes. */
    private *findLines(): Generator<void> {
        const { stride, size } = this;
        const [upright, alongX, alongY, , across, down, sideways, downwards] = this.tables;
        for (const table of this.tables) {
            table.fill(0, 0, size);
        }
        yield* this.inPortions(size, (from, to) => this.measureSteps(Math.max(stride, from), Math.min(size - stride, to)));
        for (const [target, light, outline, step] of [
            [upright, across, sideways, stride], [alongX, down, downwards, stride + 2], [alongY, down, downwards, stride - 2],
        ] as const) {
            this.sumAlong(light, step, 1 / LINE, target);
            yield;
            this.sumAlong(outline, step, OUTLINE / LINE, target);
            yield;
        }
    }
    /** Steps of the light and of the outline at every place. */
    private measureSteps(from: number, to: number): void {
        const { stride, solid, tone } = this;
        const [, , , , across, down, sideways, downwards] = this.tables;
        for (let i = from; i < to; i++) {
            const left = solid[i - 1], right = solid[i + 1], above = solid[i - stride], below = solid[i + stride];
            if (left && right) {
                across[i] = tone[i + 1] - tone[i - 1];
            }
            if (above && below) {
                down[i] = tone[i + stride] - tone[i - stride];
            }
            sideways[i] = right - left;
            downwards[i] = below - above;
        }
    }
    private sumAlong(source: Float32Array, step: number, weight: number, target: Float32Array): void {
        const { stride, size, tables: { 3: sum } } = this;
        const start = (REACH + 1) * stride + MARGIN, end = size - start;
        sum.fill(0, 0, start);
        for (let i = start; i < end; i++) {
            const line = sum[i - step] + source[i + REACH * step] - source[i - (REACH + 1) * step];
            sum[i] = line;
            target[i] += Math.abs(line) * weight;
        }
    }
    private *findRoofs({ width, height }: IndexedPicture): Generator<void> {
        const { stride, size, solid, tone, softTone, up: score } = this;
        const [upright, alongX, alongY, near, far, helper, first, second] = this.tables;
        this.average(upright, 3, near);
        yield;
        this.average(alongX, 3, far);
        yield;
        this.average(alongY, 3, helper);
        yield;
        for (let i = 0; i < size; i++) {
            score[i] = CUES.bias + (CUES.upright * near[i]) / (near[i] + far[i] + helper[i] + 0.02);
        }
        this.compareLines(alongX, alongY, first, second);
        yield;
        this.carry(first, second, near, stride, true);
        yield;
        this.carry(first, second, far, -stride, true);
        yield;
        for (let i = 0; i < size; i++) {
            score[i] += CUES.parallel * near[i] * far[i];
        }
        this.compareLines(upright, alongY, first, second);
        yield;
        this.carry(first, second, near, stride + 2);
        this.carry(first, second, far, -stride - 2);
        yield;
        for (let i = 0; i < size; i++) {
            helper[i] = near[i] + far[i];
        }
        this.compareLines(upright, alongX, first, second);
        yield;
        this.carry(first, second, near, stride - 2);
        this.carry(first, second, far, 2 - stride);
        yield;
        for (let i = 0; i < size; i++) {
            score[i] += (CUES.uprightEnds * Math.max(helper[i], near[i] + far[i])) / 2;
        }
        this.average(tone, 1, softTone);
        yield;
        this.average(tone, 2, near);
        yield;
        this.average(tone, 8, far);
        yield;
        const rows = COMPARE * stride;
        for (let x = 0; x < width; x++) {
            const [top, bottom] = this.columnEnds(x + MARGIN, height);
            const rise = Math.max(8, (bottom - top) / stride) * stride;
            for (let i = top; i <= bottom; i += stride) {
                if (solid[i]) {
                    score[i] += CUES.lighterThanAbove * clip(softTone[i] - near[i - rows]) + CUES.lighterThanBelow * clip(softTone[i] - near[i + rows]) +
                        CUES.lighterThanAround * (softTone[i] - far[i]) + (CUES.height * (bottom - i)) / rise;
                }
            }
        }
        yield;
        yield* this.inPortions(size, (from, to) => {
            for (let i = from; i < to; i++) {
                helper[i] = solid[i] ? 1 / (1 + Math.exp(-score[i])) : 0;
            }
        });
        this.average(helper, 1, score);
        yield;
    }
    /** Which of two lines a place has, from 1 for the first to -1 for the second, and how surely it has one at all. */
    private compareLines(first: Float32Array, second: Float32Array, which: Float32Array, strength: Float32Array): void {
        for (let i = 0; i < this.size; i++) {
            which[i] = (first[i] - second[i]) / (first[i] + second[i] + 0.01);
            strength[i] = Math.min(1, Math.max(first[i], second[i]) / BORDER) ** 2;
        }
    }
    private columnEnds(column: number, height: number): [top: number, bottom: number] {
        const { solid, stride } = this;
        let top = column + MARGIN * stride, bottom = top + (height - 1) * stride;
        while (top < bottom && !solid[top]) {
            top += stride;
        }
        while (bottom > top && !solid[bottom]) {
            bottom -= stride;
        }
        return [top, bottom];
    }
    /** Hands the last strong line on from place to place, `step` is the way to the next one. */
    private carry(which: Float32Array, strength: Float32Array, target: Float32Array, step: number, isWide: boolean = false): void {
        const { size, stride } = this;
        target.fill(0, 0, size);
        const sign = Math.sign(step), start = sign > 0 ? stride + 2 : size - stride - 3;
        for (let n = 2 * stride + 4, i = start; n < size; n++, i += sign) {
            const from = i - step;
            const middle = target[from] + (which[from] - target[from]) * strength[from];
            if (isWide) {
                const left = target[from - 1] + (which[from - 1] - target[from - 1]) * strength[from - 1];
                const right = target[from + 1] + (which[from + 1] - target[from + 1]) * strength[from + 1];
                target[i] = (left + 2 * middle + right) / 4;
            }
            else {
                target[i] = middle;
            }
        }
    }
    private *dropIslands(): Generator<void> {
        const { size, solid, run: seen } = this;
        seen.fill(0, 0, size);
        yield* this.inPortions(size, (from, to) => {
            for (let start = from; start < to; start++) {
                if (solid[start] && !seen[start]) {
                    this.checkIsland(start);
                }
            }
        });
    }
    /** Follows a roof or wall to its borders and turns it into the other when it is too small. */
    private checkIsland(start: number): void {
        const { stride, solid, up, island, run: seen } = this;
        const isRoof = up[start] >= FACES_SKY;
        const enter = (next: number) => {
            if (solid[next] && !seen[next] && up[next] >= FACES_SKY === isRoof) {
                seen[next] = 1;
                island.push(next);
            }
        };
        let isUnderSky = false;
        island.length = 0;
        enter(start);
        for (let n = 0; n < island.length; n++) {
            const i = island[n];
            isUnderSky ||= !solid[i - stride] && !solid[i - 2 * stride];
            enter(i + 1);
            enter(i - 1);
            enter(i + stride);
            enter(i - stride);
        }
        if (!isUnderSky && island.length < (isRoof ? SMALLEST_ROOF : SMALLEST_WALL)) {
            for (const i of island) {
                up[i] = isRoof ? Math.min(up[i], 0.45) * 0.8 : Math.max(up[i], 0.55);
            }
        }
    }
    private measureWalls(): void {
        const { size, stride, solid, up, run, foot, depth } = this;
        run.fill(0, 0, size);
        foot.fill(0, 0, size);
        depth.fill(0, 0, size);
        for (let i = GAP * stride; i < size; i++) {
            if (solid[i]) {
                const above = i - stride;
                const isUnderSky = !solid[above] && !solid[above - stride];
                depth[i] = isUnderSky ? 1 : Math.min(255, (depth[above] || depth[above - stride]) + 1);
                if (up[i] < FACES_SKY) {
                    run[i] = Math.min(255, (run[above] || run[above - stride]) + 1);
                }
            }
        }
        for (let i = size - GAP * stride; i >= 0; i--) {
            if (run[i]) {
                foot[i] = Math.min(255, (foot[i + stride] || foot[i + 2 * stride]) + 1);
            }
        }
    }
    /** Single dots of another material are only shading: the surroundings decide. */
    private *settleKinds({ imageData, width, height }: IndexedPicture, { kinds }: PaletteReading): Generator<void> {
        const { stride, kind } = this;
        kind.fill(SurfaceKind.None, 0, this.size);
        // For every column the kinds in the rows around the present one.
        const columns = new Uint8Array((width + 2 * VOTERS + 1) * SURFACE_KINDS), votes = new Uint8Array(SURFACE_KINDS);
        const count = (row: number, change: number) => {
            for (let x = 0, i = row * width; x < width; x++, i++) {
                const own = imageData[i] ? kinds[imageData[i]] : -1;
                if (own >= 0) {
                    columns[(x + VOTERS + 1) * SURFACE_KINDS + own] += change;
                }
            }
        };
        for (let row = 0; row < Math.min(height, VOTERS); row++) {
            count(row, 1);
        }
        for (let y = 0, done = 0; y < height; y++, done += width) {
            if (y + VOTERS < height) {
                count(y + VOTERS, 1);
            }
            if (y > VOTERS) {
                count(y - VOTERS - 1, -1);
            }
            votes.fill(0);
            for (let i = 0; i < 2 * VOTERS * SURFACE_KINDS; i++) {
                votes[i % SURFACE_KINDS] += columns[i + SURFACE_KINDS];
            }
            for (let x = 0; x < width; x++) {
                const added = (x + 2 * VOTERS + 1) * SURFACE_KINDS, dropped = x * SURFACE_KINDS;
                for (let k = 0; k < SURFACE_KINDS; k++) {
                    votes[k] += columns[added + k] - columns[dropped + k];
                }
                const index = imageData[y * width + x];
                if (index) {
                    kind[(y + MARGIN) * stride + x + MARGIN] = elect(votes, kinds[index]);
                }
            }
            if (done > PORTION) {
                done = 0;
                yield;
            }
        }
        yield;
    }
    /** Average over a square of opaque pixels, which reaches `radius` to all sides. At most `MARGIN`. */
    average(source: Float32Array, radius: number, target: Float32Array): void {
        const { size, solid } = this;
        let weights = this.weights.get(radius);
        if (!weights) {
            weights = this.sumSquares(solid, radius, this.spareTables.pop() ?? new Float32Array(solid.length));
            this.weights.set(radius, weights);
        }
        this.sumSquares(source, radius, target);
        for (let i = 0; i < size; i++) {
            target[i] = weights[i] ? target[i] / weights[i] : 0;
        }
    }
    /** The empty margin makes it unnecessary to look for the ends of the rows. */
    private sumSquares(source: ArrayLike<number>, radius: number, target: Float32Array): Float32Array {
        const { size, stride, solid, rowSums, columnSums } = this;
        const reach = radius * stride;
        rowSums.fill(0, 0, size);
        columnSums.fill(0, 0, stride);
        for (let i = MARGIN * stride, sum = 0; i < size - MARGIN * stride; i++) {
            const next = i + radius, last = next - 2 * radius - 1;
            if (solid[next]) {
                sum += source[next];
            }
            if (solid[last]) {
                sum -= source[last];
            }
            rowSums[i] = sum;
        }
        target.fill(0, 0, size);
        for (let row = 0; row < size - reach; row += stride) {
            const last = row - 2 * reach - stride;
            for (let x = 0; x < stride; x++) {
                columnSums[x] += rowSums[row + x] - (last >= 0 ? rowSums[last + x] : 0);
                if (row >= reach) {
                    target[row - reach + x] = columnSums[x];
                }
            }
        }
        return target;
    }
}
function elect(votes: Uint8Array, own: number): SurfaceKind {
    let best = own >= 0 ? own : SurfaceKind.None, most = votes[best] + (own >= 0 ? OWN_VOTES : 0);
    for (let kind = 0; kind < SURFACE_KINDS; kind++) {
        if (votes[kind] > most) {
            best = kind;
            most = votes[kind];
        }
    }
    return best;
}
function clip(step: number): number {
    return Math.max(-0.3, Math.min(0.3, step));
}
