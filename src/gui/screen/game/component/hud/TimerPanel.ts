import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { countFilledSegments, countSegments, drawPixelIcon, drawPixelText, drawSegmentBar, fitText, HUD_FONT, type RectPainter } from "@/engine/gfx/pixel/PixelPainter";
import { measurePixelText } from "@/engine/gfx/pixel/PixelFont";
import { PixelIcons } from "@/engine/gfx/pixel/PixelIcons";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { formatTimeDuration } from "@/util/format";
export enum TimerUrgency {
    Calm = 0,
    Soon = 1,
    Imminent = 2,
    Due = 3
}
export interface TimerEntry {
    label: string;
    seconds: number;
    /** 0..1, undefined for countdowns whose full length is not known. */
    progress?: number;
    color: string;
    /** Stands in the place of the time. */
    text?: string;
    /** Good news for the player: shown in green when it is due. */
    friendly: boolean;
    /** Replaces the time once it has run out. */
    dueText?: string;
    /** The clock has stopped, for example because the owner is short of power. */
    paused?: boolean;
}
export const TIMER_WIDTH = 178;
export const TIMER_HEIGHT = 24;
const SOON = 60;
const IMMINENT = 10;
const SEGMENT = 4;
const GAP = 1;
const BAR_WIDTH = 5;
const PAUSE_WIDTH = 16;
const { ink, amber, red, green, steel } = PixelRamps;
export function getTimerUrgency(seconds: number): TimerUrgency {
    if (seconds <= 0) {
        return TimerUrgency.Due;
    }
    if (seconds <= IMMINENT) {
        return TimerUrgency.Imminent;
    }
    return seconds <= SOON ? TimerUrgency.Soon : TimerUrgency.Calm;
}
function getUrgencyColor(urgency: TimerUrgency, friendly: boolean, lit: boolean): string {
    switch (urgency) {
        case TimerUrgency.Due:
            return friendly ? green[lit ? 5 : 3] : red[lit ? 5 : 4];
        case TimerUrgency.Imminent:
            return lit ? red[5] : amber[4];
        case TimerUrgency.Soon:
            return amber[4];
        default:
            return steel[4];
    }
}
/** One countdown: owner colour, name, time and how far it has come. Paints itself again only when something visible changed. */
export class TimerPanel {
    readonly layer = new CanvasLayer(TIMER_WIDTH, TIMER_HEIGHT);
    private readonly segmentCount = countSegments(TIMER_WIDTH - BAR_WIDTH - 8, SEGMENT, GAP);
    private label?: string;
    private text?: string;
    private color?: string;
    private stateKey = -1;
    update(entry: TimerEntry, lit: boolean): void {
        const seconds = Math.max(0, Math.floor(entry.seconds));
        const urgency = entry.paused || entry.text !== undefined ? TimerUrgency.Calm : getTimerUrgency(seconds);
        const blink = urgency >= TimerUrgency.Imminent && lit;
        const filled = entry.progress === undefined ? 0 : countFilledSegments(entry.progress, this.segmentCount);
        const stateKey = ((((seconds * 64 + filled) * 2 + Number(blink)) * 2) + Number(entry.friendly)) * 2 + Number(!!entry.paused);
        if (stateKey !== this.stateKey || entry.label !== this.label || entry.text !== this.text || entry.color !== this.color) {
            this.stateKey = stateKey;
            this.label = entry.label;
            this.text = entry.text;
            this.color = entry.color;
            this.paint(entry, seconds, urgency, blink);
        }
    }
    private paint(entry: TimerEntry, seconds: number, urgency: TimerUrgency, lit: boolean): void {
        const { ctx } = this.layer;
        const color = entry.paused ? steel[2] : getUrgencyColor(urgency, entry.friendly, lit);
        this.layer.clear();
        this.paintPlate(ctx, entry.color, urgency >= TimerUrgency.Imminent ? color : undefined);
        const time = formatTimeDuration(seconds, true);
        const text = entry.text ?? (urgency === TimerUrgency.Due ? entry.dueText : undefined);
        const right = TIMER_WIDTH - 6;
        const textLeft = BAR_WIDTH + 5;
        const textY = entry.progress === undefined ? 12 : 9;
        let valueWidth = measurePixelText("small", time) * 2;
        ctx.textBaseline = "middle";
        if (text !== undefined) {
            ctx.font = `600 12px ${HUD_FONT}`;
            ctx.textAlign = "right";
            ctx.fillStyle = color;
            ctx.fillText(text, right, textY + 1);
            valueWidth = ctx.measureText(text).width;
        }
        else {
            drawPixelText(ctx, time, right, textY - 5, { color, align: "right" });
            if (entry.paused) {
                valueWidth += PAUSE_WIDTH;
                drawPixelIcon(ctx, PixelIcons.pause, right - valueWidth, textY - 5, 2, [amber[4]]);
            }
        }
        ctx.font = `500 12px ${HUD_FONT}`;
        ctx.textAlign = "left";
        ctx.fillStyle = entry.color;
        if (entry.label) {
            ctx.fillText(fitText(ctx, entry.label, right - valueWidth - 8 - textLeft), textLeft, textY + 1);
        }
        else {
            drawPixelIcon(ctx, PixelIcons.clock, textLeft, textY - 7, 2, [entry.color, steel[4]]);
        }
        if (entry.progress !== undefined) {
            drawSegmentBar(ctx, {
                x: textLeft,
                y: 17,
                width: TIMER_WIDTH - BAR_WIDTH - 8,
                height: 3,
                segment: SEGMENT,
                gap: GAP,
                progress: entry.progress,
                on: entry.paused || urgency > TimerUrgency.Calm ? color : entry.color,
                head: steel[4],
                off: ink[3],
            });
        }
        this.layer.commit();
    }
    private paintPlate(ctx: RectPainter, ownerColor: string, edgeColor: string | undefined): void {
        ctx.fillStyle = "rgba(5, 6, 8, 0.8)";
        ctx.fillRect(BAR_WIDTH, 0, TIMER_WIDTH - BAR_WIDTH, TIMER_HEIGHT);
        ctx.fillStyle = ink[0];
        ctx.fillRect(0, 0, BAR_WIDTH, TIMER_HEIGHT);
        ctx.fillStyle = ownerColor;
        ctx.fillRect(0, 2, BAR_WIDTH - 2, TIMER_HEIGHT - 4);
        ctx.fillStyle = edgeColor ?? ink[4];
        ctx.fillRect(BAR_WIDTH, 0, TIMER_WIDTH - BAR_WIDTH, 1);
        if (edgeColor) {
            ctx.fillRect(BAR_WIDTH, TIMER_HEIGHT - 1, TIMER_WIDTH - BAR_WIDTH, 1);
        }
    }
    dispose(): void {
        this.layer.dispose();
    }
}
