import { Glides } from '../Glides';
import type { MapCamera } from '../MapCamera';
import type { Box } from '../WorldMap';
import { LEAD_MS, Marks } from './Marks';
import { PixelSheet } from './PixelSheet';
import { War } from './War';
/** Fronts and ships come into view and go out again. */
const WAR_MS = 260;
/** Height of the foot of the page in letters (rem): nothing drives behind the ruler. */
const FOOT = 4.6;
/** Everything that is drawn over the land, on the same grid of pixels: war and marks. */
export class MapSketch {
    readonly canvas = document.createElement('canvas');
    readonly marks = new Marks();
    isStill = false;
    /** Something that stands still has changed. */
    isOld = true;
    private readonly pen = this.canvas.getContext('2d', { willReadFrequently: true });
    private readonly war = new War();
    /** What stands still while the camera does; and with it what moves. */
    private readonly backdrop = new PixelSheet();
    private readonly sheet = new PixelSheet();
    private image?: ImageData;
    private readonly glides = new Glides();
    /** How much is there of the war and of the line to the ring, 0..1. */
    private readonly shown = { war: 0, lead: 0 };
    private unit = 2;
    /** Height of a line of words in page pixels, and how many of them are as wide as the words at the left. */
    private line = 16;
    private words = 0;
    get isChanging(): boolean {
        return this.isOld || this.glides.isBusy;
    }
    /** @param line Height of a line of words, in page pixels */
    resize(width: number, height: number, unit: number, line: number): void {
        const { canvas, backdrop, sheet, marks } = this;
        canvas.width = width;
        canvas.height = height;
        canvas.style.width = `${width * unit}px`;
        canvas.style.height = `${height * unit}px`;
        backdrop.resize(width, height);
        sheet.resize(width, height);
        this.image = new ImageData(new Uint8ClampedArray(sheet.pixels.buffer as ArrayBuffer), width, height);
        this.unit = marks.unit = unit;
        this.line = marks.line = line;
        this.isOld = true;
    }
    /** @param words Width of the words at the left that nothing may drive over, in letters (rem) */
    showWar(isWanted: boolean, words: number, ms: number): void {
        this.words = words;
        this.glides.start(this.shown, { war: isWanted ? 1 : 0 }, this.isStill ? 0 : Math.min(ms, WAR_MS));
        this.isOld = true;
    }
    /** The line to the ring grows anew. */
    growLead(): void {
        this.shown.lead = 0;
        this.glides.start(this.shown, { lead: 1 }, this.isStill ? 0 : LEAD_MS, { isQuick: true });
        this.isOld = true;
    }
    advance(millis: number): void {
        this.war.advance(millis / 1000);
        this.glides.advance(millis, () => { this.isOld = true; });
    }
    settle(): void {
        this.glides.finish();
        this.isOld = true;
    }
    /**
     * @param free The part of the window that is not covered, in page pixels
     * @returns Whether it has drawn anything
     */
    paint(camera: MapCamera, time: number, hasMoved: boolean, free: Box): boolean {
        const { sheet, backdrop, war, marks, shown, image, unit, line } = this, cover = Math.round(shown.war * 16), isOld = this.isOld || hasMoved;
        if (isOld) {
            this.isOld = false;
            backdrop.clear();
            if (cover) {
                this.clip(backdrop);
                backdrop.cover = cover;
                war.paintGround(backdrop, camera);
                backdrop.unclip();
            }
            marks.paintPoints(backdrop, camera, { x: free.x / unit, y: free.y / unit, width: free.width / unit, height: free.height / unit }, sheet.height - (FOOT * line + 8) / unit);
            marks.paintFlags(backdrop, camera);
            marks.paintLead(backdrop, camera, shown.lead);
        }
        else if (!cover && !marks.isAlive) {
            return false;
        }
        sheet.copy(backdrop);
        if (cover) {
            this.clip(sheet);
            war.paint(sheet, camera, time, cover);
            sheet.unclip();
        }
        marks.paintRunners(sheet, camera, time);
        marks.paintRing(sheet, camera, time);
        this.pen?.putImageData(image!, 0, 0);
        return true;
    }
    private clip(sheet: PixelSheet): void {
        const { words, line, unit } = this;
        sheet.clip(words * line / unit, sheet.height - (FOOT * line + 4) / unit);
    }
}
