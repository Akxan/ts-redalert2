import { getGlyphAdvance, getPixelFontHeight, measurePixelText } from "@/engine/gfx/pixel/PixelFont";
import { drawRollingGlyph, type RectPainter } from "@/engine/gfx/pixel/PixelPainter";
const WHEEL_GAP = 2;
/** Steps a wheel takes from one digit to the next. */
export const WHEEL_STEPS = 4;
export function countDigits(value: number): number {
    let digits = 1;
    for (let rest = Math.floor(value / 10); rest > 0; rest = Math.floor(rest / 10)) {
        digits++;
    }
    return digits;
}
/** Position of one wheel of a mechanical counter: 7.25 shows a 7 that has made a quarter of the way to the 8. */
export function readWheel(value: number, position: number): number {
    const whole = Math.floor(value);
    const unit = 10 ** position;
    const turning = whole % unit === unit - 1;
    return (Math.floor(whole / unit) % 10) + (turning ? value - whole : 0);
}
/** Same picture, same number: lets the caller skip a redraw. */
export function quantizeCounter(value: number): number {
    return Math.floor(value * WHEEL_STEPS) / WHEEL_STEPS;
}
export function measureCounter(value: number): number {
    return measurePixelText("counter", "0".repeat(countDigits(Math.ceil(value))));
}
/** Draws the amount on rolling wheels, `x` is the left edge. */
export function drawCounter(ctx: RectPainter, value: number, x: number, y: number, shades: readonly string[]): void {
    const wheels = countDigits(Math.ceil(value));
    const shownDigits = countDigits(value);
    const advance = getGlyphAdvance("counter", "0");
    const travel = getPixelFontHeight("counter") + WHEEL_GAP;
    for (let position = 0; position < wheels; position++) {
        const wheel = readWheel(value, position);
        const digit = Math.floor(wheel);
        const offset = Math.round((wheel - digit) * travel);
        const left = x + (wheels - 1 - position) * advance;
        if (position < shownDigits) {
            drawRollingGlyph(ctx, "counter", String(digit), left, y, 1, -offset, shades);
        }
        if (offset) {
            drawRollingGlyph(ctx, "counter", String((digit + 1) % 10), left, y, 1, travel - offset, shades);
        }
    }
}
