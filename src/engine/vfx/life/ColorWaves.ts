import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { VfxContext } from "../core/VfxContext";
import type { Facade, Point } from "./Facade";
import { STRIP_WIDTHS } from "./lifeSprites";
import type { LifeTypes } from "./LifeTypes";
const MAX_WAVES = 6;
const ROW = 3;
/** Height of the band in pixels. */
const WIDE_BAND = 58;
const THIN_BAND = 26;
interface Wave {
    facade: Facade;
    palette: number;
    /** Pixels per second. */
    speed: number;
    /** Seconds a row shines. */
    glow: number;
    row: number;
    end: number;
}
const point: Point = { x: 0, y: 0, z: 0 };
/** A band of colour that climbs over a building, cut to the shape of its picture. */
export class ColorWaves {
    private waves: Wave[] = [];
    constructor(private ctx: VfxContext, private types: LifeTypes) { }
    get count(): number {
        return this.waves.length;
    }
    /** @param palette Row with the colour in its team tones */
    start(facade: Facade, palette: number, speed: number, isThin: boolean): void {
        if (this.waves.length < MAX_WAVES) {
            const { outline } = facade;
            this.waves.push({
                facade, palette, speed, glow: (isThin ? THIN_BAND : WIDE_BAND) / speed, row: outline.lowest(), end: outline.highest().y,
            });
        }
    }
    update(dt: number): void {
        const step = this.ctx.quality.tier <= EffectsQuality.Low ? ROW * 2 : ROW;
        for (const wave of this.waves) {
            const next = wave.row - wave.speed * dt;
            for (let row = Math.ceil(wave.row / step) * step - step; row >= next; row -= step) {
                this.fillRow(wave, row);
            }
            wave.row = next;
        }
        if (this.waves.some(({ row, end }) => row < end)) {
            this.waves = this.waves.filter(({ row, end }) => row >= end);
        }
    }
    private fillRow(wave: Wave, row: number): void {
        const { outline } = wave.facade;
        const isInside = (column: number) => outline.has(column) && outline.topAt(column) <= row && outline.bottomAt(column) >= row;
        let start = outline.left;
        while (start <= outline.right) {
            let end = start;
            while (end <= outline.right && isInside(end)) {
                end++;
            }
            this.fillRun(wave, row, start, end - start);
            start = end + 1;
        }
    }
    private fillRun({ facade, palette, glow }: Wave, row: number, start: number, length: number): void {
        STRIP_WIDTHS.forEach((width, i) => {
            while (length >= width) {
                facade.place(start + width / 2, row, point);
                this.ctx.particles.spawn(this.types.strips[i], point.x, point.y, point.z, 0, 0, 0, 1, palette, glow);
                start += width;
                length -= width;
            }
        });
    }
}
