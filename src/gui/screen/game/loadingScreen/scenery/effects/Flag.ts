import { gradient } from '../colors';
import type { Layer } from '../Layer';
/** What a flag shows at a place, both from 0 (at the pole, top) to 1: the number of one of its colours. */
export interface FlagDesign {
    colors: readonly string[];
    /** @param grain Height of a pixel, so that nothing gets lost between the pixels of small flags */
    at(along: number, down: number, grain?: number): number;
}
export interface FlagOptions {
    /** Upper corner at the pole. */
    x: number;
    y: number;
    width: number;
    height: number;
    design: FlagDesign;
    /** The same colour in the shade and in the light of the picture. */
    shade: string;
    light: string;
    /** 1 blows to the right, -1 to the left. */
    side?: 1 | -1;
    /** Waves per second. */
    speed?: number;
    /** Share of its height by which the free end hangs down. */
    droop?: number;
    wave?: number;
}
const TONES = 9;
/** A flag in the wind. Folds run from the upper corner at the pole down to the free end. */
export class Flag {
    private readonly tones: Uint32Array[];
    private readonly x: number;
    private readonly y: number;
    private readonly tops: Float32Array;
    private readonly bottoms: Float32Array;
    constructor(private readonly options: FlagOptions) {
        const { design, shade, light, width } = options;
        this.x = Math.round(options.x);
        this.y = Math.round(options.y);
        this.tones = design.colors.map((own) => gradient(TONES, mixHex(own, shade, 0.72), mixHex(own, shade, 0.4), own, mixHex(own, light, 0.42)));
        this.tops = new Float32Array(width + 1);
        this.bottoms = new Float32Array(width + 1);
    }
    draw(layer: Layer, time: number): void {
        const { width, height, side = 1, speed = 0.85, droop = 0.2, wave = 0.085, design } = this.options, { x, y, tops, bottoms } = this;
        const turn = time * speed * Math.PI * 2, reach = height * (wave * 2 + droop) + 3;
        layer.touch(Math.min(x, x + side * width), y - reach, Math.max(x, x + side * width), y + height + reach);
        // The free end swings a little to and fro, so the cloth is not always equally long.
        const length = Math.round(width * (0.955 + 0.03 * Math.sin(turn * 0.37) + 0.015 * Math.sin(turn * 0.83 + 1)));
        for (let i = 0; i <= length; i++) {
            const s = i / length, loose = 0.12 + 0.88 * s ** 0.8, sag = droop * height * s ** 1.6;
            const swing = (v: number): number => (Math.sin(s * 7.4 + v * 1.1 - turn) + 0.42 * Math.sin(s * 13.1 - v * 1.6 - turn * 1.63 + 0.7)) * wave * height * loose;
            tops[i] = y + sag + swing(0);
            bottoms[i] = y + height + sag * 0.86 + swing(1);
        }
        for (let i = 0; i <= length; i++) {
            const s = i / length, loose = 0.2 + 0.8 * s ** 0.7, top = Math.round(tops[i]), bottom = Math.round(bottoms[i]), px = side > 0 ? x + i : x - i;
            for (let py = top; py < bottom; py++) {
                const v = (py + 0.5 - tops[i]) / (bottoms[i] - tops[i]), phase = s * 7.4 + v * 1.1 - turn, second = s * 13.1 - v * 1.6 - turn * 1.63 + 0.7;
                // Light falls on the side of a fold that turns up to it.
                const lit = 0.52 + (Math.cos(phase + 0.5) * 0.36 + Math.cos(second) * 0.15) * loose - (py === bottom - 1 ? 0.2 : 0) + (py === top ? 0.12 : 0) - (i < 2 ? 0.18 : 0);
                const tones = this.tones[design.at(Math.min(0.9999, s), Math.max(0, Math.min(0.9999, v)))];
                layer.set(px, py, tones[Math.max(0, Math.min(TONES - 1, Math.floor(lit * TONES)))]);
            }
        }
    }
}
function mixHex(a: string, b: string, share: number): string {
    const mix = (from: number): string => Math.round(parseInt(a.slice(from, from + 2), 16) * (1 - share) + parseInt(b.slice(from, from + 2), 16) * share).toString(16).padStart(2, '0');
    return `#${mix(1)}${mix(3)}${mix(5)}`;
}
