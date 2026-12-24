import { IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import { readAtlas } from "../gore/SoldierArt";
/** Moments of the small waves around something. */
export const LINE_FRAMES = 3;
/** Pixels to both sides that they reach beyond it. */
const SPRAY = 3;
/** Tones of the row "sea". */
const DEEP = 1;
const DARK = 2;
const CREST = 5;
const BRIGHT = 6;
/** Where the water touches something that is drawn from several sides. */
export interface Waterline {
    /** `LINE_FRAMES` images for each image of it, to be drawn behind it. */
    readonly sprite: SpriteRef;
    /** Pixels from the middle of its image down to the middle of the water around it. */
    readonly drops: readonly number[];
}
/** Draws the water along the lower edges of things when they swim for the first time. */
export class Waterlines {
    private lines = new Map<string, Waterline | undefined>();
    constructor(private bank: SpriteBank) { }
    /** Undefined when there is no room for more pictures. */
    find(sprite: SpriteRef): Waterline | undefined {
        if (!this.lines.has(sprite.name)) {
            this.lines.set(sprite.name, this.create(sprite));
        }
        return this.lines.get(sprite.name);
    }
    private create(sprite: SpriteRef): Waterline | undefined {
        const images: IndexedCanvas[] = [];
        const drops: number[] = [];
        for (let i = 0; i < sprite.x.length; i++) {
            const image = readAtlas(this.bank, sprite, i);
            const edge = findLowerEdge(image);
            const rows = edge.filter((y) => y >= 0);
            const top = rows.length ? Math.min(...rows) : 0;
            const height = (rows.length ? Math.max(...rows) : 0) - top + 4;
            for (let frame = 0; frame < LINE_FRAMES; frame++) {
                images.push(drawWater(edge, top, height, frame));
            }
            drops.push(top - 1 + (height - image.height) / 2);
        }
        const water = this.bank.capture(`${sprite.name}:line`, images, LINE_FRAMES);
        return water && { sprite: water, drops };
    }
}
/** The lowest row of a picture in every column, -1 where there is nothing. */
function findLowerEdge({ width, height, data }: IndexedCanvas): number[] {
    return Array.from({ length: width }, (_, x) => {
        let y = height - 1;
        while (y >= 0 && !data[x + y * width]) {
            y--;
        }
        return y;
    });
}
/** A dark line that is still there when a wave lifts the thing, its shadow in the water, and crests that run along it. */
function drawWater(edge: readonly number[], top: number, height: number, frame: number): IndexedCanvas {
    const canvas = new IndexedCanvas(edge.length + SPRAY * 2, height);
    const left = edge.findIndex((y) => y >= 0);
    const right = edge.length - 1 - [...edge].reverse().findIndex((y) => y >= 0);
    edge.forEach((bottom, x) => {
        if (bottom < 0) {
            return;
        }
        const row = bottom - top + 1;
        const isInside = x > left + 1 && x < right - 1;
        canvas.rect(x + SPRAY, row - 1, 1, 3, isInside ? DEEP : DARK);
        if (!isInside || (x + frame) % 3 === 0) {
            canvas.set(x + SPRAY, row + 1, 0);
        }
        if (isInside && (x + frame * 3) % 9 < 2) {
            canvas.set(x + SPRAY, row + 2, CREST);
        }
    });
    const crest = (x: number, side: number, wide: number, color: number) => {
        for (let i = 1; i <= wide; i++) {
            canvas.set(x + SPRAY + side * i, edge[x] - top + 1, color);
        }
    };
    if (left >= 0) {
        crest(left, -1, [2, 1, 3][frame], [BRIGHT, CREST, CREST][frame]);
        crest(right, 1, [1, 3, 2][frame], [CREST, CREST, BRIGHT][frame]);
    }
    return canvas;
}
