/** Colours are 32 bit numbers as a canvas keeps them: opacity, blue, green and red from the highest byte down. */
export type Color = number;
/** `#rrggbb`, two more digits for an opacity that is not full. */
export function color(hex: string): Color {
    const value = parseInt(hex.slice(1, 7), 16), opacity = hex.length > 7 ? parseInt(hex.slice(7), 16) : 255;
    return ((opacity << 24) | ((value & 0xff) << 16) | (value & 0xff00) | (value >> 16)) >>> 0;
}
export function ramp(...hexes: string[]): Uint32Array {
    return Uint32Array.from(hexes, color);
}
/** @param share 0..256 of the upper colour */
export function blend(under: Color, over: Color, share: number): Color {
    const rest = 256 - share;
    const redBlue = (((over & 0xff00ff) * share + (under & 0xff00ff) * rest) >>> 8) & 0xff00ff;
    const green = (((over & 0xff00) * share + (under & 0xff00) * rest) >>> 8) & 0xff00;
    const opacity = under >>> 24;
    return ((Math.min(255, opacity + (((255 - opacity) * share) >> 8)) << 24) | redBlue | green) >>> 0;
}
/** `count` even steps through the given colours. */
export function gradient(count: number, ...hexes: string[]): Uint32Array {
    const anchors = ramp(...hexes);
    return Uint32Array.from({ length: count }, (_, i) => {
        const at = (i / Math.max(1, count - 1)) * (anchors.length - 1), first = Math.min(anchors.length - 2, Math.floor(at));
        return anchors.length < 2 ? anchors[0] : blend(anchors[first], anchors[first + 1], Math.round((at - first) * 256));
    });
}
