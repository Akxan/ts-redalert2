import { SequenceType } from "@/game/art/SequenceType";
import { Limb } from "../../figureCutter";
import type { DeathFx } from "../DeathFx";
import { Gesture, Lay } from "../postures";
import { crawl, hurl, keelOver, kneel, settle, topple, type Death } from "../moves";
import { NO_GLOW, type Victim } from "../Victim";
import { LEGS, TRUNK } from "./blown";
import { fallsToAsh } from "./shocked";
const DAZZLED = [1.9, 1.9, 1.7] as const;
/** Pixels above the feet. */
const KNEE = 5;
const WAIST = 10;
const CHEST = 13;
const NECK = 18;
const PIXEL = 7;
const EVERY_LIMB = [Limb.Head, Limb.LeftArm, Limb.RightArm, Limb.LeftLeg, Limb.RightLeg, Limb.Torso];
/** For a moment nobody notices that anything has happened. */
function* dazzle(victim: Victim, fx: DeathFx, height: number): Death {
    victim.pose(SequenceType.Ready);
    victim.glow = DAZZLED;
    fx.body.glint(victim, 3, height * PIXEL);
    yield 0.07;
    victim.glow = NO_GLOW;
}
/** The edge glows, first white, then red. */
function* cool(victim: Victim, fx: DeathFx, height: number, seconds: number): Death {
    victim.smoking = 2.5;
    for (let stage = 0; stage < 3; stage++) {
        victim.overlay = fx.props.cut(stage, height);
        yield seconds / 3;
    }
    victim.overlay = undefined;
}
/** Cut through at the waist: the upper half slides off, the legs stay for a moment. */
export function* cutThrough(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const side = random.sign();
    yield* dazzle(victim, fx, WAIST);
    victim.overlay = fx.props.cut(0, WAIST);
    yield random.range(0.15, 0.4);
    fx.split(victim, LEGS, function* (upper) {
        upper.overlay = fx.props.cut(1, WAIST);
        fx.dropGear(upper, 60, 1);
        yield* hurl(upper, (wayX * 0.4 - wayZ * side) * 95, 70, (wayZ * 0.4 + wayX * side) * 95, (wayX - wayZ < 0 ? -side : side) * random.range(2, 4));
        fx.bleed(upper, 0.35, 1.5, 0.5);
    });
    victim.lost = TRUNK;
    victim.pose(SequenceType.Ready);
    yield* cool(victim, fx, WAIST, random.range(0.4, 0.8));
    yield* topple(victim, fx, wayX, wayZ, 1.4, Lay.Back);
    fx.bleed(victim, 0.35, 1.5, 0.3);
}
/** The head falls off and rolls away. */
export function* headFalls(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    yield* dazzle(victim, fx, NECK);
    fx.tearOff(victim, [Limb.Head], 90, 1);
    victim.pose(SequenceType.Ready);
    yield* cool(victim, fx, NECK, random.range(0.45, 0.9));
    const [x, z] = victim.ahead;
    const isForwards = random.chance(0.5);
    fx.dropGear(victim, 50, 1);
    yield* topple(victim, fx, isForwards ? x : wayX, isForwards ? z : wayZ, 1);
    fx.bleed(victim, 0.5, 2, 0.2);
}
/** An arm drops. He looks at where it was, then his knees give way. */
export function* armFalls(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    yield* dazzle(victim, fx, CHEST);
    fx.tearOff(victim, [random.pick([Limb.LeftArm, Limb.RightArm])], 80, 1);
    fx.dropGear(victim, 60, 1);
    victim.pose(SequenceType.Ready, 0, Gesture.HoldShoulder);
    victim.smoking = 2.5;
    yield random.range(0.35, 0.6);
    victim.push(wayX * 110, wayZ * 110);
    yield* topple(victim, fx, wayX, wayZ, 1.8);
    fx.bleed(victim, 0.6, 2);
    yield* settle(victim);
}
/** Both legs are cut below him, and he drops beside them. */
export function* legsCut(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    yield* dazzle(victim, fx, KNEE);
    fx.split(victim, TRUNK, function* (legs) {
        yield* cool(legs, fx, WAIST, 0.5);
        yield* topple(legs, fx, -legs.wayX, -legs.wayZ, 1.5, Lay.Back);
    });
    victim.lost = LEGS;
    fx.dropGear(victim, 90, 1);
    victim.lay = Lay.Belly;
    yield* hurl(victim, victim.wayX * 130, 60, victim.wayZ * 130, random.spread(1.5));
    victim.smoking = 2.5;
    yield* crawl(victim, fx, random.int(3, 7), 230);
    fx.bleed(victim, 0.6, 2);
}
/** A glowing hole in the chest. He looks down at it. */
export function* burntThrough(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    yield* dazzle(victim, fx, CHEST);
    victim.smoking = 3;
    for (let stage = 0; stage < 3; stage++) {
        victim.pose(SequenceType.Ready, 0, stage ? Gesture.HoldBelly : Gesture.None);
        victim.overlay = fx.props.hole(stage, CHEST);
        yield random.range(0.12, 0.25);
    }
    victim.overlay = undefined;
    fx.dropGear(victim, 40);
    if (random.chance(0.5)) {
        yield* kneel(victim, random.range(0.2, 0.5));
        const [x, z] = victim.ahead;
        yield* keelOver(victim, fx, x, z, Lay.Belly);
    }
    else {
        yield* topple(victim, fx, wayX, wayZ, 1.2);
    }
    fx.bleed(victim, 0.5, 2.4, 0.4);
}
/** The light burns him up where he stands. */
export function* vaporised(victim: Victim, fx: DeathFx): Death {
    victim.pose(SequenceType.Ready, 0, Gesture.ArmsUp);
    fx.body.glint(victim, 5, CHEST * PIXEL);
    for (const glow of [1.4, 1.7, 2, 2]) {
        victim.glow = [glow, glow, glow * 0.85];
        victim.shakeX = victim.random.int(-1, 1);
        yield 0.07;
    }
    victim.shakeX = 0;
    victim.glow = NO_GLOW;
    fx.char(victim);
    victim.smoking = 5;
    yield 0.12;
    yield* fallsToAsh(victim, fx);
    victim.smoking = 0;
}
/** Falls to pieces where the light went through him. */
export function* fallsApart(victim: Victim, fx: DeathFx): Death {
    yield* dazzle(victim, fx, WAIST);
    victim.overlay = fx.props.cut(0, WAIST);
    yield victim.random.range(0.12, 0.3);
    fx.tearOff(victim, EVERY_LIMB, 130, 1);
    fx.dropGear(victim, 90, 1);
    fx.body.dustOff(victim, 2);
    fx.bleed(victim, 0.5, 1.4, 0.4);
    victim.remains = undefined;
}
