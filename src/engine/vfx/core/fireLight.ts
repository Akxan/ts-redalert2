/** How much of a lamp that burns is there on average, so many fires overlap their flames. */
export const FIRE_SHINE = 0.42;
/** Change of the light of a fire per second, for what flares up and what goes out. */
const FLARE = 2.4;
const FADE = 0.9;
/**
 * The light of a fire wavers, about 1 on average. It has to do that smoothly: light that jumps from one picture to the
 * next makes dark, burnt ground around it flicker.
 * @param time Seconds
 * @param seed Any number, or all fires waver together
 */
export function waver(time: number, seed: number): number {
    return 1 + 0.07 * Math.sin(time * 5.3 + seed * 2.4) + 0.05 * Math.sin(time * 8.9 + seed * 5.1);
}
/** The light of a fire on its way to what it should be. Nothing goes on or off all at once. */
export function approachLight(light: number, wanted: number, dt: number): number {
    return wanted > light ? Math.min(wanted, light + FLARE * dt) : Math.max(wanted, light - FADE * dt);
}
