import { GRAVITY } from "@/engine/view3d/things/proportions";
import { SequenceType } from "@/game/art/SequenceType";
import { Surface } from "../../../core/GroundModel";
import { getSmokes } from "../../bodySmoke";
import type { DeathFx } from "../../dying/DeathFx";
import { hurl, type Death } from "../../dying/moves";
import { Gesture, Lay } from "../../dying/postures";
import type { Victim } from "../../dying/Victim";
import { steer, type Stage } from "./Stage";
import type { Course } from "./Wreck";
/** Does something and tells in the end whether he still can go on. */
export type Move = Generator<number, boolean, number>;
/** How far somebody is out of his hatch or door. */
export const INSIDE = 0;
/** One sees his eyes, and his hands on the rim. */
export const EYES = 0.42;
export const BELT = 1;
/** He stands on the rim or on the step. */
export const OUT = 2;
/** World units from the rim down to his soles while he is all inside, and when it is at his belt. */
const HIDDEN = 106;
const TO_BELT = 45;
/** The same for a door, where one goes sideways: from the middle of the window to the step, and how far he is out of it. */
const TO_STEP = 60;
const ASIDE = [-42, -8, 17] as const;
/** World units beside the wreck at which he comes down. */
const CLEAR = [30, 56] as const;
/** World units per second: running for his life, and as well as one can with a wound. */
export const FLEEING = 215;
export const LIMPING = 92;
export const STAGGERING = 74;
/** World units of his body from the ground to its middle when he rolls. Every radian brings him that far. */
const THICKNESS = 12;
/** Radians per second. */
const ROLLING = 6.6;
/** World units between two drops that he loses. */
const DRIP_STEP = 30;
/** Flames on clothes that go out per second: always, rolling on anything, and what each of the things below him adds. */
const DYING_DOWN = 0.02;
const SMOTHERED = 0.24;
const COLD = { snow: 1.05, mud: 0.75, sand: 0.5, wet: 0.3, rain: 0.3, pool: 7 };
/** Share of the flames that somebody does not feel any more. */
const OUT_OF_FIRE = 0.12;
const ease = (share: number) => share * share * (3 - 2 * share);
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
/** Puts him where he is in his hatch or door. @returns False if there is no such place any more */
export function holdIn(victim: Victim, { wreck, exit }: Stage, out: number): boolean {
    const rim = wreck.rim(exit);
    if (!rim || !wreck.isUpright) {
        return false;
    }
    victim.isHeld = victim.isUpright = true;
    victim.vx = victim.vz = 0;
    if (exit.isDoor) {
        const side = wreck.side(exit.left), aside = out < 1 ? mix(ASIDE[0], ASIDE[1], out) : mix(ASIDE[1], ASIDE[2], out - 1);
        victim.x = rim.x + side.x * aside;
        victim.y = rim.y - TO_STEP;
        victim.z = rim.z + side.z * aside;
        return true;
    }
    victim.x = rim.x;
    victim.y = rim.y - (out < 1 ? mix(HIDDEN, TO_BELT, out) : mix(TO_BELT, 0, out - 1));
    victim.z = rim.z;
    return true;
}
/** Nothing is below him any more. */
export function* dropOff(victim: Victim, wayX: number, wayZ: number, speed: number, rise: number): Death {
    victim.isHeld = false;
    yield* hurl(victim, wayX * speed, rise, wayZ * speed, victim.random.spread(6));
}
/** Comes up in his hatch, or goes down in it. */
export function* comeOut(victim: Victim, stage: Stage, from: number, to: number, seconds: number, gesture: Gesture): Move {
    for (let time = 0; time < seconds; time += yield 0) {
        if (!holdIn(victim, stage, mix(from, to, ease(time / seconds)))) {
            yield* dropOff(victim, stage.course.x, stage.course.z, 90, 60);
            return false;
        }
        victim.perform("Ready", gesture);
    }
    return holdIn(victim, stage, to);
}
/** Stays there for a while, and does one thing after the other. */
export function* stayIn(victim: Victim, stage: Stage, out: number, seconds: number, gestures: readonly Gesture[], pace = 0.35): Move {
    for (let time = 0; time < seconds; time += yield 0) {
        if (!holdIn(victim, stage, out)) {
            yield* dropOff(victim, stage.course.x, stage.course.z, 90, 60);
            return false;
        }
        victim.perform("Ready", gestures[Math.floor(time / pace) % gestures.length]);
    }
    return true;
}
/** Jumps down beside the wreck. @returns False if he fell into the water */
export function* leapDown(victim: Victim, fx: DeathFx, { ctx: { ground, random }, wreck, course, exit, floor: hull }: Stage, gesture = Gesture.Leap): Move {
    const { x, y, z } = victim, way = wreck.edge(victim, course) + random.range(...CLEAR), toX = x + course.x * way, toZ = z + course.z * way;
    const hop = exit.isDoor ? random.range(15, 45) : random.range(60, 120), floor = ground.floorY(toX, toZ, y);
    const seconds = (hop + Math.sqrt(hop * hop + 2 * GRAVITY * Math.max(0, y - floor))) / GRAVITY;
    victim.isHeld = true;
    victim.faceTo(course.x, course.z);
    for (let time = 0; time < seconds; time += yield 0) {
        const share = time / seconds;
        victim.x = mix(x, toX, share);
        victim.y = y + hop * time - GRAVITY * time * time / 2;
        victim.z = mix(z, toZ, share);
        victim.perform("Ready", share < 0.75 ? gesture : Gesture.None);
    }
    victim.x = toX;
    victim.y = floor;
    victim.z = toZ;
    victim.isHeld = false;
    hull?.leave();
    if (ground.isWater(toX, toZ, y)) {
        fx.splash(victim, 1.6);
        return false;
    }
    fx.thud(victim, 0.6);
    // The knees take it.
    victim.pose(SequenceType.Down, 1);
    victim.push(course.x * 60, course.z * 60);
    yield 0.16;
    return true;
}
/** From his seat down to the ground. @param haste 1 = as fast as somebody can who is afraid, less when he is wounded */
export function* getOut(victim: Victim, fx: DeathFx, stage: Stage, haste = 1, gesture = Gesture.Brace): Move {
    victim.faceTo(stage.course.x, stage.course.z);
    return (yield* comeOut(victim, stage, INSIDE, BELT, 0.32 / haste, gesture)) &&
        (yield* comeOut(victim, stage, BELT, OUT, 0.36 / haste, stage.exit.isDoor ? gesture : Gesture.Climb)) && (yield* leapDown(victim, fx, stage));
}
/** Falls over the rim head first, down along the side of the wreck. */
export function* tumbleOut(victim: Victim, fx: DeathFx, stage: Stage): Move {
    const { course, wreck, ctx: { random } } = stage;
    victim.faceTo(course.x, course.z);
    if (!(yield* comeOut(victim, stage, INSIDE, 1.35, 0.42, Gesture.Reach))) {
        return false;
    }
    fx.bleed(victim, 0.1, 0);
    // Far enough that he does not land in the hull.
    const way = wreck.edge(victim, course) + 34;
    yield* dropOff(victim, course.x, course.z, way * random.range(2.3, 2.8), random.range(120, 190));
    return true;
}
/**
 * Runs, limps or staggers on.
 * @param sway Radians per second by which he strays from his way, @param until Ends it before its time
 */
export function* run(victim: Victim, fx: DeathFx, stage: Stage, clip: string, speed: number, seconds: number, gestures: readonly Gesture[], sway = 0,
    until?: () => boolean, avoidsWater = true): Death {
    const { course, ctx: { random } } = stage;
    let phase = random.next() * 2, drift = random.spread(1), sinceDrop = 0;
    for (let time = 0; time < seconds && !until?.();) {
        const angle = Math.atan2(course.z, course.x) + drift * sway * 0.016;
        course.x = Math.cos(angle);
        course.z = Math.sin(angle);
        if (!steer(stage, victim, avoidsWater)) {
            return;
        }
        // Whoever limps hurries over the bad leg and drags it behind him.
        const pace = clip === "Walk" ? speed * (0.45 + 0.75 * Math.abs(Math.sin(phase * Math.PI))) : speed;
        victim.faceTo(course.x, course.z);
        victim.push(course.x * pace, course.z * pace);
        victim.perform(clip, gestures[Math.floor(time / 0.32) % gestures.length]);
        const dt = yield 0;
        time += dt;
        phase += dt * 1.6;
        drift = Math.max(-1, Math.min(1, drift + random.spread(5) * dt));
        sinceDrop += pace * dt;
        if (sinceDrop > DRIP_STEP) {
            sinceDrop = 0;
            fx.drip(victim, random.range(0.5, 1));
        }
        quench(victim, stage, dt, false);
    }
}
/** What is below him, and what falls from the sky, eats the flames on his clothes. */
export function quench(victim: Victim, { ctx }: Stage, dt: number, isRolling: boolean): void {
    if (!victim.burning) {
        return;
    }
    const { ground, kit, palette, random, terrain, weather } = ctx, { x, y, z } = victim, isInPool = ground.poolDepth(x, z, y) > 3 || ground.isWater(x, z, y);
    const rate = DYING_DOWN + weather.rain * COLD.rain + (isInPool ? COLD.pool : 0) + (isRolling ? SMOTHERED + terrain.snowAt(x, z) * COLD.snow +
        terrain.mudAt(x, z) * COLD.mud + weather.wetness * COLD.wet + (ground.surfaceAt(x, z, y) === Surface.Sand ? COLD.sand : 0) : 0);
    victim.burning = Math.max(0, victim.burning - rate * dt);
    if (rate > 0.45 && random.chance(Math.min(1, dt * rate * 11))) {
        kit.burst(getSmokes(ctx).strand, 1, x, y + 14, z, 40, 90, 1, palette.row("steam"));
    }
}
/**
 * Throws himself down and turns over and over, until the flames are out or he cannot go on.
 * @returns Whether the fire is out
 */
export function* rollOnGround(victim: Victim, fx: DeathFx, stage: Stage, turns: number): Move {
    const { ctx: { ground, kit, random, terrain }, course } = stage, side = random.sign(), headX = course.x, headZ = course.z;
    victim.push(0, 0);
    victim.perform("Down", Gesture.Shield);
    yield 0.26;
    victim.lie(headX, headZ, Lay.Belly);
    victim.rollTo(0);
    victim.isHeld = true;
    let angle = 0, half = 1;
    for (const most = turns * Math.PI * 2; angle < most && (victim.burning > OUT_OF_FIRE || angle < Math.PI * 2);) {
        const dt = yield 0, step = ROLLING * dt * Math.min(1, 0.35 + angle, 0.35 + most - angle);
        const x = victim.x - headZ * side * step * THICKNESS, z = victim.z + headX * side * step * THICKNESS;
        if (ground.roofY(x, z) <= victim.y + 20) {
            victim.x = x;
            victim.z = z;
        }
        victim.y = ground.floorY(victim.x, victim.z, victim.y);
        angle += step;
        victim.rollTo(angle * side);
        quench(victim, stage, dt, true);
        if (angle > half * Math.PI) {
            half++;
            // It leaves a trough in the snow, and in the mud as well.
            terrain.press(victim.x, victim.z, headX, headZ, 40, 13, 0.4);
            fx.thud(victim, 0.42);
            fx.drip(victim, 0.7);
            const snow = terrain.snowAt(victim.x, victim.z);
            if (snow > 0.3 || terrain.mudAt(victim.x, victim.z) > 0.4) {
                kit.burst(kit.chip, 3, victim.x, victim.y + 8, victim.z, 130, 260, 1, kit.surfaceRow(snow > 0.3 ? Surface.Snow : Surface.Soil));
            }
        }
    }
    victim.isHeld = false;
    return victim.burning <= OUT_OF_FIRE * 1.5;
}
/** Comes to his feet again from his belly. */
export function* getUp(victim: Victim, seconds = 0.75): Death {
    victim.findHead();
    victim.faceTo(victim.headX, victim.headZ);
    victim.isUpright = true;
    victim.push(0, 0);
    for (let time = 0; time < seconds; time += yield 0) {
        victim.perform("Up", Gesture.None, Math.min(1, time / seconds));
    }
}
/** Whatever the flames have left of his clothes is black, and it smokes. */
export function singe(victim: Victim, share: number): void {
    victim.burning = 0;
    victim.smoking = 6;
    victim.doll?.singe(share);
}
/** Turns round on the spot, to look at something. */
export function* lookTo(victim: Victim, to: Readonly<Course>, seconds: number, gesture = Gesture.None): Death {
    victim.faceTo(to.x, to.z);
    victim.push(0, 0);
    victim.perform("Ready", gesture);
    yield seconds;
}
