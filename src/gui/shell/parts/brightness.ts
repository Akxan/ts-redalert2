/** Three numbers of a colour like `#f5b548`, undefined for any other way to write one. */
export function toRgb(colour: string): [number, number, number] | undefined {
    const parts = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(colour);
    return parts ? [1, 2, 3].map((i) => parseInt(parts[i], 16)) as [number, number, number] : undefined;
}
/** How bright a colour is to the eye, 0 to 1. */
export function brightness(colour: string): number {
    const [r, g, b] = toRgb(colour) ?? [255, 255, 255];
    return (r * 0.3 + g * 0.59 + b * 0.11) / 255;
}
/** The colour of a player as letters on a dark plate: mixed with white until it can be read. */
export function readableColour(colour: string): string {
    const own = toRgb(colour);
    for (let share = 0; own && share < 1; share += 0.1) {
        const mixed = `#${own.map((value) => Math.round(value + (255 - value) * share).toString(16).padStart(2, '0')).join('')}`;
        if (brightness(mixed) >= 0.6) {
            return mixed;
        }
    }
    return own ? '#ffffff' : colour;
}
