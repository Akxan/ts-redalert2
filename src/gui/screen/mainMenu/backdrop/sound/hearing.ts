/** Seconds from the picture to the sound at the horizon. */
const LATEST = 2;
/** What distance takes away at the horizon, in dB. */
const LOST = 8;
/** The air swallows the highs: Hertz above which a sound gets dull, right in front and how fast it falls. */
const BRIGHT = 14000;
const DULLING = 2.2;
/** Nearer than this nothing is lost. */
const FACE_TO_FACE = 0.1;
/** Sounds never come from one ear alone. */
const WIDTH = 0.75;
/** Distances are 0 right in front of the viewer to 1 at the horizon. Sound needs its time: the flash comes first. */
export function getDelay(distance: number): number {
    return LATEST * distance * distance;
}
/** As a factor. */
export function getLoudness(distance: number): number {
    return Math.pow(10, (-LOST * distance) / 20);
}
/** Undefined while nothing is swallowed. */
export function getTone(distance: number): number | undefined {
    return distance > FACE_TO_FACE ? BRIGHT * Math.exp(-DULLING * distance) : undefined;
}
/** @param column -1 left edge to 1 right edge of the picture, more outside of it */
export function getPan(column: number): number {
    return Math.max(-1, Math.min(1, column)) * WIDTH;
}
/** How much of something is heard that is inside, at the edge or far outside of the picture. */
export function getPresence(column: number): number {
    return Math.max(0, Math.min(1, 1.8 - Math.abs(column)));
}
