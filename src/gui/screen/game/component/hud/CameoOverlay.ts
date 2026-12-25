import { drawGlowFrame, drawPixelIcon, HUD_FONT } from "@/engine/gfx/pixel/PixelPainter";
import { PixelIcons } from "@/engine/gfx/pixel/PixelIcons";
import { PixelRamps, type PixelRamp } from "@/engine/gfx/pixel/PixelRamps";
import { SidebarItemStatus } from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";
import type { HudTheme } from "@/gui/screen/game/component/hud/HudTheme";
import { RepeatState } from "@/gui/screen/game/production/RepeatState";
export const SWEEP_STEPS = 144;
export const MAX_QUANTITY = 99;
export const READY_PULSE_FRAMES = 4;
const FULL_TURN = 2 * Math.PI;
const SHADE = "rgba(5, 7, 11, 0.68)";
/** The name of the unit stays readable. */
const CAPTION_SHADE = "rgba(5, 7, 11, 0.3)";
const TRAIL_STEPS = 8;
const TRAIL_ANGLE = FULL_TURN / 14;
const BANNER_HEIGHT = 13;
const BANNER_PADDING = 4;
const ICON_SPACING = 3;
const PAUSE_WIDTH = 6;
const BADGE_HEIGHT = 14;
const READY_GLOW = 6;
/** A banner may be written this much narrower before its sign has to stand for the text. */
const MIN_TEXT_SCALE = 0.8;
const { ink, amber, green } = PixelRamps;
const { repeat } = PixelIcons;
const REPEAT_RIM = 2;
const READY_COLORS = [green[3], green[4], green[5], green[4]];
/** What the overlay of one build icon shows. Equal keys mean an equal picture. */
export interface CameoView {
    status: SidebarItemStatus;
    /** 0..SWEEP_STEPS */
    sweep: number;
    percent: number;
    quantity: number;
    pulse: number;
    /** Only a repetition that is switched on has a sign. */
    repeat?: RepeatState;
}
export interface CameoLabels {
    ready: string;
    hold: string;
}
/** Always-on name and price, an option for players who do not know the icons yet. */
export interface CameoTag {
    name: string;
    cost?: number;
}
export function readCameoView(item: { status: SidebarItemStatus; progress: number; quantity: number; repeat?: RepeatState }, pulse: number, target: CameoView): CameoView {
    const building = item.status === SidebarItemStatus.Started || item.status === SidebarItemStatus.OnHold;
    const progress = Math.min(1, Math.max(0, item.progress));
    const threshold = item.status === SidebarItemStatus.InQueue ? 0 : 1;
    target.status = item.status;
    target.sweep = building ? Math.floor(progress * SWEEP_STEPS) : 0;
    target.percent = building ? Math.floor(progress * 100) : 0;
    target.quantity = item.quantity > threshold ? Math.min(item.quantity, MAX_QUANTITY + 1) : 0;
    target.pulse = item.status === SidebarItemStatus.Ready ? pulse : 0;
    target.repeat = item.repeat === RepeatState.On || item.repeat === RepeatState.Waiting ? item.repeat : undefined;
    return target;
}
export function getCameoKey(view: CameoView): number {
    return (((((view.status * 256) + view.sweep) * 128 + view.percent) * 128 + view.quantity) * 8 + view.pulse) * 4 + (view.repeat ?? 0);
}
export function isCameoViewEmpty(view: CameoView): boolean {
    return view.quantity === 0 && !view.repeat && (view.status === SidebarItemStatus.Idle || view.status === SidebarItemStatus.InQueue);
}
function setFont(ctx: CanvasRenderingContext2D, size: number): void {
    ctx.font = `700 ${size}px ${HUD_FONT}`;
}
function tracePlate(ctx: CanvasRenderingContext2D, left: number, width: number, height: number, isRight: boolean): void {
    const inner = isRight ? left : left + width;
    const outer = isRight ? left + width : left;
    const cut = isRight ? 3 : -3;
    ctx.beginPath();
    ctx.moveTo(outer, 0);
    ctx.lineTo(inner, 0);
    ctx.lineTo(inner, height - 3);
    ctx.lineTo(inner + cut, height);
    ctx.lineTo(outer, height);
    ctx.closePath();
}
/** Clock hand over the darkened rest of the picture, with a short trail of light behind it. */
function paintSweep(ctx: CanvasRenderingContext2D, width: number, height: number, captionTop: number, sweep: number, color: string): void {
    const x = width / 2;
    const y = height / 2;
    const reach = width + height;
    const start = -FULL_TURN / 4;
    const angle = start + (sweep / SWEEP_STEPS) * FULL_TURN;
    const fillWedge = (from: number, to: number): void => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.arc(x, y, reach, from, to);
        ctx.closePath();
        ctx.fill();
    };
    for (const [style, top, bottom] of [[SHADE, 0, captionTop], [CAPTION_SHADE, captionTop, height]] as const) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, top, width, bottom - top);
        ctx.clip();
        ctx.fillStyle = style;
        fillWedge(angle, start + FULL_TURN);
        ctx.restore();
    }
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.07;
    for (let step = 1; step <= TRAIL_STEPS; step++) {
        const from = Math.max(start, angle - (TRAIL_ANGLE * step) / TRAIL_STEPS);
        if (from < angle) {
            fillWedge(from, angle);
        }
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    ctx.stroke();
}
/** Which parts of a banner have room next to the queue badge, and how wide its text may be. */
export function fitBanner(room: number, textWidth: number, iconWidth: number): { hasIcon: boolean; textWidth: number } {
    const space = room - 2 * BANNER_PADDING;
    if (iconWidth && textWidth * MIN_TEXT_SCALE > space) {
        return { hasIcon: true, textWidth: 0 };
    }
    const hasIcon = iconWidth > 0 && iconWidth + ICON_SPACING + textWidth <= space;
    return { hasIcon, textWidth: Math.min(textWidth, space) };
}
function paintBanner(ctx: CanvasRenderingContext2D, room: number, text: string, colors: PixelRamp, hasPause: boolean): void {
    setFont(ctx, 11);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    const { hasIcon, textWidth } = fitBanner(room, Math.ceil(ctx.measureText(text).width), hasPause ? PAUSE_WIDTH : 0);
    const textLeft = BANNER_PADDING + (hasIcon ? PAUSE_WIDTH + (textWidth ? ICON_SPACING : 0) : 0);
    const plateWidth = textLeft + textWidth + BANNER_PADDING;
    tracePlate(ctx, 0, plateWidth + 1, BANNER_HEIGHT + 1, false);
    ctx.fillStyle = ink[0];
    ctx.fill();
    const plate = ctx.createLinearGradient(0, 0, 0, BANNER_HEIGHT);
    plate.addColorStop(0, colors[4]);
    plate.addColorStop(1, colors[3]);
    tracePlate(ctx, 0, plateWidth, BANNER_HEIGHT, false);
    ctx.fillStyle = plate;
    ctx.fill();
    ctx.fillStyle = ink[0];
    if (textWidth) {
        ctx.fillText(text, textLeft, BANNER_HEIGHT - 3, textWidth);
    }
    if (hasIcon) {
        ctx.fillRect(BANNER_PADDING, 3, 2.2, 7);
        ctx.fillRect(BANNER_PADDING + 3.8, 3, 2.2, 7);
    }
}
function getQuantityText(quantity: number): string {
    return quantity > MAX_QUANTITY ? "∞" : String(quantity);
}
/** Width of the queue badge without its dark rim. */
function getQuantityWidth(ctx: CanvasRenderingContext2D, quantity: number): number {
    setFont(ctx, 13);
    return Math.max(13, Math.ceil(ctx.measureText(getQuantityText(quantity)).width) + 7);
}
function paintQuantity(ctx: CanvasRenderingContext2D, width: number, quantity: number, color: string): void {
    const plateWidth = getQuantityWidth(ctx, quantity);
    const left = width - plateWidth;
    tracePlate(ctx, left, plateWidth, BADGE_HEIGHT, true);
    ctx.fillStyle = "rgba(5, 7, 11, 0.86)";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "center";
    ctx.fillText(getQuantityText(quantity), left + plateWidth / 2 + 0.5, BADGE_HEIGHT - 3);
}
/** An arrow in a circle, in the corner across from the number of the queue. */
function paintRepeat(ctx: CanvasRenderingContext2D, bottom: number, state: RepeatState): void {
    const size = repeat.length + 2 * REPEAT_RIM, top = bottom - size;
    ctx.fillStyle = "rgba(5, 7, 11, 0.86)";
    ctx.fillRect(0, top + 1, size, size - 1);
    ctx.fillRect(0, top, size - 1, 1);
    drawPixelIcon(ctx, repeat, REPEAT_RIM, top + REPEAT_RIM, 1, [state === RepeatState.On ? green[5] : amber[4]]);
}
function writeOutlined(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, maxWidth?: number): void {
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(5, 7, 11, 0.85)";
    ctx.strokeText(text, x, y, maxWidth);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, maxWidth);
}
function paintTag(ctx: CanvasRenderingContext2D, width: number, height: number, tag: CameoTag, theme: HudTheme): void {
    const lineHeight = 12;
    const plateHeight = tag.cost === undefined ? lineHeight + 2 : 2 * lineHeight + 1;
    const top = Math.floor((height - plateHeight) / 2) + 2;
    ctx.fillStyle = "rgba(5, 6, 8, 0.78)";
    ctx.fillRect(0, top, width, plateHeight);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "center";
    setFont(ctx, 10.5);
    ctx.fillStyle = theme.text;
    ctx.fillText(tag.name, width / 2, top + 10.5, width - 4);
    if (tag.cost !== undefined) {
        ctx.fillStyle = amber[4];
        ctx.fillText("$" + tag.cost, width / 2, top + lineHeight + 10);
    }
}
/** Paints clock, percentage, state banner and queue badge of one build icon. `captionTop` is where its name begins, if it has one below. */
export function paintCameoOverlay(ctx: CanvasRenderingContext2D, width: number, height: number, view: CameoView, theme: HudTheme, labels: CameoLabels, tag?: CameoTag, captionTop: number = height): void {
    ctx.clearRect(0, 0, width, height);
    const hold = view.status === SidebarItemStatus.OnHold;
    const building = hold || view.status === SidebarItemStatus.Started;
    if (building) {
        paintSweep(ctx, width, height, captionTop, view.sweep, hold ? amber[3] : theme.digits[1]);
    }
    if (tag) {
        paintTag(ctx, width, height, tag, theme);
    }
    if (building && !(hold && tag)) {
        const isSmall = !!tag;
        setFont(ctx, isSmall ? 11 : 16);
        ctx.textBaseline = "alphabetic";
        ctx.textAlign = isSmall ? "left" : "center";
        writeOutlined(ctx, view.percent + "%", isSmall ? 3 : width / 2, isSmall ? 11 : hold ? 30 : 26, hold ? amber[4] : "#ffffff");
    }
    const bannerRoom = width - (view.quantity ? getQuantityWidth(ctx, view.quantity) + 2 : 0);
    if (hold) {
        paintBanner(ctx, bannerRoom, labels.hold, amber, true);
    }
    else if (view.status === SidebarItemStatus.Ready) {
        const color = READY_COLORS[view.pulse];
        drawGlowFrame(ctx, 0, 0, width, height, READY_GLOW, color);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(0.75, 0.75, width - 1.5, height - 1.5);
        paintBanner(ctx, bannerRoom, labels.ready, green, false);
    }
    if (view.repeat) {
        paintRepeat(ctx, Math.round(captionTop), view.repeat);
    }
    if (view.quantity) {
        paintQuantity(ctx, width, view.quantity, view.status === SidebarItemStatus.InQueue ? theme.textDim : theme.text);
    }
}
