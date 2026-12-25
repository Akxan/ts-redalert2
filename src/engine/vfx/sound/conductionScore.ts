import { Coords } from "@/game/Coords";
import { Liquid, type ConductionEvent, type ConductionStep } from "@/game/event/ConductionEvent";
import { getFlicker, STEP_SECONDS } from "../core/currentPace";
import type { VfxRandom } from "../core/VfxRandom";
import type { Place } from "../core/VfxSignals";
import type { SingleName } from "./levels";
/** Damage of a shot that sounds as loud as in `levels`, that of a Tesla coil. */
const COIL = 200;
/** How much louder a stronger shot is: the bolt of a trooper has a quarter of that damage and is 3.6 dB softer. */
const BY_POWER = 0.3;
const SOFTEST = 0.5;
const LOUDEST = 1.35;
/** A weaker shot, or one into a pond of fewer cells, throws up no fountain. */
const STRONG = 100;
const POND = 6;
/** Its recording is already that of a weak shot, so it does not have to get as much softer. */
const DIP = 1.4;
/** Cells of open water from which on it hums as loud as it can. */
const LAKE = 30;
/** Steps from which on one can follow an arc on its way. */
const FAR = 3;
/** Cells between two places at which the current is heard. */
const APART = 2;
/** Lightning on wet ground, compared to the shot of a coil of the same damage. */
const FROM_THE_SKY = 1.25;
/** One sound of a current. */
export interface Cue extends Place {
    name: SingleName;
    /** Seconds after the hit, in the time of the match. */
    at: number;
    /** 1 = as in `levels` */
    loudness: number;
    /** Where it runs to, and the seconds until it gets there. */
    to?: Place;
    seconds?: number;
    /** The player knows of it even if the place lies under the shroud. */
    isKnown?: boolean;
}
/** How much of a current is heard. */
export interface Detail {
    /** Arcs that one can follow on their way outwards. */
    runs: number;
    /** Places at which it is heard to arrive. */
    ends: number;
    /** Ships, vehicles and people that it runs into. */
    victims: number;
    /** Hum, steam, the last sparks and what falls back into the water. */
    hasTail: boolean;
    /** Lightning throws up the whole lake, instead of going in like a shot. */
    isGrand?: boolean;
}
/**
 * Everything that is heard of a shot that has gone into water or wet ground, from its blow to the last drop.
 * @param isOwn Whether something belongs to the player who listens
 */
export function writeScore({ source, position, power, path, hurt }: ConductionEvent, { runs, ends, victims, hasTail, isGrand }: Detail, random: VfxRandom, isOwn: (object: any) => boolean): Cue[] {
    const cues: Cue[] = [];
    const { x, y, z } = position;
    const strength = Math.min(LOUDEST, Math.max(SOFTEST, Math.pow(power / COIL, BY_POWER)));
    const flicker = getFlicker(power);
    const water = path.filter(({ liquid }) => liquid === Liquid.Water).length;
    const isDeep = path[0].liquid === Liquid.Water;
    const isWeak = power < STRONG || water < POND;
    const add = (name: SingleName, place: Place, at: number, loudness: number, more?: Partial<Cue>) =>
        void cues.push({ name, x: place.x, y: place.y, z: place.z, at, loudness, ...more });
    // Who fired knows that he did.
    const blow = { isKnown: isOwn(source) };
    if (!isDeep) {
        add("voltSnap", position, 0, source ? strength : strength * FROM_THE_SKY, blow);
    }
    else if (isGrand) {
        add("voltStroke", position, 0, 1, blow);
    }
    else {
        add(isWeak ? "voltDip" : "voltPlunge", position, 0, isWeak ? Math.min(1.2, strength * DIP) : strength, blow);
    }
    const arrive = (step: ConductionStep) =>
        add(step.liquid === Liquid.Water ? "voltDash" : "voltHop", toPlace(step), step.steps * STEP_SECONDS, strength * Math.pow(step.share / path[0].share, 0.3));
    // It ends at many places, but one hears it at some of them only.
    const rim = pickRim(path, isDeep ? Math.max(runs, ends) : Math.ceil((runs + ends) / 2), random);
    rim.forEach((step, i) => {
        const place = toPlace(step), seconds = step.steps * STEP_SECONDS;
        if (isDeep && i < runs) {
            add(step.steps >= FAR ? "voltRun" : "voltDash", position, STEP_SECONDS * (i + 1), strength * (i ? 0.75 : 1), { to: place, seconds });
        }
        if (isDeep && i < ends && step.steps > 1) {
            arrive(step);
        }
        if (hasTail && i < 2) {
            add("voltTick", place, seconds + flicker + random.range(0, 0.12), isDeep ? strength : strength * 0.75);
        }
    });
    if (!isDeep) {
        // From puddle to puddle: every leap on the way there.
        const leaps = new Set<ConductionStep>();
        rim.forEach((end) => {
            for (let step = end; step.from >= 0; step = path[step.from]) {
                leaps.add(step);
            }
        });
        [...leaps].slice(0, runs + ends).forEach(arrive);
    }
    for (const { obj, step } of [...hurt].sort((a, b) => b.damage - a.damage).slice(0, victims)) {
        const victim: any = obj, isBody = victim.isInfantry() || victim.rules.organic;
        add(isBody ? "voltDash" : "voltHull", victim.position.worldPosition, path[step].steps * STEP_SECONDS, strength * (isBody ? 0.8 : 1), { isKnown: isOwn(victim) });
    }
    if (hasTail && isDeep) {
        add("voltHum", { x, y, z }, STEP_SECONDS, strength * Math.pow(Math.min(1, water / LAKE), 0.4));
        // All of that is in the recording of the stroke already.
        if (!isGrand) {
            add("voltSteam", { x, y, z }, 0.05, strength);
            add("voltDrip", { x, y, z }, random.range(0.45, 0.75), strength);
        }
    }
    else if (hasTail) {
        add("voltSizzle", { x, y, z }, 0.04, strength);
        add("voltPatter", { x, y, z }, random.range(0.16, 0.28), strength);
    }
    return cues;
}
/** Some of the cells at which the current ends, far apart from each other. */
function pickRim(path: readonly ConductionStep[], count: number, random: VfxRandom): ConductionStep[] {
    const nearest = Math.max(1, path[path.length - 1].steps - 1);
    const choice = path.filter(({ steps }) => steps >= nearest);
    const picked: ConductionStep[] = [];
    if (count > 0 && choice.length) {
        picked.push(random.pick(choice));
    }
    while (picked.length > 0 && picked.length < count) {
        let best: ConductionStep | undefined, farthest = APART;
        for (const step of choice) {
            const way = Math.min(...picked.map(({ tile }) => Math.hypot(tile.rx - step.tile.rx, tile.ry - step.tile.ry)));
            if (way >= farthest) {
                farthest = way;
                best = step;
            }
        }
        if (!best) {
            break;
        }
        picked.push(best);
    }
    return picked;
}
function toPlace({ tile: { rx, ry, z } }: ConductionStep): Place {
    return Coords.tile3dToWorld(rx + 0.5, ry + 0.5, z);
}
