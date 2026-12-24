/** Part of the groove that lies left of the thumb, 0 to 1. The style sheet takes it as --fc-fill. */
export function getSliderFill(value: string | number, min: string | number = 0, max: string | number = 100): number {
    const low = Number(min);
    const span = Number(max) - low;
    return span > 0 ? Math.max(0, Math.min(1, (Number(value) - low) / span)) : 0;
}
