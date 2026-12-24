export interface Size {
    width: number;
    height: number;
}
/** The interface may become that much smaller or larger than the system asks for. */
const SMALLEST = 0.8, LARGEST = 1.34;
/** The room that the interface needs, in game pixels. */
const LEAST: Size = { width: 1200, height: 660 };
/** Browsers do not report the ratio of an odd zoom level exactly. */
const TOLERANCE = 0.01;
/**
 * The size on the page of a game pixel that covers whole pixels of the screen. Windows enlarges all pages by 125 or 150 %, and
 * then a game pixel would be one and a quarter pixels wide: letters and pixel art are blurred, and the graphics card paints up
 * to two and a half times as much as the screen can show.
 * @param window In pixels of the page
 * @returns 1 if it is right already, or if the interface would become too small or too large
 */
export function findWholeScale(devicePixelRatio: number, { width, height }: Size): number {
    if (!(devicePixelRatio > 1) || Math.abs(devicePixelRatio - Math.round(devicePixelRatio)) < TOLERANCE) {
        return 1;
    }
    const smaller = Math.floor(devicePixelRatio) / devicePixelRatio, larger = Math.ceil(devicePixelRatio) / devicePixelRatio;
    if (smaller > SMALLEST - TOLERANCE) {
        return smaller;
    }
    return larger < LARGEST && width / larger >= LEAST.width && height / larger >= LEAST.height ? larger : 1;
}
/** The size of the window in game pixels. */
export function measureInGamePixels({ width, height }: Size, scale: number): Size {
    // Divided and multiplied again, 1920 may have become a little less.
    return { width: Math.floor(width / scale + TOLERANCE), height: Math.floor(height / scale + TOLERANCE) };
}
/** How far something has to move so that its edge lies between two pixels of the screen. */
export function findAlignment(edge: number, devicePixelRatio: number): number {
    return Math.round(edge * devicePixelRatio) / devicePixelRatio - edge;
}
/**
 * Calls back when the page is enlarged differently, for example on another screen.
 * @returns Ends it
 */
export function watchPixelRatio(page: Window, callback: () => void): () => void {
    let query: MediaQueryList | undefined;
    const watch = (): void => {
        // A query knows one ratio only.
        query = page.matchMedia?.(`(resolution: ${page.devicePixelRatio}dppx)`);
        query?.addEventListener?.('change', handleChange, { once: true });
    };
    const handleChange = (): void => {
        watch();
        callback();
    };
    watch();
    return () => query?.removeEventListener?.('change', handleChange);
}
