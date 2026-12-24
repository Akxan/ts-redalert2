import { hash, lumps, NoiseTile, tileLumps } from "./noise";
import { FACES_SKY, MARGIN, SurfaceReader, type IndexedPicture } from "./SurfaceReader";
import { SurfaceKind, type PaletteReading } from "./SurfaceKind";
import { BYTES_PER_PLACE, writePlace, type PlaceWear } from "./wearFormat";
import { WearOrder } from "./WearOrder";
/** Rows of snow that hang over a ledge. */
const OVERHANG = 2;
/** The mouth of a chimney is dark and near its upper end, which is narrow. That of a cooling tower is black. */
const MOUTH = { tone: 0.42, black: 0.22, depth: 9, halfWidth: 9, height: 3 };
/** Share of such places nearby from which on snow melts. */
const WARM = 0.03;
/** An empty place where the next piece of a bridge goes on: as white as can be, so that no edge is drawn there. */
const NEXT_ROAD: PlaceWear = { wear: 0, snow: 1, kind: SurfaceKind.None, run: 0, up: 1, foot: 0 };
interface Patterns {
    readonly wall: NoiseTile;
    /** Lies in the plane of the ground */
    readonly roof: NoiseTile;
    /** Length of the streaks by column */
    readonly streaks: NoiseTile;
    readonly snow: NoiseTile;
}
function createPatterns(): Patterns {
    return {
        wall: new NoiseTile((x, y) => 0.45 * tileLumps(x, y, 1, 46, 9) + 0.35 * tileLumps(x, y, 2, 14, 12) + 0.2 * tileLumps(x, y, 7, 53, 32)),
        roof: new NoiseTile((x, y) => 0.62 * lumps((x + 2 * y) / 12.8, (x - 2 * y) / 12.8, 3, 10) + 0.38 * tileLumps(x, y, 4, 30, 56)),
        streaks: new NoiseTile((x) => 4 + 24 * tileLumps(x, 0, 5, 75, 1) ** 2),
        snow: new NoiseTile((x, y) => 0.6 * tileLumps(x, y, 8, 26, 49) + 0.4 * tileLumps(x, y, 9, 61, 91)),
    };
}
/** Draws the wear map of a picture, see `PlaceWear`. */
export class PictureMapPainter {
    private readonly reader = new SurfaceReader();
    private patterns!: Patterns;
    private wear = new Float32Array(0);
    /** Share of openings around each place that warm air comes from */
    private warmth = new Float32Array(0);
    private readonly order = new WearOrder();
    private readonly place: PlaceWear = { wear: 0, snow: 0, kind: SurfaceKind.None, run: 0, up: 0, foot: 0 };
    /**
     * @param target Texture of the width `targetWidth`, the picture goes to `left`, `top`
     * @param originX Place of the picture's corner next to the other pictures of the same object
     * @param isRoad It shows a piece of a bridge
     */
    *paint(picture: IndexedPicture, palette: PaletteReading, target: Uint8Array, targetWidth: number, left: number, top: number, originX: number, originY: number, isRoad: boolean = false): Generator<void> {
        this.patterns ??= createPatterns();
        yield;
        yield* this.reader.read(picture, palette);
        const { reader, order } = this, { size } = reader;
        if (this.wear.length < size) {
            this.wear = new Float32Array(size);
            this.warmth = new Float32Array(size);
        }
        if (isRoad) {
            yield* reader.inPortions(size, (from, to) => this.pave(from, to));
        }
        yield* reader.inPortions(size, (from, to) => this.measureWear(from, to, originX, originY));
        // Rust comes in stains, not in single dots.
        reader.average(this.wear, 1, this.wear);
        yield;
        yield* reader.inPortions(size, (from, to) => this.spareLights(from, to));
        order.count(this.wear, size);
        yield;
        this.findMouths();
        reader.average(this.warmth, 3, this.warmth);
        yield;
        const { imageData, width, height } = picture;
        yield* reader.inPortions(width * height, (from, to) => {
            for (let source = from; source < to; source++) {
                const x = source % width, y = (source - x) / width;
                const i = (y + MARGIN) * reader.stride + x + MARGIN, offset = ((top + y) * targetWidth + left + x) * BYTES_PER_PLACE;
                if (isRoad && !imageData[source] && this.isBesideRoad(i)) {
                    writePlace(target, offset, NEXT_ROAD);
                }
                else {
                    this.write(i, !imageData[source], x + originX, y + originY, target, offset);
                }
            }
        });
    }
    /** What is grey and flat on a bridge is asphalt. */
    private pave(from: number, to: number): void {
        const { kind, up } = this.reader;
        for (let i = from; i < to; i++) {
            if (kind[i] === SurfaceKind.Metal && up[i] >= FACES_SKY) {
                kind[i] = SurfaceKind.Masonry;
            }
        }
    }
    private isBesideRoad(i: number): boolean {
        const { solid, up, stride } = this.reader;
        return [i - stride, i + stride].some((beside) => solid[beside] && up[beside] >= FACES_SKY);
    }
    /** How soon a place suffers: joints, edges and ledges first, then streaks below them and spots, at last the open plates. */
    private measureWear(from: number, to: number, originX: number, originY: number): void {
        const { patterns, wear, reader: { stride, solid, tone, softTone, up, run, foot, depth } } = this;
        for (let i = from; i < to; i++) {
            wear[i] = 0;
            if (!solid[i]) {
                continue;
            }
            const column = i % stride, x = column - MARGIN + originX, y = (i - column) / stride - MARGIN + originY;
            const isWall = up[i] < FACES_SKY, shade = softTone[i] - tone[i];
            let early = 0.62 * Math.min(1, Math.abs(shade) * 9 + Math.max(0, shade) * 5);
            if (depth[i] <= 2) {
                early = Math.max(early, 0.5);
            }
            if (isWall) {
                const length = patterns.streaks.at(x, 0);
                early = Math.max(early, 0.8 * Math.exp(-run[i] / 4), run[i] < length ? 0.25 + 0.55 * (1 - run[i] / length) : 0, 0.55 - 0.09 * foot[i]);
            }
            wear[i] = 0.02 + 0.52 * (isWall ? patterns.wall : patterns.roof).at(x, y) + 0.48 * early + 0.04 * hash(x, y, 6);
        }
    }
    private spareLights(from: number, to: number): void {
        const { wear, reader: { kind } } = this;
        for (let i = from; i < to; i++) {
            if (kind[i] === SurfaceKind.None || kind[i] === SurfaceKind.Glass) {
                wear[i] = 0;
            }
        }
    }
    private findMouths(): void {
        const { warmth, reader: { size, stride, solid, tone, up, depth } } = this, { halfWidth, height } = MOUTH;
        const tops = new Int32Array(stride + 2 * halfWidth).fill(size);
        for (let i = size - 1; i >= 0; i--) {
            if (solid[i]) {
                tops[(i % stride) + halfWidth] = i;
            }
        }
        for (let i = 0; i < size; i++) {
            const column = i % stride, limit = tops[column + halfWidth] + height * stride;
            const isNarrow = tops[column] > limit && tops[column + 2 * halfWidth] > limit;
            warmth[i] = Number(solid[i] && up[i] >= FACES_SKY && depth[i] <= MOUTH.depth && tone[i] < (isNarrow ? MOUTH.tone : MOUTH.black));
        }
    }
    private write(i: number, isEmpty: boolean, x: number, y: number, target: Uint8Array, offset: number): void {
        const { reader: { kind, up, run, foot }, wear, order, place } = this;
        place.wear = order.of(wear[i]);
        place.snow = this.snowAt(i, x, y);
        place.kind = kind[i];
        place.run = run[i];
        place.up = isEmpty ? 0 : up[i];
        place.foot = foot[i];
        writePlace(target, offset, place);
    }
    private snowAt(i: number, x: number, y: number): number {
        const { patterns, warmth, reader: { stride, solid, kind, up, run, depth } } = this;
        if (!solid[i]) {
            const below = solid[i + stride] ? i + stride : i + 2 * stride;
            return solid[below] && depth[below] === 1 && up[below] > 0.35 && warmth[below] <= WARM ? 0.06 + 0.22 * patterns.snow.at(x, y) : 0;
        }
        if (kind[i] === SurfaceKind.None || warmth[i] > WARM) {
            return 0;
        }
        const lump = patterns.snow.at(x, y);
        if (depth[i] <= 2) {
            return 0.62 + 0.38 * lump;
        }
        if (up[i] >= FACES_SKY) {
            const isEdge = up[i + stride] < FACES_SKY || up[i + 2 * stride] < FACES_SKY;
            return Math.min(1, 0.2 + 0.5 * Math.min(1, (up[i] - FACES_SKY) * 2.6) + 0.3 * lump + (isEdge ? 0.12 : 0));
        }
        return run[i] <= OVERHANG ? 0.1 + 0.24 * lump : 0;
    }
}
