/** Milliseconds from which on a finger does something else than a click. */
const LONG_PRESS = 300;
interface SlotClick {
    button: number;
    altKey: boolean;
    isTouch: boolean;
    touchDuration?: number;
}
export function isLongPress({ isTouch, button, touchDuration }: SlotClick): boolean {
    return isTouch && button === 0 && (touchDuration ?? 0) > LONG_PRESS;
}
/** Alt and a click on the icon of a unit, or a finger that stays on it, begin and end its repetition. */
export function isRepeatClick(click: SlotClick): boolean {
    return click.button === 0 && (click.altKey || isLongPress(click));
}
