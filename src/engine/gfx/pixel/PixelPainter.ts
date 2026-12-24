import { getGlyph, getGlyphAdvance, getPixelFontHeight, measurePixelText, toRuns, type GlyphRun, type PixelFontName } from "./PixelFont";
import type { PixelIcon } from "./PixelIcons";
/** The two members painting needs, so the painters can be tested without a canvas. */
export interface RectPainter {
    fillStyle: string | CanvasGradient | CanvasPattern;
    fillRect(x: number, y: number, width: number, height: number): void;
}
export interface PixelTextOptions {
    font?: PixelFontName;
    /** Screen pixels per font pixel. */
    scale?: number;
    color: string;
    /** Colours from the top row to the bottom row, replaces `color`. */
    shades?: readonly string[];
    shadow?: string;
    /** Dark rim around every glyph, for text on top of pictures. */
    outline?: string;
    align?: "left" | "center" | "right";
}
export interface PanelStyle {
    fill: string;
    outline: string;
    light: string;
    dark: string;
}
/** Normal text next to pixel glyphs: Chinese stays in the system font, which is easier to read. */
export const HUD_FONT = "'Fira Sans Condensed', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', Arial, sans-serif";
/** Draws text with the built-in bitmap font and returns its width in screen pixels. */
export function drawPixelText(ctx: RectPainter, text: string, x: number, y: number, options: PixelTextOptions): number {
    const { font = "small", scale = 2, color, shades, shadow, outline, align = "left" } = options;
    const width = measurePixelText(font, text) * scale;
    let left = Math.round(x);
    if (align === "center") {
        left = Math.round(x - width / 2);
    }
    else if (align === "right") {
        left = Math.round(x - width);
    }
    if (shadow) {
        drawTextRuns(ctx, text, left + scale, y + scale, font, scale, shadow);
    }
    if (outline) {
        for (let row = -1; row <= 1; row++) {
            for (let column = -1; column <= 1; column++) {
                if (row || column) {
                    drawTextRuns(ctx, text, left + column * scale, y + row * scale, font, scale, outline);
                }
            }
        }
    }
    drawTextRuns(ctx, text, left, y, font, scale, color, shades);
    return width;
}
function drawTextRuns(ctx: RectPainter, text: string, x: number, y: number, font: PixelFontName, scale: number, color: string, shades?: readonly string[]): void {
    const height = getPixelFontHeight(font);
    let cursor = x;
    for (const char of text) {
        const glyph = getGlyph(font, char);
        if (glyph) {
            drawGlyphRuns(ctx, glyph.runs, cursor, y, scale, color, shades, height);
        }
        cursor += getGlyphAdvance(font, char) * scale;
    }
}
function drawGlyphRuns(ctx: RectPainter, runs: readonly GlyphRun[], x: number, y: number, scale: number, color: string, shades: readonly string[] | undefined, height: number): void {
    ctx.fillStyle = color;
    for (const run of runs) {
        if (shades) {
            ctx.fillStyle = shades[Math.min(shades.length - 1, Math.floor((run.y * shades.length) / height))];
        }
        ctx.fillRect(x + run.x * scale, y + run.y * scale, run.length * scale, scale);
    }
}
/**
 * Draws one glyph of a rolling counter: shifted by `offset` font pixels and cut to the glyph cell,
 * so digits can slide in and out of their window without a canvas clip.
 */
export function drawRollingGlyph(ctx: RectPainter, font: PixelFontName, char: string, x: number, y: number, scale: number, offset: number, shades: readonly string[]): void {
    const glyph = getGlyph(font, char);
    if (!glyph) {
        return;
    }
    const height = getPixelFontHeight(font);
    for (const run of glyph.runs) {
        const row = run.y + offset;
        if (row >= 0 && row < height) {
            ctx.fillStyle = shades[Math.min(shades.length - 1, Math.floor((row * shades.length) / height))];
            ctx.fillRect(x + run.x * scale, y + row * scale, run.length * scale, scale);
        }
    }
}
const iconRuns = new Map<PixelIcon, Map<string, GlyphRun[]>>();
function getIconRuns(icon: PixelIcon): Map<string, GlyphRun[]> {
    let layers = iconRuns.get(icon);
    if (!layers) {
        layers = new Map();
        for (const key of new Set(icon.join("").replace(/\./g, ""))) {
            layers.set(key, toRuns(icon.map((row) => row.replace(/./g, (char) => (char === key ? "#" : ".")))));
        }
        iconRuns.set(icon, layers);
    }
    return layers;
}
export function drawPixelIcon(ctx: RectPainter, icon: PixelIcon, x: number, y: number, scale: number, colors: readonly string[]): void {
    for (const [key, runs] of getIconRuns(icon)) {
        ctx.fillStyle = colors[Math.min(colors.length - 1, key.charCodeAt(0) - 97)];
        for (const run of runs) {
            ctx.fillRect(x + run.x * scale, y + run.y * scale, run.length * scale, scale);
        }
    }
}
/** Rectangle whose corners are cut by one step. */
export function fillNotched(ctx: RectPainter, x: number, y: number, width: number, height: number, step: number, color: string): void {
    ctx.fillStyle = color;
    ctx.fillRect(x + step, y, width - 2 * step, step);
    ctx.fillRect(x, y + step, width, height - 2 * step);
    ctx.fillRect(x + step, y + height - step, width - 2 * step, step);
}
/** Outline only, corners cut by one step. */
export function strokeNotched(ctx: RectPainter, x: number, y: number, width: number, height: number, step: number, color: string): void {
    ctx.fillStyle = color;
    ctx.fillRect(x + step, y, width - 2 * step, step);
    ctx.fillRect(x + step, y + height - step, width - 2 * step, step);
    ctx.fillRect(x, y + step, step, height - 2 * step);
    ctx.fillRect(x + width - step, y + step, step, height - 2 * step);
}
/** Frame, one-step bevel and flat fill. The parts never overlap, so a translucent fill stays even. */
export function drawPixelPanel(ctx: RectPainter, x: number, y: number, width: number, height: number, style: PanelStyle, step = 2): void {
    strokeNotched(ctx, x, y, width, height, step, style.outline);
    ctx.fillStyle = style.fill;
    ctx.fillRect(x + 2 * step, y + 2 * step, width - 4 * step, height - 4 * step);
    ctx.fillStyle = style.light;
    ctx.fillRect(x + step, y + step, width - 2 * step, step);
    ctx.fillRect(x + step, y + 2 * step, step, height - 4 * step);
    ctx.fillStyle = style.dark;
    ctx.fillRect(x + step, y + height - 2 * step, width - 2 * step, step);
    ctx.fillRect(x + width - 2 * step, y + 2 * step, step, height - 4 * step);
}
/** Four corner marks. */
export function drawBrackets(ctx: RectPainter, x: number, y: number, width: number, height: number, arm: number, thickness: number, color: string): void {
    const right = x + width;
    const bottom = y + height;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, arm, thickness);
    ctx.fillRect(x, y + thickness, thickness, arm - thickness);
    ctx.fillRect(right - arm, y, arm, thickness);
    ctx.fillRect(right - thickness, y + thickness, thickness, arm - thickness);
    ctx.fillRect(x, bottom - thickness, arm, thickness);
    ctx.fillRect(x, bottom - arm, thickness, arm - thickness);
    ctx.fillRect(right - arm, bottom - thickness, arm, thickness);
    ctx.fillRect(right - thickness, bottom - arm, thickness, arm - thickness);
}
/** Coloured edge that fades towards the inside. */
export function drawGlowFrame(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, reach: number, color: string): void {
    const step = 0.5;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = step;
    for (let inset = 0; inset < reach; inset += step) {
        ctx.globalAlpha = (1 - inset / reach) ** 2;
        const line = inset + step / 2;
        ctx.strokeRect(x + line, y + line, width - 2 * line, height - 2 * line);
    }
    ctx.restore();
}
export interface SegmentBarOptions {
    x: number;
    y: number;
    width: number;
    height: number;
    segment: number;
    gap: number;
    /** 0..1 */
    progress: number;
    on: string;
    /** Brighter colour for the segment that is filling up. */
    head?: string;
    off?: string;
}
export function countSegments(width: number, segment: number, gap: number): number {
    return Math.max(1, Math.floor((width + gap) / (segment + gap)));
}
/** Full only at 100 %, and never empty once something has happened. */
export function countFilledSegments(progress: number, total: number): number {
    if (progress <= 0) {
        return 0;
    }
    return progress >= 1 ? total : Math.min(total - 1, Math.max(1, Math.ceil(progress * total)));
}
export function drawSegmentBar(ctx: RectPainter, options: SegmentBarOptions): void {
    const { x, y, width, height, segment, gap, progress, on, head = on, off } = options;
    const total = countSegments(width, segment, gap);
    const filled = countFilledSegments(progress, total);
    for (let i = 0; i < total; i++) {
        if (i < filled) {
            ctx.fillStyle = i === filled - 1 && progress < 1 ? head : on;
        }
        else if (off) {
            ctx.fillStyle = off;
        }
        else {
            break;
        }
        ctx.fillRect(x + i * (segment + gap), y, segment, height);
    }
}
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Ordered dithering: is this cell lit at `level` out of 16? */
export function isDithered(column: number, row: number, level: number): boolean {
    return BAYER_4[(row & 3) * 4 + (column & 3)] < level;
}
/** Fills a rectangle with a dithered colour. `level` 0..16 sets how much of it is covered. */
export function fillDithered(ctx: RectPainter, x: number, y: number, width: number, height: number, color: string, level: number, cell = 2): void {
    ctx.fillStyle = color;
    const columns = Math.ceil(width / cell);
    const rows = Math.ceil(height / cell);
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            if (isDithered(column, row, level)) {
                const left = column * cell;
                const top = row * cell;
                ctx.fillRect(x + left, y + top, Math.min(cell, width - left), Math.min(cell, height - top));
            }
        }
    }
}
/** Shortens text of a normal font until it fits. */
export function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
    if (ctx.measureText(text).width <= maxWidth) {
        return text;
    }
    let end = text.length - 1;
    while (end > 1 && ctx.measureText(text.slice(0, end) + "…").width > maxWidth) {
        end--;
    }
    return text.slice(0, end) + "…";
}
const WORDS = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]|[^\s\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]+|\s+/g;
/** Breaks text into lines by measured width: Latin between words, Chinese between any two characters. */
export function wrapText(measure: (text: string) => number, text: string, maxWidth: number): string[] {
    const lines: string[] = [];
    for (const paragraph of text.split("\n")) {
        let line = "";
        for (const part of paragraph.match(WORDS) ?? []) {
            if (measure(line + part) <= maxWidth) {
                line += part;
                continue;
            }
            if (line.trim()) {
                lines.push(line.trimEnd());
            }
            line = part.trimStart();
            while (measure(line) > maxWidth && line.length > 1) {
                let end = line.length - 1;
                while (end > 1 && measure(line.slice(0, end)) > maxWidth) {
                    end--;
                }
                lines.push(line.slice(0, end));
                line = line.slice(end);
            }
        }
        lines.push(line.trimEnd());
    }
    return lines;
}
