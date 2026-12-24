import type { Palette } from "@/data/Palette";
import type { ShpFile } from "@/data/ShpFile";
import { getActiveHudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { fillDithered } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps, type PixelRamp } from "@/engine/gfx/pixel/PixelRamps";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
interface Size {
    width: number;
    height: number;
}
export interface ResultLayout {
    /** Screen pixels per pixel of the title picture. */
    titleScale: number;
    titleX: number;
    titleY: number;
    bandY: number;
    bandHeight: number;
}
export interface TitleTile {
    x: number;
    y: number;
    /** Steps until the tile starts to move. */
    delay: number;
    fromX: number;
    fromY: number;
}
interface Spark {
    x: number;
    y: number;
    speedX: number;
    speedY: number;
    life: number;
    color: string;
}
/** The banner is painted in art pixels of this many screen pixels. */
const CELL = 2;
const STEP_TIME = 45;
const TILE = 6;
const TILE_STEPS = 4;
const TITLE_START = 4;
const SPREAD_STEPS = 9;
const SHINE_WIDTH = 14;
const BAND_STEPS = [0.12, 0.45, 0.8, 1];
const BAND_PADDING = 26;
const EDGE_ROWS = 3;
/** Dither levels out of 16 that darken the battlefield behind the band. */
const DIM_LEVELS = [1, 3, 5, 7];
const SPARK_COUNT = 56;
const MAX_STEPS = 64;
const { ink, amber, steel } = PixelRamps;
export function layoutResult(viewport: Size, title: Size): ResultLayout {
    const fit = Math.min((viewport.width * 0.7) / Math.max(1, title.width), (viewport.height * 0.3) / Math.max(1, title.height));
    const titleScale = Math.max(1, Math.min(2, Math.floor(fit)));
    const height = title.height * titleScale;
    const bandHeight = 2 * Math.ceil((height + 2 * BAND_PADDING) / 2);
    const bandY = 2 * Math.round((viewport.height - bandHeight) / 4);
    return {
        titleScale,
        titleX: Math.round((viewport.width - title.width * titleScale) / 2),
        titleY: bandY + Math.round((bandHeight - height) / 2),
        bandY,
        bandHeight,
    };
}
/** Cuts the title into tiles. They set out from the middle to both sides; a victory rises, a defeat comes down like rubble. */
export function buildTitleTiles(alpha: (x: number, y: number) => boolean, { width, height }: Size, rising: boolean, random: () => number): TitleTile[] {
    const tiles: TitleTile[] = [];
    for (let y = 0; y < height; y += TILE) {
        for (let x = 0; x < width; x += TILE) {
            if (!hasPixels(alpha, x, y, Math.min(width, x + TILE), Math.min(height, y + TILE))) {
                continue;
            }
            const distance = Math.abs(x + TILE / 2 - width / 2) / (width / 2);
            const drop = 8 + Math.floor(random() * 4) * 6;
            tiles.push({
                x,
                y,
                delay: Math.floor(distance * SPREAD_STEPS + random() * 3),
                fromX: Math.round((random() - 0.5) * 6) * 2,
                fromY: rising ? drop : -drop,
            });
        }
    }
    return tiles;
}
function hasPixels(alpha: (x: number, y: number) => boolean, left: number, top: number, right: number, bottom: number): boolean {
    for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
            if (alpha(x, y)) {
                return true;
            }
        }
    }
    return false;
}
/** Way that is left for a tile, 1 = at its start, 0 = in place, undefined = not visible yet. */
export function getTileOffset(step: number, delay: number): number | undefined {
    const progress = step - delay;
    if (progress < 0) {
        return undefined;
    }
    const rest = 1 - Math.min(1, progress / TILE_STEPS);
    return rest * rest;
}
/**
 * End of a match: a dark band opens, the title of the game assembles itself from pixel blocks and sparks or ash follow.
 * It lives in the DOM and has its own short clock, because the render loop of the match has already stopped at that point.
 */
export class ResultBanner {
    readonly element = document.createElement("div");
    private readonly back = document.createElement("canvas");
    private readonly front = document.createElement("canvas");
    private readonly title: HTMLCanvasElement;
    private readonly layout: ResultLayout;
    private readonly tiles: TitleTile[];
    private readonly sparks: Spark[] = [];
    private readonly lastStep: number;
    private readonly accent: PixelRamp = getActiveHudTheme().accent;
    private frameId?: number;
    private startTime?: number;
    private step = -1;
    private dimLevel = 0;
    private dimPattern: CanvasPattern | string = "transparent";
    constructor(viewport: Size, image: ShpFile, palette: Palette, frame: number, private readonly isVictory: boolean) {
        this.title = document.createElement("canvas");
        this.title.width = image.width;
        this.title.height = image.height;
        const pixels = this.paintTitle(image, palette, frame);
        this.layout = layoutResult(viewport, image);
        this.tiles = buildTitleTiles((x, y) => pixels[(y * image.width + x) * 4 + 3] > 0, image, isVictory, Math.random);
        this.lastStep = isUiMotionOn() ? MAX_STEPS : 0;
        this.back.width = Math.ceil(viewport.width / CELL);
        this.back.height = Math.ceil(viewport.height / CELL);
        this.front.width = image.width + 2 * SHINE_WIDTH;
        this.front.height = image.height + 2 * TILE * 5;
        this.element.className = "hud-result";
        this.back.className = "hud-result-back";
        this.front.className = "hud-result-title";
        const { titleScale, titleX, titleY } = this.layout;
        this.front.style.left = titleX - SHINE_WIDTH * titleScale + "px";
        this.front.style.top = titleY - 5 * TILE * titleScale + "px";
        this.front.style.width = this.front.width * titleScale + "px";
        this.element.append(this.back, this.front);
        this.frameId = requestAnimationFrame(this.tick);
    }
    private paintTitle(image: ShpFile, palette: Palette, frame: number): Uint8ClampedArray {
        const ctx = this.title.getContext("2d")!;
        const target = ctx.createImageData(image.width, image.height);
        const source = image.getImage(frame);
        for (let y = 0; y < source.height; y++) {
            for (let x = 0; x < source.width; x++) {
                const index = source.imageData[y * source.width + x];
                const column = x + source.x;
                const row = y + source.y;
                if (index && column < image.width && row < image.height) {
                    const { r, g, b } = palette.getColor(index);
                    target.data.set([r, g, b, 255], (row * image.width + column) * 4);
                }
            }
        }
        ctx.putImageData(target, 0, 0);
        return target.data;
    }
    private readonly tick = (now: number): void => {
        this.startTime ??= now;
        const step = this.lastStep ? Math.min(this.lastStep, Math.floor((now - this.startTime) / STEP_TIME)) : MAX_STEPS;
        if (step !== this.step) {
            this.step = step;
            this.paintBand(step);
            this.paintLetters(step);
        }
        this.frameId = step < MAX_STEPS ? requestAnimationFrame(this.tick) : undefined;
    };
    private paintBand(step: number): void {
        const ctx = this.back.getContext("2d")!;
        const { width, height } = this.back;
        const open = BAND_STEPS[Math.min(BAND_STEPS.length - 1, step)];
        const full = this.layout.bandHeight / CELL;
        const bandHeight = 2 * Math.round((full * open) / 2);
        const y = this.layout.bandY / CELL + Math.round((full - bandHeight) / 2);
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = this.getDimPattern(ctx, DIM_LEVELS[Math.min(DIM_LEVELS.length - 1, step)]);
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = "rgba(5, 6, 8, 0.86)";
        ctx.fillRect(0, y, width, bandHeight);
        fillDithered(ctx, 0, y - EDGE_ROWS, width, EDGE_ROWS, ink[0], 8, 1);
        fillDithered(ctx, 0, y + bandHeight, width, EDGE_ROWS, ink[0], 8, 1);
        ctx.fillStyle = this.accent[2];
        ctx.fillRect(0, y + 2, width, 1);
        ctx.fillRect(0, y + bandHeight - 3, width, 1);
        this.paintEdgeMarks(ctx, y, bandHeight, step);
        this.updateSparks(ctx, step, y, bandHeight);
    }
    private getDimPattern(ctx: CanvasRenderingContext2D, level: number): CanvasPattern | string {
        if (level !== this.dimLevel) {
            const tile = document.createElement("canvas");
            tile.width = 4;
            tile.height = 4;
            fillDithered(tile.getContext("2d")!, 0, 0, 4, 4, ink[0], level, 1);
            this.dimLevel = level;
            this.dimPattern = ctx.createPattern(tile, "repeat") ?? "transparent";
        }
        return this.dimPattern;
    }
    /** Two bright blocks that run along the edges of the band from the middle to the sides. */
    private paintEdgeMarks(ctx: CanvasRenderingContext2D, y: number, bandHeight: number, step: number): void {
        const middle = Math.round(this.back.width / 2);
        const reach = Math.min(middle, Math.round((middle * Math.min(step, 16)) / 16));
        ctx.fillStyle = this.accent[4];
        ctx.fillRect(middle - reach, y + 2, 24, 1);
        ctx.fillRect(middle + reach - 24, y + 2, 24, 1);
        ctx.fillRect(middle - reach, y + bandHeight - 3, 24, 1);
        ctx.fillRect(middle + reach - 24, y + bandHeight - 3, 24, 1);
    }
    private updateSparks(ctx: CanvasRenderingContext2D, step: number, y: number, bandHeight: number): void {
        if (!this.lastStep) {
            return;
        }
        const { sparks, isVictory } = this;
        if (step === TITLE_START + SPREAD_STEPS) {
            const colors = isVictory ? [amber[3], amber[5], this.accent[4], this.accent[5]] : [steel[0], steel[1], this.accent[3], amber[2]];
            for (let i = 0; i < SPARK_COUNT; i++) {
                sparks.push({
                    x: Math.random() * this.back.width,
                    y: isVictory ? y + (i % 2 ? bandHeight - 3 : 2) : y + Math.random() * bandHeight * 0.4,
                    speedX: (Math.random() - 0.5) * (isVictory ? 2.4 : 0.8),
                    speedY: isVictory ? (i % 2 ? 1 : -1) * (0.8 + Math.random() * 1.8) : 0.3 + Math.random() * 0.9,
                    life: 14 + Math.floor(Math.random() * 26),
                    color: colors[i % colors.length],
                });
            }
        }
        for (const spark of sparks) {
            if (spark.life <= 0) {
                continue;
            }
            spark.life--;
            spark.x += spark.speedX;
            spark.y += spark.speedY;
            spark.speedY += isVictory ? 0.05 : 0.01;
            if (spark.life > 6 || spark.life % 2) {
                ctx.fillStyle = spark.color;
                const size = spark.life > 12 ? 2 : 1;
                ctx.fillRect(Math.round(spark.x), Math.round(spark.y), size, size);
            }
        }
    }
    private paintLetters(step: number): void {
        const ctx = this.front.getContext("2d")!;
        const { width, height } = this.front;
        const top = 5 * TILE;
        ctx.globalCompositeOperation = "source-over";
        ctx.clearRect(0, 0, width, height);
        for (const tile of this.tiles) {
            const offset = getTileOffset(step - TITLE_START, tile.delay);
            if (offset !== undefined) {
                ctx.drawImage(this.title, tile.x, tile.y, TILE, TILE, SHINE_WIDTH + tile.x + Math.round(tile.fromX * offset), top + tile.y + Math.round(tile.fromY * offset), TILE, TILE);
            }
        }
        const shineStep = step - TITLE_START - SPREAD_STEPS - TILE_STEPS - 6;
        if (this.isVictory && shineStep >= 0 && this.lastStep) {
            this.paintShine(ctx, shineStep * 3 * SHINE_WIDTH);
        }
    }
    /** Bright diagonal stripe over the letters only. */
    private paintShine(ctx: CanvasRenderingContext2D, x: number): void {
        ctx.globalCompositeOperation = "source-atop";
        ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
        for (let y = 0; y < this.front.height; y += 2) {
            ctx.fillRect(x - Math.floor(y / 2), y, SHINE_WIDTH, 2);
        }
    }
    dispose(): void {
        if (this.frameId !== undefined) {
            cancelAnimationFrame(this.frameId);
            this.frameId = undefined;
        }
    }
}
