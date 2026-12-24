import { blend, type Color } from '../colors';
import { Matter, type Layer } from '../Layer';
import { between, chance } from './chance';
/** All pixels of a plane that show the same matter. */
class Spots {
    readonly x: Int16Array;
    readonly y: Int16Array;
    readonly at: Int32Array;
    constructor(layer: Layer, matter: Matter, take: (x: number, y: number, i: number) => boolean = () => true) {
        const at: number[] = [];
        layer.matter.forEach((m, i) => {
            if (m === matter && take((i % layer.width) + layer.x, Math.floor(i / layer.width) + layer.y, i)) {
                at.push(i);
            }
        });
        this.at = Int32Array.from(at);
        this.x = Int16Array.from(at, (i) => (i % layer.width) + layer.x);
        this.y = Int16Array.from(at, (i) => Math.floor(i / layer.width) + layer.y);
    }
}
/** Pixels to one side at which the reflections still find water. */
const REACH = 4;
/** Water whose reflections run to and fro line by line. */
export class Ripples {
    /** Pieces of lines, because neighbours move together: first pixel, column, row, length, room to the left and to the right. */
    private readonly pieces: Int32Array;
    constructor(private readonly layer: Layer, take: (x: number, y: number) => boolean = () => true) {
        const { width, height, matter, x: left, y: top } = layer, pieces: number[] = [];
        const wet = (i: number, row: number): boolean => i >= row && i < row + width && matter[i] === Matter.Water;
        for (let j = 0; j < height; j++) {
            const row = j * width;
            for (let i = 0; i < width;) {
                const first = i;
                while (i < width && matter[row + i] === Matter.Water && take(left + i, top + j) && (i === first || (left + i) & 31)) {
                    i++;
                }
                if (i === first) {
                    i++;
                    continue;
                }
                let before = 0, behind = 0;
                while (before < REACH && wet(row + first - before - 1, row)) {
                    before++;
                }
                while (behind < REACH && wet(row + i + behind, row)) {
                    behind++;
                }
                pieces.push(row + first, left + first, top + j, i - first, before, behind);
            }
        }
        this.pieces = Int32Array.from(pieces);
    }
    /** @param reach Pixels to both sides, in a line */
    draw(time: number, reach: (y: number) => number): void {
        const { layer, pieces } = this, { pixels, rest } = layer;
        let line = -1, strength = 0;
        for (let k = 0; k < pieces.length; k += 6) {
            const first = pieces[k], x = pieces[k + 1], y = pieces[k + 2], length = pieces[k + 3];
            if (y !== line) {
                line = y;
                strength = reach(y);
            }
            const swing = Math.round((Math.sin(y * 1.31 + time * 2.3) + 0.6 * Math.sin(y * 0.47 - time * 1.7 + ((x | 31) + 1) * 0.021)) * strength), shift = Math.max(-pieces[k + 4], Math.min(pieces[k + 5], swing));
            if (!shift) {
                continue;
            }
            for (let i = first, end = first + length; i < end; i++) {
                pixels[i] = rest[i + shift];
            }
            layer.touch(x, y, x + length - 1, y);
        }
    }
}
/** Lamps and windows: some go out for a while, some flicker. What hangs together in a cell is one window. */
export class Lights {
    private readonly spots: Spots;
    private readonly window: Int32Array;
    /** @param share How many of them live, `take` where */
    constructor(private readonly layer: Layer, private readonly dark: Color, share: number, cell: readonly [number, number] = [12, 12], take: (x: number, y: number) => boolean = () => true) {
        const { matter, width } = layer, window = new Int32Array(matter.length).fill(-1);
        for (let i = 0; i < matter.length; i++) {
            if (matter[i] !== Matter.Lamp || window[i] >= 0) {
                continue;
            }
            const inside = (k: number) => Math.floor((k % width) / cell[0]) === Math.floor((i % width) / cell[0]) && Math.floor(k / width / cell[1]) === Math.floor(i / width / cell[1]);
            const open = [i];
            window[i] = i;
            while (open.length) {
                const k = open.pop()!;
                for (const next of [k - 1, k + 1, k - width, k + width]) {
                    if (matter[next] === Matter.Lamp && window[next] < 0 && inside(next)) {
                        window[next] = i;
                        open.push(next);
                    }
                }
            }
        }
        this.spots = new Spots(layer, Matter.Lamp, (x, y, i) => chance(window[i], 3) < share && take(x, y));
        this.window = this.spots.at.map((i) => window[i]);
    }
    draw(time: number): void {
        const { layer, spots, window } = this;
        for (let k = 0; k < spots.at.length; k++) {
            const lamp = window[k], period = 3 + chance(lamp, 5) * 9, phase = (time / period + chance(lamp, 6)) % 1;
            if (phase < 0.42) {
                const i = spots.at[k];
                layer.pixels[i] = blend(layer.rest[i], this.dark, phase < 0.02 || phase > 0.4 ? 90 : 178);
                layer.touch(spots.x[k], spots.y[k], spots.x[k], spots.y[k]);
            }
        }
    }
}
export interface GlitterOptions {
    /** The spot on the horizon under the light, and how far down its path reaches. */
    x: number;
    y: number;
    down: number;
    /** Half the width of the path at the horizon and at its end. */
    spread: readonly [number, number];
    count: number;
    /** From faint to bright. */
    colors: Uint32Array;
}
/** Low light on moving water: dashes that flash up along a path towards the viewer. */
export class Glitter {
    constructor(private readonly layer: Layer, private readonly options: GlitterOptions) { }
    draw(time: number): void {
        const { layer, options: { x, y, down, spread, count, colors } } = this;
        for (let i = 0; i < count; i++) {
            const turn = time / between(0.7, 1.8, chance(i, 1)) + chance(i, 2), round = Math.floor(turn), bright = Math.sin((turn - round) * Math.PI), depth = chance(i, round, 3) ** 1.4;
            const row = Math.round(y + 1 + depth * down), side = (chance(i, round, 4) + chance(i, round, 5) + chance(i, round, 6)) / 1.5 - 1, column = Math.round(x + side * between(spread[0], spread[1], depth)), half = Math.round(between(0.8, 5, depth) * bright);
            const value = colors[Math.min(colors.length - 1, Math.floor(bright * colors.length))];
            layer.touch(column - half, row, column + half, row);
            for (let px = column - half; px <= column + half; px++) {
                const k = layer.at(px, row);
                if (k >= 0 && layer.matter[k] === Matter.Water) {
                    layer.pixels[k] = value;
                }
            }
        }
    }
}
