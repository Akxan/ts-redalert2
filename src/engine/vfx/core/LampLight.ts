import type { SpriteBatch } from "./SpriteBatch";
/** Takes the lamps of a picture, as `Lamps` of the 3D view does. */
export interface LampSink {
    /**
     * @param reach How far the light gets, world units
     * @param color 0xRRGGBB
     * @param strength 1 = bright lamp
     */
    add(x: number, y: number, z: number, reach: number, color: number, strength: number): void;
}
/**
 * Batches of flat pools of light on the ground. The classic view draws them. The 3D view makes a lamp of each of them,
 * which lights up everything around it and not the ground alone.
 */
export type LampBatches = Set<Pick<SpriteBatch, "light">>;
/** World units that a lamp reaches for every pixel of the width of its pool. */
export const LAMP_REACH = 2.6;
/** The lamp hangs above the ground by this share of its reach. */
export const LAMP_HEIGHT = 0.28;
/** Tone of a ramp that light has: the brightest ones are almost white in all of them. */
export const LAMP_TONE = 6;
