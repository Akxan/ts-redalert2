/** Radians from the vertical at which a falling body touches the ground. */
export const FLAT = 1.35;
/** From this tilt on nobody gets up any more. */
export const TILTED = 0.1;
/** How fast a man tips over, from the length of the pendulum he is. */
const TOPPLING = 17;
/** Share of the time that passes for a figure of real size, compared to the pictures. */
const REAL_TIME = 0.65;
/** Somebody who falls over like a pendulum that stands on its end. */
export interface Tipping {
    /** Radians from the vertical. */
    tilt: number;
    /** Radians per second. */
    tipping: number;
}
export function tipOver(body: Tipping, dt: number, isReal: boolean): void {
    const time = isReal ? dt * REAL_TIME : dt;
    body.tipping += TOPPLING * Math.sin(body.tilt) * time;
    body.tilt = Math.min(FLAT, body.tilt + body.tipping * time);
}
