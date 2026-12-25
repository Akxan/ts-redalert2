import * as THREE from 'three';
import { UiObject } from '@/gui/UiObject';
import { CanvasLayer } from '@/engine/gfx/pixel/CanvasLayer';
import { hasPixelGlyphs, measurePixelText } from '@/engine/gfx/pixel/PixelFont';
import { drawPixelIcon, drawPixelPanel, drawPixelText, HUD_FONT, wrapText } from '@/engine/gfx/pixel/PixelPainter';
import { PixelRamps } from '@/engine/gfx/pixel/PixelRamps';
import { isUiMotionOn } from '@/engine/gfx/pixel/UiMotion';
import { getActiveHudTheme, type HudTheme } from '@/gui/screen/game/component/hud/HudTheme';
import type { TooltipDetails, TooltipRow, TooltipTone } from './TooltipDetails';
interface Point {
    x: number;
    y: number;
}
interface Size {
    width: number;
    height: number;
}
const POINTER_DISTANCE = 20;
const MAX_TEXT_WIDTH = 300;
const PADDING_X = 9;
const PADDING_Y = 6;
const LINE_HEIGHT = 17;
const ROW_HEIGHT = 18;
const ROW_SPACING = 12;
const ICON_SPACING = 5;
const MAX_NOTE_WIDTH = 230;
const NOTE_LINE_HEIGHT = 16;
const NOTE_SPACE = 3;
const NOTE_ICON_SCALE = 1;
/** The bar of health looks like the one over units. */
const BAR_PIPS = 20;
const PIP_WIDTH = 5;
const PIP_HEIGHT = 5;
const BAR_SPACE = PIP_HEIGHT + 8;
const HALF_HEALTH = 0.5;
const LOW_HEALTH = 0.25;
const TITLE_FONT = `500 13px ${HUD_FONT}`;
const ROW_FONT = `500 12px ${HUD_FONT}`;
const REVEAL_STEPS = 3;
const REVEAL_INTERVAL = 35;
const { amber, green, red, steel } = PixelRamps;
let measureContext: CanvasRenderingContext2D | null | undefined;
export function getMeasureContext(): CanvasRenderingContext2D {
    measureContext ??= document.createElement('canvas').getContext('2d');
    if (!measureContext) {
        throw new Error("Couldn't acquire a 2D canvas context");
    }
    return measureContext;
}
/** Prices, times and numbers stand in pixel digits. The pixel letters are capitals and wide, so words come from the font of the interface. */
export function isWrittenInPixels(text: string): boolean {
    return hasPixelGlyphs('regular', text) && !/\p{L}{2}/u.test(text);
}
/** Beside the pointer, on the other side when there is no room, and never outside the viewport. */
export function placeTooltip(pointer: Point, viewport: Point & Size, size: Size, lowerEdge?: number): Point {
    const right = viewport.x + viewport.width;
    const bottom = viewport.y + viewport.height;
    let x = pointer.x + POINTER_DISTANCE;
    let y = lowerEdge === undefined ? pointer.y + POINTER_DISTANCE : lowerEdge - size.height;
    if (x + size.width > right) {
        x = pointer.x - POINTER_DISTANCE - size.width;
    }
    if (y + size.height > bottom) {
        y = pointer.y - POINTER_DISTANCE - size.height;
    }
    return {
        x: Math.round(Math.max(viewport.x, Math.min(x, right - size.width))),
        y: Math.round(Math.max(viewport.y, Math.min(y, bottom - size.height))),
    };
}
export class Tooltip extends UiObject {
    private readonly layer: CanvasLayer;
    private readonly titleLines: string[];
    private readonly rowWidths: number[];
    private readonly noteLines: string[] = [];
    private shownAt?: number;
    private revealed = false;
    constructor(private readonly details: TooltipDetails, private readonly titleColor: string, anchor: Point, viewport: Point & Size, animated = true) {
        super(new THREE.Object3D());
        const ctx = getMeasureContext();
        ctx.font = TITLE_FONT;
        const measure = (text: string): number => ctx.measureText(text).width;
        this.titleLines = wrapText(measure, details.title, MAX_TEXT_WIDTH).map((line) => line.trim());
        const titleWidth = Math.max(...this.titleLines.map(measure));
        ctx.font = ROW_FONT;
        this.rowWidths = details.rows.map((row) => row.icon[0].length * 2 + ICON_SPACING + this.measureRowText(row, measure));
        const rowsWidth = this.rowWidths.reduce((sum, width) => sum + width + ROW_SPACING, -ROW_SPACING);
        const { note } = details, noteLeft = note ? note.icon[0].length * NOTE_ICON_SCALE + ICON_SPACING : 0;
        if (note) {
            this.noteLines = wrapText(measure, note.text, MAX_NOTE_WIDTH).map((line) => line.trim());
        }
        const noteWidth = noteLeft + Math.max(0, ...this.noteLines.map(measure));
        const barWidth = details.health === undefined ? 0 : BAR_PIPS * PIP_WIDTH + 1;
        const width = 2 * Math.ceil((Math.max(titleWidth, rowsWidth, barWidth, noteWidth) + 2 * PADDING_X) / 2);
        const height = this.titleLines.length * LINE_HEIGHT + (barWidth && BAR_SPACE) + (details.rows.length ? ROW_HEIGHT : 0) + (note ? NOTE_SPACE + this.noteLines.length * NOTE_LINE_HEIGHT : 0) + 2 * PADDING_Y;
        this.layer = new CanvasLayer(width, height);
        this.paint(getActiveHudTheme());
        this.layer.commit();
        const position = placeTooltip(anchor, viewport, this.layer, details.bottom);
        const { mesh } = this.layer;
        mesh.matrixAutoUpdate = false;
        mesh.position.set(position.x, position.y, 0);
        mesh.updateMatrix();
        this.get3DObject()!.add(mesh);
        if (!animated || !isUiMotionOn()) {
            this.revealed = true;
        }
        else {
            this.layer.setRevealedWidth(width / REVEAL_STEPS);
        }
    }
    override update(now: number): void {
        super.update(now);
        if (!this.revealed) {
            this.shownAt ??= now;
            const step = 1 + Math.floor((now - this.shownAt) / REVEAL_INTERVAL);
            this.layer.setRevealedWidth((this.layer.width * step) / REVEAL_STEPS);
            this.revealed = step >= REVEAL_STEPS;
        }
    }
    private measureRowText(row: TooltipRow, measure: (text: string) => number): number {
        return isWrittenInPixels(row.text) ? measurePixelText('regular', row.text) * 2 : Math.ceil(measure(row.text));
    }
    private paint(theme: HudTheme): void {
        const { ctx, width, height } = this.layer;
        drawPixelPanel(ctx, 0, 0, width, height, theme.panel);
        ctx.font = TITLE_FONT;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = this.titleColor;
        this.titleLines.forEach((line, index) => {
            ctx.fillText(line, PADDING_X, PADDING_Y + index * LINE_HEIGHT + LINE_HEIGHT / 2);
        });
        let top = PADDING_Y + this.titleLines.length * LINE_HEIGHT;
        if (this.details.health !== undefined) {
            this.paintBar(ctx, this.details.health, PADDING_X, top + 2);
            top += BAR_SPACE;
        }
        let x = PADDING_X;
        this.details.rows.forEach((row, index) => {
            this.paintRow(ctx, row, x, top + 2, theme);
            x += this.rowWidths[index] + ROW_SPACING;
        });
        if (this.details.note) {
            this.paintNote(ctx, this.details.note, top + (this.details.rows.length ? ROW_HEIGHT : 0) + NOTE_SPACE, theme);
        }
    }
    private paintNote(ctx: CanvasRenderingContext2D, { icon, tone }: TooltipRow, top: number, theme: HudTheme): void {
        const color = this.getToneColor(tone, theme), left = PADDING_X + icon[0].length * NOTE_ICON_SCALE + ICON_SPACING;
        drawPixelIcon(ctx, icon, PADDING_X, top + Math.round((NOTE_LINE_HEIGHT - icon.length * NOTE_ICON_SCALE) / 2), NOTE_ICON_SCALE, [color]);
        ctx.font = ROW_FONT;
        ctx.fillStyle = color;
        this.noteLines.forEach((line, index) => ctx.fillText(line, left, top + (index + 0.5) * NOTE_LINE_HEIGHT));
    }
    private paintBar(ctx: CanvasRenderingContext2D, health: number, x: number, y: number): void {
        const colors = health > HALF_HEALTH ? green : health > LOW_HEALTH ? amber : red, full = Math.ceil(health * BAR_PIPS);
        ctx.fillStyle = steel[0];
        ctx.fillRect(x, y, BAR_PIPS * PIP_WIDTH + 1, PIP_HEIGHT + 2);
        for (let i = 0; i < BAR_PIPS; i++) {
            ctx.fillStyle = i < full ? colors[4] : steel[1];
            ctx.fillRect(x + 1 + i * PIP_WIDTH, y + 1, PIP_WIDTH - 1, PIP_HEIGHT);
            if (i < full) {
                ctx.fillStyle = colors[2];
                ctx.fillRect(x + 1 + i * PIP_WIDTH, y + PIP_HEIGHT, PIP_WIDTH - 1, 1);
            }
        }
    }
    private paintRow(ctx: CanvasRenderingContext2D, row: TooltipRow, x: number, y: number, theme: HudTheme): void {
        const color = this.getToneColor(row.tone, theme);
        drawPixelIcon(ctx, row.icon, x, y + Math.floor((14 - row.icon.length * 2) / 2), 2, [color, steel[4]]);
        const textX = x + row.icon[0].length * 2 + ICON_SPACING;
        if (isWrittenInPixels(row.text)) {
            drawPixelText(ctx, row.text, textX, y, { font: 'regular', color });
        }
        else {
            ctx.font = ROW_FONT;
            ctx.fillStyle = color;
            ctx.fillText(row.text, textX, y + 7);
        }
    }
    private getToneColor(tone: TooltipTone, theme: HudTheme): string {
        switch (tone) {
            case 'cost':
                return amber[4];
            case 'good':
                return green[4];
            case 'bad':
                return red[5];
            default:
                return theme.textDim;
        }
    }
    override destroy(): void {
        super.destroy();
        this.layer.dispose();
    }
}
