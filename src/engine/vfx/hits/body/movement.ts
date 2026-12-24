import type { Figure } from "@/engine/view3d/model/Figure";
import { Reaction, type RunningReaction } from "../HitState";
import { BURNING_LYING, FallStage, getFall, GETTING_UP, Pose, type Bearing, type Posture } from "./posture";
/** Somebody else takes part in how a model holds itself. */
export interface BodyLayer {
    /** Changes the pose that the match wants, before the places of all parts are worked out. */
    bend(figure: Figure): void;
    /** Comes after that and gives the pose back as it was. */
    finish(figure: Figure): void;
    /** Puts him as he was seen last, for whoever goes on from there. */
    recall(figure: Figure): void;
}
/** What a model does instead of what the match lets it do. */
export interface Movement {
    /** Name of the movement in the pack of the model, left out if only the direction changes. */
    readonly clip?: string;
    /** How far it has come, 0 to 1. Left out if it goes on by itself. */
    readonly share?: number;
    /** Degrees he faces, left out if it is up to the match. */
    readonly heading?: number;
    /** Radians that he has rolled on the ground, around the line from his feet to his head. */
    readonly roll?: number;
    /** What comes on top of all this. */
    readonly layer?: BodyLayer;
    /** World units that it is away from its place, for animals that the match calls vehicles: nothing else moves them aside. */
    readonly beside?: Readonly<{ x: number; y: number; z: number }>;
}
const RADIANS = Math.PI / 180;
/** Movements of which only the first moments are shown, and how far they go: the arms fly up, a shoulder is thrown back, he winces. */
const FLINCHES = [["Die1", 0.07], ["Die1_2", 0.14], ["Down", 0.32]] as const;
/** Seconds in which a hit runs through the body before it takes a step. */
const BLOW = 0.13;
const STEPS_PER_SECOND = 2.6;
/** Share of the way to the ground at which somebody kneels. */
const KNEELING = 0.4;
/** Share of a death by an explosion at which the body touches the ground, and how much of it follows per second. */
const LANDING = 0.6;
const SETTLING = 0.9;
/** The part of a death by electricity in which the body shakes. */
const SHAKING = { from: 0.08, to: 0.62 };
const PRONE_SECONDS = 2.4;
/**
 * The same as the posture in the pictures of a soldier, for a body with limbs: all of them take part.
 * @returns Undefined if the match says what he does
 */
export function getMovement({ pose, progress, heading }: Posture, reaction: RunningReaction | undefined, now: number, bearing: Bearing): Movement | undefined {
    if (!reaction) {
        // Badly hurt, his legs give way.
        return pose === Pose.Down ? { clip: "Down", share: KNEELING } : undefined;
    }
    const { kind, born, seconds, seed } = reaction, { direction, isAnimal } = bearing, time = now - born, share = Math.min(1, time / seconds);
    switch (kind) {
        case Reaction.Duck:
        case Reaction.Cower:
            return isAnimal ? { heading } : pose === Pose.Crawl ? { clip: "Crawl" } : pose === Pose.Lie ? { clip: "Prone", share: (time / PRONE_SECONDS) % 1 }
                : { clip: pose === Pose.Up ? "Up" : "Down", share: progress };
        case Reaction.Flinch: {
            const [clip, most] = FLINCHES[seed % FLINCHES.length];
            return isAnimal ? { heading } : { clip, share: most * Math.sin(share * Math.PI) };
        }
        case Reaction.Retch:
            return isAnimal ? undefined : { clip: "Down", share: KNEELING + 0.08 * Math.sin(time * 16) };
        case Reaction.Stagger:
            return stagger(time, share, heading!, direction);
        case Reaction.Twitch:
            return isAnimal ? { clip: "Die1", share: 0.2 + 0.1 * Math.sin(time * 45) } : { clip: "Die4", share: SHAKING.from + (SHAKING.to - SHAKING.from) * share };
        case Reaction.Burn:
            return burn(pose, progress, reaction, time, direction);
        case Reaction.Fall:
            return fall(reaction, now, heading!, bearing);
        default:
            return undefined;
    }
}
/** Hit from the front he steps back, from behind he stumbles on, and then he goes back to his place. */
function stagger(time: number, share: number, towards: number, direction: number): Movement {
    const isFromBehind = isBehind(towards, direction), heading = isFromBehind ? towards + 180 : towards;
    if (time < BLOW) {
        return { clip: isFromBehind ? "Die1_3" : "Die1", share: (time / BLOW) * 0.12, heading };
    }
    const steps = (time * STEPS_PER_SECOND * 1.5) % 1, isLeaving = share < 0.4;
    return { clip: "Walk", share: isLeaving === isFromBehind ? steps : 1 - steps, heading };
}
/** Runs about with his arms in the air, then throws himself down and rolls until the fire is out. */
function burn(pose: Pose, progress: number, { seconds, seed }: RunningReaction, time: number, direction: number): Movement {
    if (pose === Pose.Up) {
        return { clip: "Up", share: progress };
    }
    if (pose !== Pose.Lie) {
        return { clip: "Panic", share: (time * 2.3) % 1, heading: direction + 80 * Math.sin(time * 5 + seed) };
    }
    const begin = seconds * (1 - BURNING_LYING), done = Math.min(1, (time - begin) / (seconds - GETTING_UP - begin));
    return { clip: "Prone", share: (time / PRONE_SECONDS) % 1, roll: 2 * Math.PI * (seed % 2 ? 1 : -1) * Math.sin(done * Math.PI) ** 2 };
}
/** Thrown over backwards, or head first if it came from behind. */
function fall(reaction: RunningReaction, now: number, towards: number, bearing: Bearing): Movement {
    const { stage, share, time } = getFall(reaction, now, bearing), isFromBehind = isBehind(towards, bearing.direction);
    const heading = isFromBehind ? towards + 180 : towards, clip = isFromBehind && !bearing.isAnimal ? "Die2_2" : "Die2";
    switch (stage) {
        case FallStage.Flight:
            return { clip, share: share * LANDING, heading };
        case FallStage.Lying:
            return { clip, share: Math.min(1, LANDING + time * SETTLING), heading };
        case FallStage.Rising:
            return bearing.isAnimal ? { clip: "Die1", share: 1 - share, heading } : { clip: "Up", share, heading };
        case FallStage.Returning:
            return { clip: "Walk", share: (time * STEPS_PER_SECOND) % 1, heading: towards };
    }
}
/** @param towards Direction to whoever has hit him */
function isBehind(towards: number, direction: number): boolean {
    return Math.cos((towards - direction) * RADIANS) < 0;
}
