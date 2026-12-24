import { PixelRamps, type PixelRamp } from "@/engine/gfx/pixel/PixelRamps";
import type { HudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { hudSymbols, type HudSymbolName, type SymbolPart, type SymbolTone } from "./hudSymbols";
export enum KeyState {
    Normal,
    /** Held down, or a tab or mode that is switched on. */
    Active,
    Disabled,
    Flashing
}
/** A button of the sidebar, drawn at the resolution of the screen. All sizes in game pixels. */
export interface HudKey {
    symbol: HudSymbolName;
    x?: number;
    y?: number;
    width: number;
    height: number;
    /** Size of the cut upper corners of a tab. */
    chamfer?: number;
    state: KeyState;
    hovered: boolean;
}
const SYMBOL_HEIGHT = 24;
const MAX_SYMBOL_SIZE = 20;
/** Tabs have a progress line at their foot. */
const TAB_SYMBOL_SIZE = 18;
const { ink, amber } = PixelRamps;
const paths = new Map<string, Path2D>();
function getPath(data: string): Path2D {
    let path = paths.get(data);
    if (!path) {
        path = new Path2D(data);
        paths.set(data, path);
    }
    return path;
}
interface KeyColors {
    /** Plate from top to bottom. */
    plate: readonly [string, string];
    edge: string;
    /** Dark, middle, light, highlight. */
    symbol: PixelRamp;
}
function getColors(theme: HudTheme, state: KeyState): KeyColors {
    const { metal, accent, symbol } = theme;
    switch (state) {
        case KeyState.Active:
            return { plate: [accent[1], accent[2]], edge: accent[3], symbol: [accent[0], symbol[2], symbol[3], "#ffffff"] };
        case KeyState.Disabled:
            return { plate: [metal[2], metal[1]], edge: metal[3], symbol: [metal[0], metal[2], metal[3], metal[4]] };
        case KeyState.Flashing:
            return { plate: [amber[2], amber[1]], edge: amber[4], symbol: [amber[0], amber[4], amber[5], "#ffffff"] };
        default:
            return { plate: [metal[4], metal[2]], edge: metal[5], symbol };
    }
}
export function paintHudKey(ctx: CanvasRenderingContext2D, key: HudKey, theme: HudTheme): void {
    const { x = 0, y = 0, width, height, chamfer = 0, state } = key;
    const colors = getColors(theme, state);
    const isDown = state === KeyState.Active;
    ctx.save();
    ctx.clearRect(x, y, width, height);
    ctx.translate(x, y);
    paintPlate(ctx, width, height, chamfer, colors, isDown);
    if (key.hovered) {
        paintHover(ctx, width, height, chamfer, theme.digits[1]);
    }
    const size = Math.min(chamfer ? TAB_SYMBOL_SIZE : MAX_SYMBOL_SIZE, height - 5);
    ctx.translate(width / 2, height / 2 + (isDown ? 0.6 : 0));
    ctx.scale(size / SYMBOL_HEIGHT, size / SYMBOL_HEIGHT);
    paintSymbol(ctx, key.symbol, colors.symbol);
    ctx.restore();
}
function tracePlate(ctx: CanvasRenderingContext2D, width: number, height: number, chamfer: number, inset: number): void {
    const cut = Math.max(1, chamfer - inset * 0.6);
    const right = width - inset;
    const bottom = height - inset;
    ctx.beginPath();
    ctx.moveTo(inset + cut, inset);
    ctx.lineTo(right - cut, inset);
    ctx.lineTo(right, inset + cut);
    ctx.lineTo(right, bottom);
    ctx.lineTo(inset, bottom);
    ctx.lineTo(inset, inset + cut);
    ctx.closePath();
}
function paintPlate(ctx: CanvasRenderingContext2D, width: number, height: number, chamfer: number, { plate, edge }: KeyColors, isDown: boolean): void {
    ctx.fillStyle = ink[0];
    tracePlate(ctx, width, height, chamfer, 0);
    ctx.fill();
    const face = ctx.createLinearGradient(0, 1, 0, height - 1);
    face.addColorStop(0, plate[0]);
    face.addColorStop(1, plate[1]);
    ctx.fillStyle = face;
    tracePlate(ctx, width, height, chamfer, 1);
    ctx.fill();
    const rim = ctx.createLinearGradient(0, 1, 0, height - 1);
    rim.addColorStop(0, isDown ? ink[0] : edge);
    rim.addColorStop(0.45, isDown ? plate[1] : plate[0]);
    rim.addColorStop(1, isDown ? edge : ink[1]);
    ctx.strokeStyle = rim;
    ctx.lineWidth = 0.8;
    tracePlate(ctx, width, height, chamfer, 1.4);
    ctx.stroke();
}
function paintHover(ctx: CanvasRenderingContext2D, width: number, height: number, chamfer: number, color: string): void {
    tracePlate(ctx, width, height, chamfer, 1.2);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.stroke();
}
/** Draws a symbol around the origin, 24 units high, with a dark outline like everything in the pictures of the units. */
function paintSymbol(ctx: CanvasRenderingContext2D, name: HudSymbolName, [dark, mid, light, highlight]: PixelRamp): void {
    const { width, parts }: { width: number; parts: readonly SymbolPart[] } = hudSymbols[name];
    ctx.translate(-width / 2, -SYMBOL_HEIGHT / 2);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = ink[0];
    for (const { tone, path, line = 0 } of parts) {
        if (tone !== "dark") {
            ctx.lineWidth = line + 2.6;
            ctx.stroke(getPath(path));
        }
    }
    const shade = (top: string, bottom: string): CanvasGradient => {
        const gradient = ctx.createLinearGradient(0, 0, 0, SYMBOL_HEIGHT);
        gradient.addColorStop(0, top);
        gradient.addColorStop(1, bottom);
        return gradient;
    };
    const tones: Record<SymbolTone, string | CanvasGradient> = { light: shade(highlight, light), mid: shade(light, mid), dark };
    ctx.lineCap = "butt";
    for (const { tone, path, line } of parts) {
        if (line) {
            ctx.strokeStyle = tones[tone];
            ctx.lineWidth = line;
            ctx.stroke(getPath(path));
        }
        else {
            ctx.fillStyle = tones[tone];
            ctx.fill(getPath(path));
        }
    }
}
