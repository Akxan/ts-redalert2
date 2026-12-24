import { blend, color, type Color } from '../colors';
import type { Layer } from '../Layer';
import { between, chance } from './chance';
import { stamp } from './stamp';
/** Canopies with someone under them, from near to far: l light, L silk, d shade, a lines, m the jumper. */
const OPEN = [
    ['  lll  ', ' lLLLL ', 'lLLLLdd', 'l L d d', ' a   a ', '  a a  ', '   m   ', '   m   ', '   m   '],
    [' lll ', 'lLLdd', 'l L d', ' a a ', '  m  ', '  m  '],
    [' lL ', 'lLLd', ' aa ', ' m  '],
];
const FALLING = [['m', 'm', 'm'], ['m', 'm'], ['m']];
const PULLED = [['l', 'l', 'L', 'a', 'm', 'm', 'm'], ['l', 'L', 'm', 'm'], ['l', 'm']];
/** Seconds of free fall, and until the canopy is full. */
const FALL = 0.9, FULL = 1.25;
export interface ChutesOptions {
    /** Seconds between two jumpers, and until one is gone. */
    every: number;
    life: number;
    /** Where number `i` leaves the aircraft at this moment and how far away it is, 0 near .. 2 far. Nothing if nobody jumps. */
    door(i: number, moment: number): readonly [x: number, y: number, away: 0 | 1 | 2] | undefined;
    /** Way per second of an open canopy. */
    drift: number;
    sink: number;
    /** What the air does to colours far away. */
    haze: string;
}
/** Many small paratroopers in the distance. */
export class Chutes {
    private readonly colors: Record<string, Color>[];
    constructor(private readonly options: ChutesOptions) {
        const haze = color(options.haze), tones: Record<string, string> = { l: '#fff3cf', L: '#dcc496', d: '#8c866a', a: '#5d7480', m: '#22304a' };
        this.colors = [0, 80, 128].map((share) => Object.fromEntries(Object.entries(tones).map(([key, hex]) => [key, blend(color(hex), haze, share)])));
    }
    draw(layer: Layer, time: number): void {
        const { every, life, door, drift, sink } = this.options;
        for (let i = Math.ceil((time - life) / every); i * every <= time; i++) {
            const age = time - i * every, from = door(i, i * every);
            if (!from) {
                continue;
            }
            const [x, y, away] = from, size = 1 - away * 0.28, open = Math.max(0, age - FALL);
            const down = (Math.min(age, FALL) ** 2 * 17 + Math.min(open, 0.35) * 14 + open * sink * between(0.85, 1.15, chance(i, 1))) * size;
            const px = x + (drift * open + Math.sin(open * 0.9 + i) * 2.2 * Math.min(1, open)) * size, rows = (age < FALL ? FALLING : age < FULL ? PULLED : OPEN)[away];
            stamp(layer, px - rows[0].length / 2, y + down - rows.length, rows, this.colors[away]);
        }
    }
}
