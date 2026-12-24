import { blend, color, gradient, type Color } from './colors';
import { drawFigures, FIGURE_HEIGHT, measureFigures } from './digits';
import { between, chance, limit } from './effects/chance';
import { Puffs } from './effects/Puffs';
import { GAUGE_HEIGHT } from './fitPicture';
import { Layer, type PlaneRect } from './Layer';
import type { SheetPixels } from './readSheet';
import type { SceneColors } from './Scene';
/** The row on which everything runs. */
const ROAD = 27;
/** Columns at the right that belong to the number. */
const NUMBER = 40;
/** Share of the way to go that is covered per second. */
const HASTE = 3.4;
/** The generator paints markers into a room whose middle of the lowest row stands on the way. */
const MARKER_ROOM = [128, 64];
/** Pixels of the way per picture of a marker that walks. */
const STRIDE = 3;
interface Marker {
    /** Place relative to the way. */
    x: number;
    y: number;
    width: number;
    height: number;
    pixels: Uint32Array;
}
/** The way to the front: something of the picture travels along a finely marked line, the number stands at its end. */
export class Gauge {
    layer: Layer;
    /** What the match has loaded and what is shown, 0..100. */
    private target = 0;
    private shown = 0;
    private last = 0;
    /** The pictures of the marker, more than one if it walks. */
    private readonly markers: Marker[];
    private readonly trail: Uint32Array;
    private readonly tones: { bright: Color; accent: Color; dim: Color; ink: Color; passed: Uint32Array };
    private readonly puffs = new Puffs(19, [-0.4, 0.8, 0.45], 4);
    /** @param flies The marker flies above the line, otherwise it drives on it and raises dust */
    constructor(width: number, colors: SceneColors, sheet: SheetPixels, planes: Readonly<Record<string, PlaneRect>>, private readonly flies = false) {
        this.layer = new Layer([0, 0, width, GAUGE_HEIGHT]);
        const ink = color(colors.ink), accent = color(colors.accent), text = color(colors.text);
        this.tones = { ink, accent, bright: color(colors.bright), dim: blend(ink, text, 120), passed: gradient(24, colors.ink, colors.accent, colors.bright) };
        this.trail = gradient(8, colors.ink, colors.text, colors.bright).map((c, i) => blend(c, accent, i * 8));
        this.markers = Object.keys(planes).filter((name) => name.startsWith('marker')).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((name) => {
            const [x, y, w, h, left, top] = planes[name];
            const pixels = Uint32Array.from({ length: w * h }, (_, i) => {
                const index = sheet.indices[(top + Math.floor(i / w)) * sheet.width + left + (i % w)];
                return index ? sheet.colors[index] : 0;
            });
            return { x: x - MARKER_ROOM[0] / 2, y: y - MARKER_ROOM[1], width: w, height: h, pixels };
        });
    }
    resize(width: number): void {
        if (width !== this.layer.width) {
            this.layer = new Layer([0, 0, width, GAUGE_HEIGHT]);
        }
    }
    setProgress(percent: number): void {
        this.target = Math.max(this.target, limit(percent, 0, 100));
    }
    /** @param still Shows the true value at once */
    draw(time: number, still = false): void {
        const step = limit(time - this.last, 0, 0.25), { layer, tones } = this;
        this.last = time;
        this.shown = still ? this.target : Math.min(this.target, this.shown + (this.target - this.shown) * (1 - Math.exp(-step * HASTE)) + step * 0.6);
        layer.begin();
        layer.touch(0, 0, layer.width, GAUGE_HEIGHT);
        const end = layer.width - NUMBER, head = Math.round((this.shown / 100) * end);
        this.drawLine(time, head, end);
        this.drawTrail(time, head);
        const marker = this.markers[Math.floor(head / STRIDE) % Math.max(1, this.markers.length)];
        if (marker) {
            // A vehicle trembles on its way, what flies floats.
            const lift = this.flies ? 5 + Math.round(Math.sin(time * 2.2)) : !still && this.markers.length < 2 && chance(Math.floor(time * 9), 4) < 0.24 ? 1 : 0;
            const x = head + marker.x, y = ROAD + marker.y - lift;
            for (let i = 0; i < marker.pixels.length; i++) {
                if (marker.pixels[i]) {
                    layer.set(x + (i % marker.width), y + Math.floor(i / marker.width), marker.pixels[i]);
                }
            }
        }
        const text = `${Math.floor(this.shown + 0.02)}%`;
        drawFigures(layer, text, layer.width - measureFigures(text) - 1, ROAD - FIGURE_HEIGHT + 3, tones.bright, tones.accent, tones.ink);
    }
    private drawLine(time: number, head: number, end: number): void {
        const { layer, tones } = this;
        for (let i = 0; i <= 80; i++) {
            const x = Math.round((i / 80) * (end - 1)), high = i % 20 === 0 ? 5 : i % 4 === 0 ? 3 : 1;
            for (let y = 0; y < high; y++) {
                layer.set(x, ROAD + 2 + y, x <= head ? tones.accent : tones.dim);
            }
        }
        for (let x = 0; x < end; x++) {
            if (x > head) {
                layer.set(x, ROAD, tones.dim);
                continue;
            }
            // Light runs along the passed way towards the head.
            const away = head - x, glint = Math.max(0, 1 - Math.abs(((x - time * 150) % 260 + 260) % 260 - 130) / 26), tone = limit(0.42 + 0.4 * Math.exp(-away / 90) + glint * 0.35);
            const value = tones.passed[Math.round(tone * 23)];
            layer.set(x, ROAD, value);
            layer.set(x, ROAD + 1, blend(tones.ink, value, 150));
        }
    }
    private drawTrail(time: number, head: number): void {
        const { layer, markers: [marker] } = this, rate = 11, life = 1.5, back = head + (marker ? marker.x : 0) + 3;
        for (let i = Math.ceil((time - life) * rate); i <= time * rate; i++) {
            const age = time - i / rate, t = age / life;
            if (i < 0 || t >= 1) {
                continue;
            }
            const x = back - age * between(9, 26, chance(i, 1)), y = this.flies ? ROAD - 4 - (marker ? marker.height >> 1 : 4) : ROAD - 1 - t * between(3, 8, chance(i, 2));
            this.puffs.draw(layer, x, y, between(1.4, 4.2, t ** 0.6), i, this.trail, limit((t - 0.25) / 0.75), 190);
        }
    }
}
