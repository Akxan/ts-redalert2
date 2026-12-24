import { UiObject } from "@/gui/UiObject";
import { CanvasLayer } from "@/engine/gfx/pixel/CanvasLayer";
import { HUD_FONT, wrapText } from "@/engine/gfx/pixel/PixelPainter";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { toReadableColor } from "@/engine/gfx/pixel/readableColor";
import type { Message } from "@/gui/screen/game/component/hud/viewmodel/MessageList";
const FONT = `500 13px ${HUD_FONT}`;
const LINE_HEIGHT = 18;
const PADDING_LEFT = 10;
const PADDING_RIGHT = 8;
const PADDING_Y = 2;
const BAR_WIDTH = 4;
const STEP_INTERVAL = 35;
const SLIDE_STEPS = 4;
const SLIDE_DISTANCE = 16;
const MAX_TYPING_TIME = 1000;
const TIME_PER_CHAR = 10;
const TYPING_CELL = 12;
const CELL = 2;
/** Share of a message that has been typed out, 0..1. */
export function getTypingProgress(message: Pick<Message, "animate" | "text" | "time">, wallTime: number): number {
    if (!message.animate) {
        return 1;
    }
    const duration = Math.min(MAX_TYPING_TIME, TIME_PER_CHAR * message.text.length);
    return duration > 0 ? Math.min(1, Math.max(0, (wallTime - message.time) / duration)) : 1;
}
/** One step on the way to `target`: half of what is left, in whole art pixels. */
export function stepTowards(value: number, target: number): number {
    const distance = target - value;
    if (Math.abs(distance) <= CELL) {
        return target;
    }
    return value + Math.sign(distance) * CELL * Math.ceil(Math.abs(distance) / 2 / CELL);
}
/** A message on its own small texture: painted once, then only moved and uncovered. */
export class MessageRow {
    readonly object: UiObject;
    readonly height: number;
    private readonly layer: CanvasLayer;
    private y?: number;
    private slideStep: number;
    private closeStep = 0;
    private lastStep?: number;
    private typed = 0;
    constructor(readonly message: Message, maxWidth: number, animated: boolean) {
        const measure = MessageRow.getMeasureContext();
        measure.font = FONT;
        const lines = wrapText((text) => measure.measureText(text).width, message.text, maxWidth - PADDING_LEFT - PADDING_RIGHT);
        const textWidth = Math.max(...lines.map((line) => measure.measureText(line).width));
        const width = Math.ceil(textWidth) + PADDING_LEFT + PADDING_RIGHT;
        this.height = lines.length * LINE_HEIGHT + 2 * PADDING_Y;
        this.layer = new CanvasLayer(width, this.height);
        this.object = new UiObject(this.layer.mesh);
        this.slideStep = animated ? 0 : SLIDE_STEPS;
        this.paint(lines, toReadableColor(message.color));
    }
    private static measureContext?: CanvasRenderingContext2D;
    private static getMeasureContext(): CanvasRenderingContext2D {
        const context = MessageRow.measureContext ?? document.createElement("canvas").getContext("2d");
        if (!context) {
            throw new Error("Couldn't acquire a 2D canvas context");
        }
        return (MessageRow.measureContext = context);
    }
    get width(): number {
        return this.layer.width;
    }
    get isTyping(): boolean {
        return this.typed < 1;
    }
    get isClosed(): boolean {
        return this.closeStep >= SLIDE_STEPS;
    }
    private paint(lines: string[], color: string): void {
        const { ctx, width } = this.layer;
        const { height } = this;
        const { ink } = PixelRamps;
        ctx.fillStyle = "rgba(5, 6, 8, 0.78)";
        ctx.fillRect(BAR_WIDTH, 0, width - BAR_WIDTH - CELL, height);
        ctx.fillRect(width - CELL, CELL, CELL, height - 2 * CELL);
        ctx.fillStyle = ink[0];
        ctx.fillRect(0, 0, BAR_WIDTH, height);
        ctx.fillStyle = color;
        ctx.fillRect(0, CELL, BAR_WIDTH - 1, height - 2 * CELL);
        ctx.font = FONT;
        ctx.textBaseline = "middle";
        lines.forEach((line, index) => ctx.fillText(line, PADDING_LEFT, PADDING_Y + index * LINE_HEIGHT + LINE_HEIGHT / 2 + 1));
        this.layer.commit();
    }
    update(now: number, wallTime: number, targetY: number, closing: boolean): void {
        this.typed = getTypingProgress(this.message, wallTime);
        this.y ??= targetY;
        if (this.lastStep === undefined || now - this.lastStep >= STEP_INTERVAL) {
            this.lastStep = now;
            this.slideStep = Math.min(SLIDE_STEPS, this.slideStep + 1);
            this.y = stepTowards(this.y, targetY);
            if (closing) {
                this.closeStep++;
            }
            const x = -SLIDE_DISTANCE * (1 - this.slideStep / SLIDE_STEPS);
            const position = this.object.getPosition();
            if (position.x !== x || position.y !== this.y) {
                this.object.setPosition(x, this.y);
            }
        }
        const { width } = this.layer;
        const typedWidth = this.isTyping ? BAR_WIDTH + TYPING_CELL * Math.ceil((this.typed * width) / TYPING_CELL) : width;
        this.layer.setRevealedWidth(typedWidth * (1 - this.closeStep / SLIDE_STEPS));
    }
    /** Skips the way there, for the first row after a rebuild and when motion is off. */
    settle(y: number): void {
        this.y = y;
        this.slideStep = SLIDE_STEPS;
        this.object.setPosition(0, y);
    }
    dispose(): void {
        this.layer.dispose();
    }
}
