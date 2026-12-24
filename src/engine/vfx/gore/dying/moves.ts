import { SequenceType } from "@/game/art/SequenceType";
import type { DeathFx } from "./DeathFx";
import { FLAT } from "../tipping";
import { Gesture, Lay, LIMP } from "./postures";
import type { Victim } from "./Victim";
/** Yields the seconds until it goes on, 0 = with the next frame, and gets the seconds since the last one. */
export type Death = Generator<number, void, number>;
export type DeathScript = (victim: Victim, fx: DeathFx) => Death;
const STEP_SECONDS = 0.09;
const WALK_FRAMES = 6;
const LIMP_SECONDS = 0.1;
/** Radians per second with which somebody falls over from his knees. */
const SINKING = 1.2;
/** Radians. */
const ASTRAY = 0.5;
/** Waits until he lies still. */
export function* settle(victim: Victim): Death {
    while (victim.isAirborne || victim.speed > 0) {
        yield 0;
    }
}
/** Waits until his figure is on the ground, which takes as long as in life. Pictures of a fall are over with the last one. */
export function* comeDown(victim: Victim): Death {
    while (victim.isFalling) {
        yield 0;
    }
}
/**
 * Goes on in a direction, forwards, backwards or aside, while he looks where he looked.
 * @param gestures What his arms do meanwhile, one after the other
 */
export function* stagger(victim: Victim, dirX: number, dirZ: number, speed: number, seconds: number,
    gestures: readonly Gesture[] = [Gesture.None]): Death {
    const from = victim.random.int(0, WALK_FRAMES - 1);
    const steps = Math.max(1, Math.round(seconds / STEP_SECONDS));
    for (let i = 0; i < steps; i++) {
        victim.push(dirX * speed, dirZ * speed);
        victim.pose(SequenceType.Walk, (from + i) % WALK_FRAMES, gestures[(i >> 1) % gestures.length]);
        yield STEP_SECONDS;
    }
}
/** On which side he lies when his head goes in this direction. */
export function chooseLay(victim: Victim, headX: number, headZ: number): Lay {
    const { ahead: [x, z], random } = victim;
    const along = x * headX + z * headZ;
    if (along > 0.3) {
        return Lay.Belly;
    }
    return along < -0.3 ? random.pick([Lay.Back, Lay.Back, Lay.Flung]) : random.pick([Lay.Curled, Lay.Back, Lay.Belly]);
}
/** Nobody falls exactly the way he was pushed. */
function stray({ random }: Victim, dirX: number, dirZ: number): [number, number] {
    const angle = Math.atan2(dirZ, dirX) + random.spread(ASTRAY);
    return [Math.cos(angle), Math.sin(angle)];
}
/** Tips over and hits the ground. */
export function* topple(victim: Victim, fx: DeathFx, dirX: number, dirZ: number, strength: number, lay?: Lay): Death {
    const [x, z] = stray(victim, dirX, dirZ);
    if (victim.letGo(x, z, strength)) {
        yield* comeDown(victim);
        return;
    }
    victim.tip(x, z, strength);
    while (victim.tilt < FLAT) {
        yield 0;
    }
    victim.lie(x, z, lay ?? chooseLay(victim, x, z));
    fx.thud(victim, 0.8);
    victim.shakeY = 1;
    yield 0.05;
    victim.shakeY = 0;
}
/** Sinks to his knees. */
export function* kneel(victim: Victim, seconds: number, gesture: Gesture = Gesture.None): Death {
    if (victim.has(SequenceType.Down)) {
        victim.pose(SequenceType.Down, 0, gesture);
        yield 0.12;
        victim.pose(SequenceType.Down, 1, gesture);
    }
    else {
        victim.pose(SequenceType.Ready, 0, Gesture.Kneel);
    }
    yield seconds;
}
/** Falls over from his knees, forwards or to one side. */
export function* keelOver(victim: Victim, fx: DeathFx, dirX: number, dirZ: number, lay?: Lay): Death {
    const [x, z] = stray(victim, dirX, dirZ);
    if (victim.letGo(x, z, SINKING)) {
        yield* comeDown(victim);
        return;
    }
    victim.tilt = 0.7;
    victim.lie(x, z, lay ?? chooseLay(victim, x, z));
    fx.thud(victim, 0.55);
    victim.shakeY = 1;
    yield 0.05;
    victim.shakeY = 0;
}
/**
 * Flies through the air with limp limbs.
 * @returns Speed at which he hits the ground
 */
export function* flyLimp(victim: Victim, vx: number, vy: number, vz: number, spin: number): Generator<number, number, number> {
    victim.pose(SequenceType.Ready);
    victim.fly(vx, vy, vz, spin);
    victim.dangle();
    let speed = 0;
    let since = LIMP_SECONDS;
    for (let i = victim.random.int(0, 3); victim.isAirborne && !victim.contacts; since += yield 0) {
        speed = -victim.vy;
        if (since >= LIMP_SECONDS) {
            since = 0;
            victim.pose(SequenceType.Ready, 0, LIMP[i++ % LIMP.length]);
        }
    }
    return speed;
}
/** The same, and then he slides on until he lies still. */
export function* hurl(victim: Victim, vx: number, vy: number, vz: number, spin: number): Death {
    yield* flyLimp(victim, vx, vy, vz, spin);
    yield* settle(victim);
}
/** Drags himself over the ground, arm by arm, until his strength is gone. He has to lie on his belly. */
export function* crawl(victim: Victim, fx: DeathFx, steps: number, speed: number): Death {
    victim.findHead();
    const { headX, headZ } = victim;
    for (let i = 0; i < steps; i++) {
        victim.crawl(i);
        if (i % 2 === 0) {
            victim.push(headX * speed, headZ * speed);
            fx.drip(victim, 0.9);
        }
        yield 0.13;
    }
    victim.lie(headX, headZ, Lay.Belly);
    victim.letGo();
}
/** Twitches on the ground. */
export function* writhe(victim: Victim, times: number): Death {
    for (let i = 0; i < times; i++) {
        yield victim.random.range(0.1, 0.25);
        victim.shakeX = i & 1 ? 1 : -1;
        yield 0.06;
        victim.shakeX = 0;
    }
}
