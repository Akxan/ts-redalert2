import type { Look } from "./Atmosphere";
import type { Bitmap } from "./Bitmap";
import { BANK_SHIFT, BAYER4, BAYER8, Bank, CLEAR, COLOR_COUNT, DARKER, FIRE, LINEAR, RGBA, nearestColor, type Rgb } from "./Palette";
const BANK_BITS = 3 << BANK_SHIFT;
const LEVELS = 17;
const HAZE_LEVELS = 17;
/** Warm light comes from fire and guns, cold light from lightning, coils and searchlights. */
const WARM: Rgb = [1.9, 1.05, 0.42];
const COLD: Rgb = [0.75, 1.15, 1.75];
/** How far local light reaches into each depth bank. The sky only glows. */
const LIGHT_REACH = [0, 0.5, 0.85, 1] as const;
const AIR_GLOW = 0.085;
const KNEE = 0.62;
/** Drifting fog lies thicker over far things. */
const MIST_REACH = [150, 256, 176, 62] as const;
/** Round falloff sprites are shared: one per radius step. */
const falloffs = new Map<number, Uint8Array>();
function falloff(radius: number): Uint8Array {
    let sprite = falloffs.get(radius);
    if (!sprite) {
        const size = radius * 2 + 1;
        sprite = new Uint8Array(size * size);
        for (let y = -radius; y <= radius; y++) {
            for (let x = -radius; x <= radius; x++) {
                const t = 1 - Math.hypot(x, y) / (radius + 0.5);
                sprite[(y + radius) * size + x + radius] = t <= 0 ? 0 : Math.round(255 * t * t * (3 - 2 * t));
            }
        }
        falloffs.set(radius, sprite);
    }
    return sprite;
}
/** One colour channel: light on a surface, then the air in front of it. */
function channel(base: number, ambient: number, haze: number, tint: number, light: number, mix: number): number {
    const surface = base * (ambient + tint * light) + 0.012 * tint * light;
    const air = haze * (1 + 0.6 * light * tint);
    const sum = surface + (air - surface) * mix;
    // Bright surfaces next to a flash keep some of their drawing.
    return sum < KNEE ? sum : KNEE + (sum - KNEE) * 0.4;
}
/** All colours of one depth bank under one light. */
function fillSurface(table: Uint8Array, from: number, ambient: Rgb, haze: Rgb, tint: Rgb, light: number, mix: number): void {
    for (let color = 0; color < COLOR_COUNT; color++) {
        const base = LINEAR[color];
        table[from + color] = nearestColor(
            channel(base[0], ambient[0], haze[0], tint[0], light, mix),
            channel(base[1], ambient[1], haze[1], tint[1], light, mix),
            channel(base[2], ambient[2], haze[2], tint[2], light, mix),
        );
    }
}
/** The sky under one light. Fire is brighter than any light that falls on it, clouds keep their drawing while they light up. */
function fillGlow(table: Uint8Array, from: number, tint: Rgb, power: number): void {
    const gain = 1 + 2.6 * power;
    const add = power * AIR_GLOW;
    for (let color = 0; color < COLOR_COUNT; color++) {
        const base = LINEAR[color];
        table[from + color] = power === 0 || (color >= FIRE + 2 && color < FIRE + 7)
            ? color
            : nearestColor(Math.min(1, base[0] * gain + tint[0] * add), Math.min(1, base[1] * gain + tint[1] * add), Math.min(1, base[2] * gain + tint[2] * add));
    }
}
/**
 * The picture being drawn. Everything is painted as palette numbers with a depth bank; light, haze and
 * reflections are table lookups at the end, so every pixel on screen is one of the 64 colours.
 */
export class Frame {
    /** Colour and bank of every pixel. */
    readonly pixels: Uint8Array;
    /** The same picture after light and haze, colours only. */
    readonly lit: Uint8Array;
    private readonly warm: Uint8Array;
    private readonly cold: Uint8Array;
    /** Thickness of drifting fog per pixel, 0..255. Only used while `mistActive`. */
    readonly mist: Uint8Array;
    mistActive = false;
    private lightUsed = false;
    private readonly warmTable = new Uint8Array(LEVELS * 256);
    private readonly coldTable = new Uint8Array(LEVELS * 256);
    private readonly mistTable = new Uint8Array(HAZE_LEVELS * COLOR_COUNT);
    /** Water: a darker, colder copy of each colour. */
    readonly waterTable = new Uint8Array(COLOR_COUNT);
    constructor(readonly width: number, readonly height: number) {
        this.pixels = new Uint8Array(width * height);
        this.lit = new Uint8Array(width * height);
        this.warm = new Uint8Array(width * height);
        this.cold = new Uint8Array(width * height);
        this.mist = new Uint8Array(width * height);
    }
    /** Rebuilds the lookup tables for the current light and haze. */
    setAir(ambient: Rgb, haze: Rgb, hazeAmount: Look["hazeAmount"]): void {
        const { warmTable, coldTable, mistTable, waterTable } = this;
        // A flash means less by day than by night.
        const daylight = 0.86 + 0.55 * (ambient[0] + ambient[1] + ambient[2]) / 3;
        for (let level = 0; level < LEVELS; level++) {
            const power = (level / (LEVELS - 1)) ** 1.35;
            const row = level * 256;
            fillGlow(warmTable, row, WARM, level === 0 ? 0 : power);
            fillGlow(coldTable, row, COLD, level === 0 ? 0 : power);
            for (let bank = Bank.Far; bank <= Bank.Near; bank++) {
                const light = (power * LIGHT_REACH[bank]) / daylight;
                const mix = hazeAmount[bank - 1] * (1 - 0.45 * light);
                fillSurface(warmTable, row + (bank << BANK_SHIFT), ambient, haze, WARM, light, mix);
                fillSurface(coldTable, row + (bank << BANK_SHIFT), ambient, haze, COLD, light, mix);
            }
        }
        for (let color = 0; color < COLOR_COUNT; color++) {
            const base = LINEAR[color];
            mistTable[color] = color;
            for (let level = 1; level < HAZE_LEVELS; level++) {
                const t = level / (HAZE_LEVELS - 1);
                mistTable[level * COLOR_COUNT + color] = nearestColor(base[0] + (haze[0] - base[0]) * t, base[1] + (haze[1] - base[1]) * t, base[2] + (haze[2] - base[2]) * t);
            }
            waterTable[color] = nearestColor(base[0] * 0.58 + haze[0] * 0.03, base[1] * 0.54 + haze[1] * 0.04, base[2] * 0.64 + haze[2] * 0.06);
        }
    }
    clearLight(): void {
        if (this.lightUsed) {
            this.warm.fill(0);
            this.cold.fill(0);
            this.lightUsed = false;
        }
    }
    /** Adds a round light. `power` 0..1. */
    light(cx: number, cy: number, radius: number, power: number, cold: boolean = false): void {
        radius = Math.max(2, Math.round(radius / 4) * 4);
        const strength = Math.min(256, Math.round(power * 256));
        if (strength <= 4) {
            return;
        }
        const map = cold ? this.cold : this.warm;
        const sprite = falloff(radius);
        const size = radius * 2 + 1;
        cx = Math.round(cx) - radius;
        cy = Math.round(cy) - radius;
        const x0 = Math.max(0, -cx);
        const x1 = Math.min(size, this.width - cx);
        const y0 = Math.max(0, -cy);
        const y1 = Math.min(size, this.height - cy);
        for (let y = y0; y < y1; y++) {
            let to = (cy + y) * this.width + cx + x0;
            let from = y * size + x0;
            for (let x = x0; x < x1; x++, to++, from++) {
                const sum = map[to] + ((sprite[from] * strength) >> 8);
                map[to] = sum > 255 ? 255 : sum;
            }
        }
        this.lightUsed = true;
    }
    /** Raises the light of a whole block of rows, for lightning. */
    flood(power: number, fromRow: number = 0, toRow: number = this.height): void {
        const add = Math.round(power * 255);
        if (add <= 0) {
            return;
        }
        for (let i = fromRow * this.width; i < toRow * this.width; i++) {
            const sum = this.cold[i] + add;
            this.cold[i] = sum > 255 ? 255 : sum;
        }
        this.lightUsed = true;
    }
    /**
     * Searchlight behind the ruins, from the lamp at (x, y) up or down to row `end`.
     * @param aim columns it leans per row
     * @param left half width at the lamp, `right` the other half
     * @param spread what both halves gain per row
     * @param reach rows after which its power is used up
     */
    beam(x: number, y: number, end: number, aim: number, left: number, right: number, spread: number, power: number, reach: number): void {
        const { width, height, pixels, cold } = this;
        const step = end < y ? -1 : 1;
        for (let row = y, far = 0; row !== end + step; row += step, far++) {
            const add = Math.round(power * (1 - far / reach) * 255);
            if (row < 0 || row >= height || add <= 0) {
                continue;
            }
            const middle = x + aim * far;
            const to = row * width + Math.min(width, Math.round(middle + right + far * spread));
            for (let i = row * width + Math.max(0, Math.round(middle - left - far * spread)); i < to; i++) {
                if (pixels[i] >> BANK_SHIFT <= Bank.Far) {
                    const sum = cold[i] + add;
                    cold[i] = sum > 255 ? 255 : sum;
                }
            }
        }
        this.lightUsed = true;
    }
    /** One pixel in front of everything that lies in the same or a farther bank. */
    plot(x: number, y: number, color: number, bank: Bank): void {
        if (x < 0 || y < 0 || x >= this.width || y >= this.height) {
            return;
        }
        const at = y * this.width + x;
        if (this.pixels[at] >> BANK_SHIFT <= bank) {
            this.pixels[at] = (bank << BANK_SHIFT) | color;
        }
    }
    /** A glowing pixel that hides behind banks nearer than `bank` but ignores light and haze. */
    glow(x: number, y: number, color: number, bank: Bank): void {
        if (x < 0 || y < 0 || x >= this.width || y >= this.height) {
            return;
        }
        const at = y * this.width + x;
        if (this.pixels[at] >> BANK_SHIFT <= bank) {
            this.pixels[at] = color;
        }
    }
    /** Darkens one run of ground, for the shadow under a unit. */
    shadow(x: number, y: number, width: number): void {
        if (y < 0 || y >= this.height) {
            return;
        }
        const row = y * this.width;
        for (let i = row + Math.max(0, x); i < row + Math.min(this.width, x + width); i++) {
            this.pixels[i] = (this.pixels[i] & BANK_BITS) | DARKER[this.pixels[i] & 63];
        }
    }
    /**
     * Draws a bitmap. `map` can recolour it, `glow` keeps its colours out of light and haze.
     * @param over farthest-forward bank it may cover, normally its own
     */
    draw(source: Bitmap, x: number, y: number, bank: Bank, flip: boolean = false, map?: Uint8Array, glow: boolean = false, over: Bank = bank): void {
        x = Math.round(x);
        y = Math.round(y);
        const { width, height, data } = source;
        const x0 = Math.max(0, -x);
        const x1 = Math.min(width, this.width - x);
        const y0 = Math.max(0, -y);
        const y1 = Math.min(height, this.height - y);
        const step = flip ? -1 : 1;
        const bits = glow ? 0 : bank << BANK_SHIFT;
        const limit = ((over + 1) << BANK_SHIFT) - 1;
        const pixels = this.pixels;
        for (let sy = y0; sy < y1; sy++) {
            let from = sy * width + (flip ? width - 1 - x0 : x0);
            let to = (y + sy) * this.width + x + x0;
            for (let sx = x0; sx < x1; sx++, from += step, to++) {
                const color = data[from];
                if (color !== CLEAR && pixels[to] <= limit) {
                    pixels[to] = bits | (map ? map[color] : color);
                }
            }
        }
    }
    /** Draws a bitmap that is breaking up: `gone` 0..1 of its pixels are missing in an ordered pattern. */
    drawFading(source: Bitmap, x: number, y: number, bank: Bank, flip: boolean, gone: number): void {
        const { width, height, data } = source;
        const threshold = gone * 16;
        const bits = bank << BANK_SHIFT;
        const limit = ((bank + 1) << BANK_SHIFT) - 1;
        x = Math.round(x);
        y = Math.round(y);
        for (let sy = Math.max(0, -y); sy < Math.min(height, this.height - y); sy++) {
            for (let sx = Math.max(0, -x); sx < Math.min(width, this.width - x); sx++) {
                const color = data[sy * width + (flip ? width - 1 - sx : sx)];
                const at = (y + sy) * this.width + x + sx;
                if (color !== CLEAR && BAYER4[((sy & 7) << 3) | (sx & 7)] >= threshold && this.pixels[at] <= limit) {
                    this.pixels[at] = bits | color;
                }
            }
        }
    }
    /** Draws a small bitmap turned around its centre. */
    drawTurned(source: Bitmap, cx: number, cy: number, angle: number, bank: Bank): void {
        const { width, height, data } = source;
        const reach = Math.ceil(Math.sqrt(width * width + height * height) / 2);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const bits = bank << BANK_SHIFT;
        const limit = ((bank + 1) << BANK_SHIFT) - 1;
        cx = Math.round(cx);
        cy = Math.round(cy);
        for (let dy = -reach; dy <= reach; dy++) {
            const y = cy + dy;
            if (y < 0 || y >= this.height) {
                continue;
            }
            for (let dx = -reach; dx <= reach; dx++) {
                const x = cx + dx;
                if (x < 0 || x >= this.width) {
                    continue;
                }
                const sx = Math.floor(dx * cos + dy * sin + width / 2);
                const sy = Math.floor(dy * cos - dx * sin + height / 2);
                if (sx < 0 || sy < 0 || sx >= width || sy >= height) {
                    continue;
                }
                const color = data[sy * width + sx];
                const at = y * this.width + x;
                if (color !== CLEAR && this.pixels[at] <= limit) {
                    this.pixels[at] = bits | color;
                }
            }
        }
    }
    /** Applies light and haze: `pixels` -> `lit`. */
    resolve(): void {
        const { pixels, lit, warm, cold, width, height, warmTable, coldTable, mist, mistTable } = this;
        const lightUsed = this.lightUsed;
        for (let y = 0, at = 0; y < height; y++) {
            const ditherRow = (y & 7) << 3;
            for (let x = 0; x < width; x++, at++) {
                const w = warm[at];
                const c = cold[at];
                const pixel = pixels[at];
                let color: number;
                if (!lightUsed || (w | c) === 0) {
                    color = warmTable[pixel];
                }
                else {
                    const dither = BAYER8[ditherRow | (x & 7)];
                    const value = w >= c ? w : c;
                    // The sky has few tones, so its glow is spread over wide dithered steps instead of rings.
                    const level = pixel < COLOR_COUNT ? ((value + dither) >> 6) << 2 : (value + (dither >> 2)) >> 4;
                    color = (w >= c ? warmTable : coldTable)[(level << 8) | pixel];
                }
                if (this.mistActive) {
                    const m = (mist[at] * MIST_REACH[pixels[at] >> BANK_SHIFT]) >> 8;
                    if (m !== 0) {
                        color = mistTable[(((m + (BAYER8[ditherRow | (x & 7)] >> 2)) >> 4) << BANK_SHIFT) | color];
                    }
                }
                lit[at] = color;
            }
        }
    }
    /** Turns palette numbers into screen colours. */
    present(out: Uint32Array): void {
        const { lit } = this;
        for (let i = 0; i < lit.length; i++) {
            out[i] = RGBA[lit[i]];
        }
    }
}
