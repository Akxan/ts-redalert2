import * as THREE from "three";
/** Luminance that still gives 4.5:1 on the dark HUD panels. */
const MIN_LUMINANCE = 0.2;
const cache = new Map<string, string>();
/** Player colours can be very dark. Lightens a CSS colour just enough to be read on a dark panel. */
export function toReadableColor(style: string): string {
    let readable = cache.get(style);
    if (!readable) {
        const color = new THREE.Color(style);
        const luminance = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
        if (luminance < MIN_LUMINANCE) {
            color.lerp(new THREE.Color(1, 1, 1), (MIN_LUMINANCE - luminance) / (1 - luminance));
        }
        readable = "#" + color.getHexString();
        cache.set(style, readable);
    }
    return readable;
}
