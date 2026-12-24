import { Reaction, type RunningReaction } from "../HitState";
/** What a soldier does with his body. */
export enum Pose {
    /** Whatever the match lets him do. */
    Own = 0,
    /** On his way to the ground, the first half of it is a crouch. */
    Down = 1,
    Lie = 2,
    Up = 3,
    Crawl = 4,
    Walk = 5,
    FallBack = 6,
    FallForward = 7,
    /** Throws his arms up. */
    Arms = 8
}
/** How somebody is shown at a moment, for every way of drawing him. His place in the match stays what it is. */
export interface Posture {
    readonly pose: Pose;
    /** 0 to 1, how far the movement of the pose has come. */
    readonly progress: number;
    /** Degrees he faces, left out if it is up to the match. */
    readonly heading?: number;
    /** World units beside his place, along the push of the hit, and above the ground. */
    readonly way: number;
    readonly rise: number;
}
export interface Bearing {
    /** Walks or fires, so he has no time to lie around. */
    readonly isBusy: boolean;
    /** Cannot crouch or lie down. */
    readonly isAnimal: boolean;
    /** Degrees that he faces in the match. */
    readonly direction: number;
}
const DEGREES = 180 / Math.PI;
const GOING_DOWN = 0.24;
export const GETTING_UP = 0.4;
/** Share of the time for which somebody who burns rolls on the ground. */
export const BURNING_LYING = 0.45;
const STEPS_PER_SECOND = 2.6;
/** World units per second on the way back to his place. */
const RETURN_SPEED = 170;
/** A hit of force 1 throws somebody as far and as high as this. */
const THROW_WAY = 105;
const THROW_RISE = 120;
const STAGGER_WAY = 34;
const FLIGHT_SECONDS = [0.24, 0.24] as const;
/** Share of the pictures of a fall after which he lies. */
const FALLEN = 0.8;
/** World units, one pixel on the screen. */
const TREMBLE = 6;
/** How long a reaction takes. */
export function getSeconds(kind: Reaction, force: number, { isBusy }: Bearing): number {
    switch (kind) {
        case Reaction.None:
            return 0;
        case Reaction.Duck:
            return isBusy ? 0.6 : 1 + force;
        case Reaction.Flinch:
            return 0.22 + 0.2 * force;
        case Reaction.Cower:
            return 1.4 + 1.4 * force;
        case Reaction.Retch:
            return 1.5;
        case Reaction.Stagger:
            return isBusy ? 0.35 : 0.55 + 0.3 * force;
        case Reaction.Twitch:
            return 0.7 + 0.7 * force;
        case Reaction.Burn:
            return 1.6 + force;
        case Reaction.Fall:
            return isBusy ? getFlight(force) + 0.12 + GETTING_UP : getFlight(force) + 0.5 + 0.7 * force + GETTING_UP + getWay(force) / RETURN_SPEED;
    }
}
/** What a reaction looks like at a moment. */
export function getPosture(reaction: RunningReaction, now: number, bearing: Bearing): Posture {
    const { kind, dirX, dirZ, force, seconds, born, seed } = reaction;
    const time = now - born;
    const left = seconds - time;
    const { isBusy, isAnimal, direction } = bearing;
    // Looks at whoever has hit him.
    const towards = dirX || dirZ ? Math.atan2(dirX, dirZ) * DEGREES : direction;
    switch (kind) {
        case Reaction.Duck:
        case Reaction.Cower: {
            const way = kind === Reaction.Cower && Math.floor(time * 15) % 3 === 0 ? TREMBLE : 0;
            if (isAnimal) {
                return hop(time, seconds, direction + (seed % 2 ? 90 : -90));
            }
            return isBusy ? pose(Pose.Crawl, (time * STEPS_PER_SECOND) % 1) : time < GOING_DOWN ? pose(Pose.Down, time / GOING_DOWN)
                : left < GETTING_UP ? pose(Pose.Up, 1 - left / GETTING_UP) : pose(Pose.Lie, 0, undefined, way);
        }
        case Reaction.Flinch:
            return isAnimal ? hop(time, seconds, direction + (seed % 2 ? 45 : -45))
                : pose(time < seconds * 0.6 ? Pose.Down : Pose.Own, 0, time < seconds * 0.75 ? direction + (seed % 2 ? 45 : -45) : undefined);
        case Reaction.Retch: {
            const heaves = Math.floor(time * 2.6) % 2 === 0;
            return pose(isAnimal || isBusy ? Pose.Own : Pose.Down, 0, undefined, 0, heaves ? 0 : -TREMBLE);
        }
        case Reaction.Stagger: {
            const share = time / seconds;
            const way = isBusy ? 0 : STAGGER_WAY * (0.4 + force) * (share < 0.35 ? share / 0.35 : (1 - share) / 0.65);
            return pose(Pose.Walk, (time * STEPS_PER_SECOND * 1.5) % 1, towards, way);
        }
        case Reaction.Twitch: {
            const beat = Math.floor(time * 17);
            const pick = Math.imul(beat + 1, seed | 1) >>> 28;
            return pose([Pose.Arms, Pose.Down, Pose.Own, Pose.Walk][pick & 3], (pick & 7) / 8, direction + ((pick % 3) - 1) * 45,
                (pick & 1) * TREMBLE, (pick & 2) * TREMBLE * 0.5);
        }
        case Reaction.Burn:
            return !isBusy && !isAnimal && left < seconds * BURNING_LYING
                // Rolls on the ground until the fire is out.
                ? pose(left < GETTING_UP ? Pose.Up : Pose.Lie, left < GETTING_UP ? 1 - left / GETTING_UP : 0, Math.floor(time * 11) * 45 + seed,
                    Math.sin(time * 9) * 14)
                : pose(Math.floor(time * 7) % 3 ? Pose.Walk : Pose.Arms, (time * STEPS_PER_SECOND * 1.6) % 1, direction + Math.floor(time * 5) * 90,
                    Math.sin(time * 6) * 9);
        case Reaction.Fall:
            return fall(getFall(reaction, now, bearing), force, seed, towards, bearing);
        default:
            return pose(Pose.Own, 0);
    }
}
/** What somebody does who was thrown over, one after the other. */
export enum FallStage {
    Flight = 0,
    Lying = 1,
    Rising = 2,
    /** He goes back to his place. */
    Returning = 3
}
/** @returns The stage, the share of it that has passed, and the seconds since it has begun */
export function getFall({ born, force, seconds }: RunningReaction, now: number, { isBusy }: Bearing): { readonly stage: FallStage; readonly share: number; readonly time: number } {
    const time = now - born, flight = getFlight(force), back = isBusy ? 0 : getWay(force) / RETURN_SPEED, rising = seconds - back - GETTING_UP;
    const [stage, begin, end] = time < flight ? [FallStage.Flight, 0, flight] : time < rising ? [FallStage.Lying, flight, rising]
        : time < seconds - back ? [FallStage.Rising, rising, seconds - back] : [FallStage.Returning, seconds - back, seconds];
    return { stage, share: end > begin ? Math.min(1, (time - begin) / (end - begin)) : 1, time: time - begin };
}
/** Thrown away, lies there, gets up and goes back to his place. */
function fall({ stage, share, time }: ReturnType<typeof getFall>, force: number, seed: number, towards: number, { isBusy, isAnimal }: Bearing): Posture {
    const far = getWay(force) * (isBusy ? 0.35 : 1);
    const falling = seed % 3 ? Pose.FallBack : Pose.FallForward;
    switch (stage) {
        case FallStage.Flight:
            return pose(falling, share * FALLEN * 0.7, towards, far * share, 4 * share * (1 - share) * THROW_RISE * force * force);
        case FallStage.Lying:
            return pose(falling, Math.min(FALLEN, FALLEN * 0.7 + time * 2), towards, far);
        case FallStage.Rising: {
            const way = far * (isBusy ? 1 - share : 1);
            return isAnimal ? pose(falling, FALLEN * (1 - share), towards, way) : pose(Pose.Up, share, towards, way);
        }
        case FallStage.Returning:
            return pose(Pose.Walk, (time * STEPS_PER_SECOND) % 1, towards, far * (1 - share));
    }
}
function hop(time: number, seconds: number, heading: number): Posture {
    const share = Math.min(1, time / Math.min(0.35, seconds));
    return pose(Pose.Own, 0, heading, 0, 4 * share * (1 - share) * 26);
}
function pose(kind: Pose, progress: number, heading?: number, way: number = 0, rise: number = 0): Posture {
    return { pose: kind, progress, heading, way, rise };
}
function getFlight(force: number): number {
    return FLIGHT_SECONDS[0] + FLIGHT_SECONDS[1] * force;
}
function getWay(force: number): number {
    return THROW_WAY * force;
}
const LIMPING = 45;
const BENT = 30;
/**
 * How somebody who is badly hurt walks and stands, undefined if nothing shows.
 * @param health Percent
 * @param phase Tells apart those who stand next to each other
 */
export function getLimp(health: number, time: number, phase: number, isMoving: boolean, isBusy: boolean): Posture | undefined {
    if (health <= 0 || health >= LIMPING) {
        return undefined;
    }
    if (isMoving) {
        // Every other step gives way.
        return Math.floor(time * 5 + phase) % 2 ? pose(Pose.Own, 0, undefined, 0, -TREMBLE) : undefined;
    }
    return !isBusy && health < BENT && (time + phase) % 5 < 3.4 ? pose(Pose.Down, 0, undefined, 0, 0) : undefined;
}
