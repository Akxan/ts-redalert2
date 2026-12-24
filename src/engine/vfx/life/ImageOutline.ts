/** A picture of the game: colour numbers, 0 is empty, and its place on the canvas it was cut from. */
export interface GameImage {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly imageData: ArrayLike<number>;
}
/** The upper end of a chimney or a tower. */
export interface Opening {
    /** Middle of its far edge on the canvas. */
    readonly x: number;
    readonly y: number;
    readonly width: number;
}
const EMPTY_TOP = 32767;
const EMPTY_BOTTOM = -32768;
/** Something narrower is a mast and no roof. */
const ROOF_WIDTH = 9;
const OPENING_MIN = 4;
const OPENING_MAX = 64;
/** The sides of a chimney start where the upper edge breaks off by this much from one column to the next. */
const CLIFF = 4;
/** An opening is round: at its sides it may be this share of its width lower than in the middle. */
const ROUNDNESS = 0.25;
/** An opening is flat and not pointed: this share of its width is one level edge. */
const FLAT = 0.25;
/** How far a chimney rises above what is next to it, in widths. */
const SHAFT = 0.6;
/** One with a pointed end has to be really tall, or else it is an ornament. */
const POINTED_SHAFT = 2;
/** Upper and lower edge of a drawing, column by column, in pixels of its canvas. */
export class ImageOutline {
    /**
     * @param left Column of the first entry
     * @param tops Highest drawn pixel per column
     * @param bottoms Lowest drawn pixel per column
     */
    constructor(readonly left: number, private tops: Int16Array, private bottoms: Int16Array) { }
    /** Undefined for a picture without a single drawn pixel. */
    static read({ x, y, width, height, imageData }: GameImage): ImageOutline | undefined {
        const tops = new Int16Array(Math.max(0, width)).fill(EMPTY_TOP);
        const bottoms = new Int16Array(tops.length).fill(EMPTY_BOTTOM);
        let first = tops.length;
        let last = -1;
        for (let row = 0; row < height; row++) {
            for (let column = 0; column < width; column++) {
                if (imageData[column + row * width]) {
                    tops[column] = Math.min(tops[column], y + row);
                    bottoms[column] = y + row;
                    first = Math.min(first, column);
                    last = Math.max(last, column);
                }
            }
        }
        return last < 0 ? undefined
            : new ImageOutline(x + first, tops.slice(first, last + 1), bottoms.slice(first, last + 1));
    }
    /** Stand-in for a missing picture: a block on a foundation, the canvas starts at its back corner. */
    static ofBlock(tilesX: number, tilesY: number, rise: number): ImageOutline {
        const left = -tilesY * 30;
        const count = (tilesX + tilesY) * 30 + 1;
        const front = left + tilesX * 30;
        const tops = new Int16Array(count);
        const bottoms = new Int16Array(count);
        for (let i = 0; i < count; i++) {
            const column = left + i;
            tops[i] = Math.round(Math.abs(column) / 2 - rise);
            bottoms[i] = Math.round((tilesX + tilesY) * 15 - Math.abs(column - front) / 2);
        }
        return new ImageOutline(left, tops, bottoms);
    }
    get width(): number {
        return this.tops.length;
    }
    get right(): number {
        return this.left + this.width - 1;
    }
    /** False for columns outside the drawing and for gaps between its parts. */
    has(column: number): boolean {
        return (this.tops[column - this.left] ?? EMPTY_TOP) !== EMPTY_TOP;
    }
    /** Only valid where `has` is true. */
    topAt(column: number): number {
        return this.tops[column - this.left];
    }
    /** Only valid where `has` is true. */
    bottomAt(column: number): number {
        return this.bottoms[column - this.left];
    }
    /** Highest drawn point, the middle one if there are several side by side. */
    highest(): { x: number; y: number } {
        let start = 0;
        for (let i = 1; i < this.width; i++) {
            if (this.tops[i] < this.tops[start]) {
                start = i;
            }
        }
        let end = start;
        while (this.tops[end + 1] === this.tops[start]) {
            end++;
        }
        return { x: this.left + Math.floor((start + end) / 2), y: this.tops[start] };
    }
    /** Middle of the highest place that is wide enough to stand on. */
    findRoof(): { x: number; y: number } {
        const last = this.width - ROOF_WIDTH;
        if (last < 0) {
            return this.highest();
        }
        let start = 0;
        let end = 0;
        let y = Infinity;
        for (let i = 0; i <= last; i++) {
            let lowest = -Infinity;
            for (let j = i; j < i + ROOF_WIDTH; j++) {
                lowest = Math.max(lowest, this.tops[j]);
            }
            if (lowest < y) {
                y = lowest;
                start = end = i;
            }
            else if (lowest === y && end === i - 1) {
                end = i;
            }
        }
        return { x: this.left + Math.floor((start + end + ROOF_WIDTH - 1) / 2), y };
    }
    getBounds(): { left: number; right: number; top: number; bottom: number } {
        return { left: this.left, right: this.right, top: this.highest().y, bottom: this.lowest() };
    }
    /** Row of the lowest drawn point. */
    lowest(): number {
        return this.bottoms.reduce((lowest, bottom) => Math.max(lowest, bottom), EMPTY_BOTTOM);
    }
    /** Chimneys and towers from left to right. Corners and ridges of roofs, masts and spires do not count. */
    findOpenings(): Opening[] {
        const openings: Opening[] = [];
        let start = 0;
        while (start < this.width) {
            let end = start;
            while (this.tops[end + 1] === this.tops[start]) {
                end++;
            }
            const opening = this.tops[start] === EMPTY_TOP ? undefined : this.getOpening(start, end);
            // An uneven edge has several level parts.
            if (opening && opening.x !== openings[openings.length - 1]?.x) {
                openings.push(opening);
            }
            start = end + 1;
        }
        return openings;
    }
    /** The opening with this level edge, undefined if it is not the highest part between two vertical sides. */
    private getOpening(start: number, end: number): Opening | undefined {
        const left = this.findCliff(start, -1);
        const right = this.findCliff(end, 1);
        if (!left || !right) {
            return undefined;
        }
        const y = this.tops[start];
        const width = right.index - left.index + 1;
        const depth = Math.max(this.tops[left.index], this.tops[right.index]) - y;
        const shaft = end - start + 1 >= width * FLAT ? SHAFT : POINTED_SHAFT;
        const isChimney = width >= OPENING_MIN && width <= OPENING_MAX && depth <= width * ROUNDNESS + 1 &&
            Math.max(left.height, right.height) >= width * shaft;
        return isChimney ? { x: this.left + Math.round((left.index + right.index) / 2), y, width } : undefined;
    }
    /** Where the upper edge breaks off on one side, undefined if something higher comes first or it only slopes away. */
    private findCliff(from: number, step: number): { index: number; height: number } | undefined {
        const { tops } = this;
        const lowest = tops[from] + OPENING_MAX * ROUNDNESS;
        for (let i = from; tops[i] >= tops[from] && tops[i] <= lowest; i += step) {
            const height = this.getStep(i, step);
            if (height >= CLIFF) {
                return { index: i, height };
            }
        }
        return undefined;
    }
    /** How far the upper edge drops next to a column, over as many columns as it goes on dropping. */
    private getStep(index: number, step: number): number {
        const { tops, bottoms } = this;
        let i = index;
        while ((tops[i + step] ?? EMPTY_TOP) - tops[i] >= CLIFF) {
            i += step;
        }
        // Next to the drawing there is only the ground.
        const isOutside = (tops[i] ?? EMPTY_TOP) === EMPTY_TOP;
        return (isOutside ? bottoms[i - step] : tops[i]) - tops[index];
    }
}
