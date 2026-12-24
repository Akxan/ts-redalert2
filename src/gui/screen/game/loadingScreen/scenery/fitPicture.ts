import type { Scene } from './Scene';
/** A window with fewer rows gets smaller letters. */
const LOW = 440;
/** How a window looks at a picture. Everything but `pixel` in pixels of the picture. */
export interface PictureFit {
    /** Screen pixels per pixel of the picture: a whole number, so that all of them are equally large. */
    pixel: number;
    x: number;
    y: number;
    width: number;
    height: number;
    /** Rows at the bottom of the window that belong to the gauge and the tip. */
    foot: number;
    /** Rows above them on which crest and name stand. */
    title: number;
}
export const isLow = ({ height }: PictureFit): boolean => height < LOW;
/** Columns at both sides that only show up while the planes move. */
export const MARGIN = 16;
/** Rows of the gauge. */
export const GAUGE_HEIGHT = 36;
const TITLE_HEIGHT = 58, LOW_TITLE_HEIGHT = 42;
/** Rows of the gauge behind which the picture still goes on. */
const BEHIND = 10;
/**
 * The picture fills the window down to the gauge. What has to go goes at the sides first, then the sky down to `top`;
 * the row `floor` stands right above the name if possible.
 * @param text Screen pixels below the gauge
 * @param cover Screen pixels above the gauge that a room of players takes
 */
export function fitPicture({ group, heart, top, whole, floor }: Pick<Scene, 'group' | 'heart' | 'top' | 'whole' | 'floor'>, [across, down]: readonly number[], screenWidth: number, screenHeight: number, text = 0, cover = 0): PictureFit {
    const narrow = heart[1] - heart[0], covers = (size: number): boolean => size * (across - MARGIN * 2) >= screenWidth && size * (down + GAUGE_HEIGHT - BEHIND) >= screenHeight - text;
    let pixel = 1;
    while (!covers(pixel)) {
        pixel++;
    }
    const width = Math.ceil(screenWidth / pixel), height = Math.ceil(screenHeight / pixel), foot = Math.ceil(text / pixel) + GAUGE_HEIGHT, title = height < LOW ? LOW_TITLE_HEIGHT : TITLE_HEIGHT;
    const share = Math.max(0, Math.min(1, (width - narrow) / (group[1] - group[0] - narrow)));
    const middle = (heart[0] + heart[1]) / 2 * (1 - share) + (group[0] + group[1]) / 2 * share;
    const x = Math.max(MARGIN, Math.min(across - MARGIN - width, Math.round(middle - width / 2)));
    const last = Math.min(top, down - height + foot - BEHIND);
    let y = Math.max(0, Math.min(last, floor - height + foot + Math.max(title, Math.ceil(cover / pixel))));
    if (whole && y > whole[0] && y < whole[1]) {
        y = whole[1] <= last && whole[1] - y < y - whole[0] ? whole[1] : whole[0];
    }
    return { pixel, x, y, width, height, foot, title };
}
