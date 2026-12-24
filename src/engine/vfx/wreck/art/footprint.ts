import { PIXEL_RISE } from "../../core/SpriteBatch";
const LEVEL = 104.5;
/** World units along x - z and x + z that one pixel covers. */
export const UNITS_ASIDE = 256 / 30;
export const UNITS_DOWN = 256 / 15;
export interface Footprint {
    /** World position of its north corner, the smallest x and z, on the ground. */
    x: number;
    y: number;
    z: number;
    /** Size in world units along x and z. */
    width: number;
    depth: number;
    /** Height of the building in levels of the map. */
    levels: number;
}
/**
 * Finds the place in the world that a pixel of a building image shows: on one of the two front walls
 * or on the roof. The place is exactly behind the pixel, so pieces start where they were seen.
 * @param right, down Pixels from the north corner of the footprint
 */
export function locatePixel(footprint: Footprint, right: number, down: number): { x: number; y: number; z: number } {
    const { width, depth } = footprint;
    const roof = footprint.levels * LEVEL;
    const difference = Math.min(width, Math.max(-depth, right * UNITS_ASIDE));
    const front = Math.min(2 * width - difference, 2 * depth + difference);
    let sum = front;
    let height = (front / UNITS_DOWN - down) * PIXEL_RISE;
    if (height > roof) {
        sum = Math.min(front, Math.max(Math.abs(difference), (down + roof / PIXEL_RISE) * UNITS_DOWN));
        height = (sum / UNITS_DOWN - down) * PIXEL_RISE;
    }
    else if (height < 0) {
        height = 0;
        sum = down * UNITS_DOWN;
    }
    return { x: footprint.x + (sum + difference) / 2, y: footprint.y + height, z: footprint.z + (sum - difference) / 2 };
}
