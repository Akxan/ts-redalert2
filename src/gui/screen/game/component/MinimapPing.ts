import { UiObject } from "@/gui/UiObject";
import { RadarEventType } from "@/game/rules/general/RadarRules";
import { drawBrackets } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { QuadPainter } from "@/engine/gfx/pixel/QuadPainter";
import { isUiMotionOn } from "@/engine/gfx/pixel/UiMotion";
export interface RadarRules {
    eventMinRadius: number;
    eventSpeed: number;
}
export interface PingStyle {
    high: string;
    low: string;
    /** Adds hair lines across the whole radar: this one needs an answer. */
    urgent: boolean;
}
interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}
const { ink, steel, amber, red, blue, green } = PixelRamps;
const PING_STYLES: Record<RadarEventType, PingStyle> = {
    [RadarEventType.GenericCombat]: { high: red[5], low: red[3], urgent: false },
    [RadarEventType.GenericNonCombat]: { high: blue[5], low: blue[3], urgent: false },
    [RadarEventType.DropZone]: { high: green[5], low: green[3], urgent: false },
    [RadarEventType.BaseUnderAttack]: { high: steel[4], low: red[4], urgent: true },
    [RadarEventType.HarvesterUnderAttack]: { high: amber[5], low: amber[3], urgent: true },
    [RadarEventType.EnemyObjectSensed]: { high: amber[4], low: amber[2], urgent: false },
};
/** The dead will come from there. */
export const WAVE_PING: PingStyle = { high: amber[5], low: amber[3], urgent: true };
const START_SCALE = 15;
const STEP_INTERVAL = 60;
const BLINK_STEPS = 3;
const HAIR_LINE_STEPS = 20;
const RIPPLE_STEPS = 14;
const RIPPLE_SIZES = [0, 0, 4, 4, 8, 8, 12, 12];
const CELL = 2;
export function getPingStyle(type: RadarEventType): PingStyle {
    return PING_STYLES[type] ?? PING_STYLES[RadarEventType.GenericCombat];
}
/** Edge length of the closing frame, in whole art pixels. */
export function getPingSize(elapsed: number, rules: RadarRules): number {
    const frames = (elapsed / 1000) * 60;
    const size = START_SCALE * rules.eventMinRadius - rules.eventSpeed * frames;
    return 2 * CELL * Math.round(Math.max(rules.eventMinRadius, size) / (2 * CELL));
}
/** Marks a place on the radar: a frame closes in on it, then a small mark keeps pulsing. */
export class MinimapPing extends UiObject {
    private readonly painter: QuadPainter;
    private start?: number;
    private step = -1;
    /** `bounds` is the radar picture, seen from the marked place. */
    constructor(private readonly rules: RadarRules, private readonly style: PingStyle, private readonly bounds: Rect) {
        const painter = new QuadPainter(160);
        super(painter.mesh);
        this.painter = painter;
        painter.setClip(bounds.x, bounds.y, bounds.width, bounds.height);
    }
    override update(now: number): void {
        super.update(now);
        this.start ??= now;
        const step = Math.floor((now - this.start) / STEP_INTERVAL);
        if (step !== this.step) {
            this.step = step;
            this.paint(step, isUiMotionOn());
        }
    }
    private paint(step: number, motion: boolean): void {
        const { painter, rules, style } = this;
        const size = motion ? getPingSize(step * STEP_INTERVAL, rules) : getPingSize(Infinity, rules);
        const color = Math.floor(step / BLINK_STEPS) % 2 ? style.low : style.high;
        painter.begin();
        if (style.urgent && motion && step < HAIR_LINE_STEPS) {
            this.paintHairLines(step % 2 ? style.low : style.high);
        }
        this.paintFrame(size, color);
        if (size <= getPingSize(Infinity, rules)) {
            painter.fillStyle = color;
            painter.fillRect(-CELL / 2, -CELL / 2, CELL, CELL);
            const ripple = motion ? RIPPLE_SIZES[step % RIPPLE_STEPS] : 0;
            if (ripple) {
                this.paintFrame(size + ripple, style.low);
            }
        }
        painter.end();
    }
    private paintFrame(size: number, color: string): void {
        const half = size / 2;
        const arm = Math.max(CELL, CELL * Math.round(size / 8));
        drawBrackets(this.painter, -half - 1, -half - 1, size + 2, size + 2, arm + 2, CELL + 2, ink[0]);
        drawBrackets(this.painter, -half, -half, size, size, arm, CELL, color);
    }
    private paintHairLines(color: string): void {
        const { x, y, width, height } = this.bounds;
        this.painter.fillStyle = color;
        const gap = this.rules.eventMinRadius;
        for (let offset = gap; offset < Math.max(width, height); offset += 3 * CELL) {
            if (-offset > x) {
                this.painter.fillRect(-offset - CELL, 0, CELL, 1);
            }
            if (offset < x + width) {
                this.painter.fillRect(offset, 0, CELL, 1);
            }
            if (-offset > y) {
                this.painter.fillRect(0, -offset - CELL, 1, CELL);
            }
            if (offset < y + height) {
                this.painter.fillRect(0, offset, 1, CELL);
            }
        }
    }
    override destroy(): void {
        super.destroy();
        this.painter.dispose();
    }
}
