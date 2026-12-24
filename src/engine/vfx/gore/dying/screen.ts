/** World units along x, and as many back along z, that move something one pixel to the right on the screen. */
export const PIXEL_ASIDE = 256 / 60;
/** World units along x and along z that move something on the ground one pixel down. */
export const PIXEL_NEAR = 256 / 30;
/** Units on the ground to pixels to the right, for x - z, and to pixels down, for x + z. */
export const ASIDE = 1 / (2 * PIXEL_ASIDE);
export const NEAR = 1 / (2 * PIXEL_NEAR);
/** Radians between a lying body and the line that runs straight towards the viewer, on which it would look like one that stands. */
const LEAST_ASIDE = Math.PI / 8;
/** The next direction on the map in which somebody can be seen to lie, as a unit vector. */
export function turnAside(dirX: number, dirZ: number): [number, number] {
    const length = Math.hypot(dirX, dirZ) || 1;
    const right = (dirX - dirZ) / length / Math.SQRT2;
    const down = (dirX + dirZ) / length / Math.SQRT2;
    if (Math.abs(right) >= Math.sin(LEAST_ASIDE)) {
        return [dirX / length, dirZ / length];
    }
    const aside = Math.sin(right < 0 ? -LEAST_ASIDE : LEAST_ASIDE);
    const near = Math.cos(LEAST_ASIDE) * (down < 0 ? -1 : 1);
    return [(near + aside) / Math.SQRT2, (near - aside) / Math.SQRT2];
}
