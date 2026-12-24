import { combine, type Turn, turnAround } from './pose';
/** How a stone gets to the place where it stays lying. Times in seconds on the clock of the match. */
export interface Trip {
    /** Where it broke off. */
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly start: number;
    readonly seconds: number;
    /** Height of the first jump after it has hit the ground, and how many there are. */
    readonly hop: number;
    readonly hops: number;
    /** Unit vector of the way along the ground, and radians that it turns while it rolls there. */
    readonly wayX: number;
    readonly wayZ: number;
    readonly angle: number;
    /** World units by which its way swings to one side and then to the other while it rolls. Nothing for what falls or slides. */
    readonly veer?: number;
    /** Height of the arc in which an explosion throws it, 0 if it only falls. */
    readonly arc: number;
    /** Nobody has seen it before: it grows out of the dust. */
    readonly emerges: boolean;
    /** It has hit the ground already. */
    hasHit: boolean;
}
/** Share of the time in which it falls, and of the way that it has done until then. After that it rolls to rest. */
export const FALLING = 0.36;
const FALLEN_WAY = 0.3;
/** It comes out of the falling rock within this share of its time. */
const EMERGING = 0.12;
/** Where a stone is at the moment. */
export interface Tumbling {
    x: number;
    y: number;
    z: number;
    readonly turn: Turn;
    /** Share of its size, see `emerges`. */
    size: number;
}
const roll: Turn = [0, 0, 0, 1];
/**
 * @param share Of its time 0..1
 * @param rest Its place at last, `y` above the ground there
 * @param groundAt Height of the ground under a place
 */
export function tumble(trip: Trip, share: number, rest: { readonly x: number; readonly lift: number; readonly z: number; readonly turn: Readonly<Turn> }, groundAt: (x: number, z: number) => number, target: Tumbling): void {
    const isFalling = share < FALLING, phase = isFalling ? share / FALLING : (share - FALLING) / (1 - FALLING);
    // It leaves slowly, and what rolls comes to rest all by itself.
    const way = isFalling ? FALLEN_WAY * phase * Math.sqrt(phase) : FALLEN_WAY + (1 - FALLEN_WAY) * (1 - (1 - phase) * (1 - phase));
    target.x = trip.x + (rest.x - trip.x) * way;
    target.z = trip.z + (rest.z - trip.z) * way;
    if (trip.veer && !isFalling) {
        // Every edge that hits the ground sends it another way.
        const rolled = (way - FALLEN_WAY) / (1 - FALLEN_WAY), aside = trip.veer * Math.sin(Math.PI * rolled) * (0.55 + 0.75 * Math.cos(Math.PI * 1.7 * rolled));
        target.x -= trip.wayZ * aside;
        target.z += trip.wayX * aside;
    }
    const floor = groundAt(target.x, target.z) + rest.lift;
    if (isFalling) {
        target.y = trip.y + (floor - trip.y) * phase * phase + trip.arc * 4 * phase * (1 - phase);
    }
    else {
        const jump = 1 - phase;
        target.y = floor + trip.hop * Math.abs(Math.sin(Math.PI * trip.hops * phase)) * jump * jump;
    }
    turnAround(trip.wayZ, 0, -trip.wayX, -trip.angle * (1 - way), roll);
    combine(roll, rest.turn, target.turn);
    target.size = trip.emerges ? Math.min(1, share / EMERGING) : 1;
}
