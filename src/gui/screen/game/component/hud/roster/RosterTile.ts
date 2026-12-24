import { getPixelFontHeight, measurePixelText, type PixelFontName } from "@/engine/gfx/pixel/PixelFont";
import { drawGlowFrame, drawPixelIcon, drawPixelText, fillNotched, strokeNotched } from "@/engine/gfx/pixel/PixelPainter";
import { PixelIcons } from "@/engine/gfx/pixel/PixelIcons";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import type { HudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import type { TileSize } from "./RosterLayout";
import type { RosterKind } from "./UnitRoster";
const { ink, steel, amber, blue, green, red } = PixelRamps;
const FRAME = 2;
const BAR_HEIGHT = 3;
const BAR_MARGIN = 4;
/** From the edge of the tile to the numbers. */
const MARGIN = 5;
interface Lettering {
    font: PixelFontName;
    scale: number;
}
const BIG: Lettering = { font: "regular", scale: 2 };
const MIDDLE: Lettering = { font: "small", scale: 2 };
const LITTLE: Lettering = { font: "regular", scale: 1 };
const TINY: Lettering = { font: "small", scale: 1 };
/** For the selected units and for all of them, the best first. */
const LETTERINGS: readonly (readonly [Lettering, Lettering])[] = [[BIG, BIG], [BIG, MIDDLE], [MIDDLE, MIDDLE], [LITTLE, LITTLE], [TINY, TINY]];
/** On lower tiles there is hardly room for two big numbers, one above the other. */
const ROOMY_HEIGHT = 40;
function measure({ font, scale }: Lettering, text: string): number {
    return measurePixelText(font, text) * scale;
}
/** Numbers of a tile from left to right, with the biggest letters that fit into the room. */
export function fitCount(texts: readonly [string, string], room: number): { x: number; width: number; lettering: Lettering }[] {
    const [first, second] = texts;
    const getGap = ([lettering]: readonly [Lettering, Lettering]): number => (first && second ? lettering.scale : 0);
    const getWidth = (pair: readonly [Lettering, Lettering]): number => measure(pair[0], first) + getGap(pair) + measure(pair[1], second);
    const pair = LETTERINGS.find((candidate) => getWidth(candidate) <= room) ?? LETTERINGS[LETTERINGS.length - 1];
    const firstWidth = measure(pair[0], first);
    return [
        { x: 0, width: firstWidth, lettering: pair[0] },
        { x: firstWidth + getGap(pair), width: measure(pair[1], second), lettering: pair[1] },
    ];
}
/** Lit part of the bar in pixels. Never empty while somebody lives, and full only if nobody is hurt. */
export function getHealthWidth({ width }: TileSize, health: number): number {
    const whole = width - 2 * BAR_MARGIN;
    return health >= 1 ? whole : health <= 0 ? 0 : Math.min(whole - 1, Math.max(1, Math.round(health * whole)));
}
function getHealthRamp(health: number): readonly string[] {
    return health > 0.5 ? green : health > 0.25 ? amber : red;
}
/** @param drawIcon Paints the picture of the unit from the upper left corner on */
export function paintRosterTile(ctx: CanvasRenderingContext2D, size: TileSize, kind: RosterKind, theme: HudTheme, drawIcon: (width: number, height: number) => void): void {
    const { width, height } = size, { units: { length: count }, selected } = kind;
    const innerWidth = width - 2 * FRAME, innerHeight = height - 2 * FRAME;
    ctx.save();
    ctx.beginPath();
    ctx.rect(FRAME, FRAME, innerWidth, innerHeight);
    ctx.clip();
    ctx.translate(FRAME, FRAME);
    drawIcon(innerWidth, innerHeight);
    if (!count) {
        fadeOut(ctx, innerWidth, innerHeight);
    }
    shadeFoot(ctx, innerWidth, innerHeight);
    ctx.restore();
    if (selected) {
        drawGlowFrame(ctx, FRAME, FRAME, innerWidth, innerHeight, 6, theme.digits[1]);
    }
    paintFrame(ctx, size, theme, selected > 0);
    paintNumbers(ctx, size, kind, theme);
    if (count) {
        paintHealth(ctx, size, kind.health);
    }
    if (kind.idle) {
        paintIdle(ctx, size, kind.idle);
    }
}
/** An hourglass and the number of those who do nothing, in the corner that is always free. */
function paintIdle(ctx: CanvasRenderingContext2D, { height }: TileSize, idle: number): void {
    const { font, scale } = height < ROOMY_HEIGHT ? LITTLE : MIDDLE, text = String(idle), sign = PixelIcons.hourglass;
    const signSize = sign.length * scale, textHeight = getPixelFontHeight(font) * scale, boxHeight = Math.max(signSize, textHeight) + 6;
    const boxWidth = signSize + 3 + measure({ font, scale }, text) + 7;
    fillNotched(ctx, FRAME, FRAME, boxWidth, boxHeight, 1, "rgba(5, 6, 8, 0.82)");
    drawPixelIcon(ctx, sign, FRAME + 3, FRAME + 3, scale, [amber[4], amber[3]]);
    drawPixelText(ctx, text, FRAME + 6 + signSize, FRAME + (boxHeight - textHeight) / 2, { font, scale, color: amber[4] });
}
/** Nobody is there to be selected. */
function fadeOut(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.globalCompositeOperation = "saturation";
    ctx.fillStyle = "rgba(128, 128, 128, 0.85)";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(8, 10, 14, 0.5)";
    ctx.fillRect(0, 0, width, height);
}
/** Keeps the numbers readable on every picture. */
export function shadeFoot(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const top = height * 0.35, shade = ctx.createLinearGradient(0, top, 0, height);
    shade.addColorStop(0, "rgba(5, 6, 8, 0)");
    shade.addColorStop(0.7, "rgba(5, 6, 8, 0.5)");
    shade.addColorStop(1, "rgba(5, 6, 8, 0.8)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, top, width, height - top);
}
function paintFrame(ctx: CanvasRenderingContext2D, { width, height }: TileSize, { metal, digits }: HudTheme, isLit: boolean): void {
    strokeNotched(ctx, 0, 0, width, height, 1, isLit ? digits[3] : ink[0]);
    if (isLit) {
        strokeNotched(ctx, 1, 1, width - 2, height - 2, 1, digits[0]);
        return;
    }
    ctx.fillStyle = metal[4];
    ctx.fillRect(1, 1, width - 2, 1);
    ctx.fillRect(1, 2, 1, height - 4);
    ctx.fillStyle = metal[2];
    ctx.fillRect(1, height - 2, width - 2, 1);
    ctx.fillRect(width - 2, 2, 1, height - 4);
}
/** "12", or "3/12" while only some are selected, and "+2" for those who are inside of something. */
function paintNumbers(ctx: CanvasRenderingContext2D, { width, height }: TileSize, { units: { length: count }, selected, aboard }: RosterKind, { digits }: HudTheme): void {
    const bottom = height - FRAME - BAR_HEIGHT - 3, isPart = selected > 0 && selected < count;
    if (count || !aboard) {
        const texts = [isPart ? String(selected) : "", isPart ? "/" + count : String(count)] as const;
        const parts = fitCount(texts, width - 2 * MARGIN), [, last] = parts;
        const left = width - MARGIN - last.x - last.width;
        parts.forEach(({ x, lettering: { font, scale } }, i) => {
            const isBright = i === 0 || selected === count;
            drawPixelText(ctx, texts[i], left + x, bottom - getPixelFontHeight(font) * scale, {
                font, scale, outline: ink[0],
                color: count ? steel[4] : red[4],
                shades: count && isBright ? digits : undefined,
            });
        });
    }
    if (aboard) {
        drawPixelText(ctx, "+" + aboard, width - MARGIN, MARGIN, { ...height < ROOMY_HEIGHT ? LITTLE : MIDDLE, align: "right", outline: ink[0], color: blue[5] });
    }
}
export function paintHealth(ctx: CanvasRenderingContext2D, size: TileSize, health: number): void {
    const top = size.height - FRAME - BAR_HEIGHT - 1, ramp = getHealthRamp(health), width = getHealthWidth(size, health);
    ctx.fillStyle = ink[0];
    ctx.fillRect(BAR_MARGIN - 1, top - 1, size.width - 2 * BAR_MARGIN + 2, BAR_HEIGHT + 2);
    ctx.fillStyle = ramp[1];
    ctx.fillRect(BAR_MARGIN, top, size.width - 2 * BAR_MARGIN, BAR_HEIGHT);
    ctx.fillStyle = ramp[3];
    ctx.fillRect(BAR_MARGIN, top, width, BAR_HEIGHT);
    ctx.fillStyle = ramp[4];
    ctx.fillRect(BAR_MARGIN, top, width, 1);
}
/** Lies on a tile for a moment when one of its units is hit. */
export function paintAlarm(ctx: CanvasRenderingContext2D, { width, height }: TileSize): void {
    // The number stays readable.
    ctx.fillStyle = "rgba(201, 42, 28, 0.2)";
    ctx.fillRect(1, 1, width - 2, height - 2);
    drawGlowFrame(ctx, 1, 1, width - 2, height - 2, 12, red[4]);
    strokeNotched(ctx, 0, 0, width, height, 1, red[4]);
    strokeNotched(ctx, 1, 1, width - 2, height - 2, 1, red[5]);
}
