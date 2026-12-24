/** Page pixels per pixel of the map: 2 up to 1200 lines, 3 at 1440, 5 at 2160, and always a whole number of pixels of the screen. */
export function mapPixel(height: number, ratio = 1): number {
    const wanted = Math.max(2, Math.round(height / 480));
    return Math.max(1, Math.round(wanted * ratio)) / ratio;
}
