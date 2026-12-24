import type { Bitmap } from "./Bitmap";
import { CLEAR, SNOW } from "./Palette";
/**
 * Snow that settles on a layer and melts again. Every place gets a turn number once; covering the layer
 * then only means painting or restoring the places between the old and the new amount.
 */
export class SnowCover {
    private readonly places: Uint32Array;
    private readonly bare: Uint8Array;
    private readonly snow: Uint8Array;
    private settled = 0;
    /** @param turn 0..254 decides how early a pixel turns white, 255 never */
    constructor(private readonly bitmap: Bitmap, turn: (x: number, y: number) => number, tone: (x: number, y: number) => number) {
        const { width, height, data } = bitmap;
        const counts = new Uint32Array(257);
        const turns = new Uint8Array(data.length).fill(255);
        for (let y = 0, at = 0; y < height; y++) {
            for (let x = 0; x < width; x++, at++) {
                if (data[at] !== CLEAR) {
                    turns[at] = turn(x, y);
                    counts[turns[at] + 1]++;
                }
            }
        }
        counts[256] = 0;
        for (let i = 1; i < 256; i++) {
            counts[i] += counts[i - 1];
        }
        const total = counts[255];
        this.places = new Uint32Array(total);
        this.bare = new Uint8Array(total);
        this.snow = new Uint8Array(total);
        for (let at = 0; at < data.length; at++) {
            if (turns[at] !== 255) {
                const slot = counts[turns[at]]++;
                this.places[slot] = at;
                this.snow[slot] = SNOW + tone(at % width, Math.floor(at / width));
            }
        }
    }
    /** @param limit most pixels to change at once @returns true when something changed */
    set(amount: number, limit: number = Infinity): boolean {
        const { places, bitmap, bare, snow } = this;
        const goal = Math.round(Math.min(1, Math.max(0, amount)) * places.length);
        const before = this.settled;
        const target = goal > before ? Math.min(goal, before + limit) : Math.max(goal, before - limit);
        for (; this.settled < target; this.settled++) {
            const at = places[this.settled];
            bare[this.settled] = bitmap.data[at];
            bitmap.data[at] = snow[this.settled];
        }
        while (this.settled > target) {
            this.settled--;
            const at = places[this.settled];
            // Shell holes that were blown into the snow stay as they are.
            if (bitmap.data[at] === snow[this.settled]) {
                bitmap.data[at] = bare[this.settled];
            }
        }
        return before !== target;
    }
}
/** Turn numbers for things that stand upright: snow lies on their upper edges only. */
export function edgeTurn(bitmap: Bitmap, depth: number): (x: number, y: number) => number {
    const { width, data } = bitmap;
    return (x, y) => {
        for (let up = 1; up <= depth; up++) {
            if (y - up < 0 || data[(y - up) * width + x] === CLEAR) {
                // Wide ledges catch more than single twigs.
                const wide = (x > 0 && data[y * width + x - 1] !== CLEAR ? 1 : 0) + (x + 1 < width && data[y * width + x + 1] !== CLEAR ? 1 : 0);
                const hash = Math.imul(x * 73 + y * 151, 0x9e3779b1) >>> 25;
                return Math.min(254, (up - 1) * 90 + hash + (2 - wide) * 60);
            }
        }
        return 255;
    };
}
