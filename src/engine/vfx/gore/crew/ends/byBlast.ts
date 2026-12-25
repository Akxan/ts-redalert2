import { SequenceType } from "@/game/art/SequenceType";
import type { DeathFx } from "../../dying/DeathFx";
import { HOT } from "../../dying/DeathFx";
import { crawl, hurl, keelOver, kneel, settle, topple, writhe, type Death, type DeathScript } from "../../dying/moves";
import { Gesture, Lay } from "../../dying/postures";
import type { Victim } from "../../dying/Victim";
import { EVERYTHING, getLimbs, LEGS, pickLimbs, TRUNK } from "../../dying/deaths/blown";
import { drowns } from "../../dying/deaths/drowned";
import { Limb } from "../../figureCutter";
import type { End } from "./endOptions";
import { comeOut, FLEEING, getOut, INSIDE, leapDown, run, STAGGERING, stayIn } from "./moves";
import type { Stage } from "./Stage";
/** World units per second at which an explosion below them throws people out of a hatch. Scripts reckon with the faster fall of the pictures. */
const SHOT_UP = [560, 900] as const;
const STUNNED = [Gesture.HoldHead, Gesture.Grope, Gesture.HoldHead];
/** He is where the hatch is, or where it was. */
function start(victim: Victim, stage: Stage): void {
    const { wreck, exit, course } = stage, rim = wreck.rim(exit) ?? victim;
    victim.x = rim.x;
    victim.y = rim.y - (exit.isDoor ? 60 : 30);
    victim.z = rim.z;
    victim.faceTo(course.x, course.z);
}
/** What burns in the air goes on burning where it falls. */
function setAlight(victim: Victim, fx: DeathFx): void {
    fx.body.ignite(victim, 4.5, 1.2);
    fx.char(victim);
    victim.remains = { burnt: true, flames: victim.random.range(2, 4) };
}
/** Straight up out of the hatch, higher than the smoke, and down again far away. */
export const shotUp: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage, rise = random.range(...SHOT_UP), out = random.range(110, 300);
    start(victim, stage);
    victim.smoking = 10;
    if (random.chance(0.5)) {
        fx.tearOff(victim, pickLimbs(random, getLimbs(victim).slice(1), 1), rise * 0.7, HOT);
    }
    fx.spray(victim, 60, 6, 260);
    yield* hurl(victim, course.x * out, rise, course.z * out, random.sign() * random.range(5, 13));
    fx.bleed(victim, 1, 1.4);
    yield* writhe(victim, random.int(0, 2));
};
/** The same as a torch, with a trail of smoke behind him. */
export const flungBurning: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage, rise = random.range(...SHOT_UP) * 0.85, out = random.range(170, 420);
    start(victim, stage);
    victim.smoking = 12;
    setAlight(victim, fx);
    yield* hurl(victim, course.x * out, rise, course.z * out, random.sign() * random.range(6, 12));
    yield* writhe(victim, random.int(0, 2));
    fx.body.scorch(victim);
};
/** Flat over the ground, out of the side that burst, and he slides on. */
export const sweptOut: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage, out = random.range(420, 640);
    start(victim, stage);
    victim.y -= 30;
    fx.scatter(victim, 40, 3, 340);
    if (random.chance(0.6)) {
        fx.tearOff(victim, pickLimbs(random, [Limb.LeftArm, Limb.RightArm, Limb.LeftLeg, Limb.RightLeg], random.int(1, 2)), 380, HOT);
    }
    yield* hurl(victim, course.x * out, random.range(180, 320), course.z * out, random.sign() * random.range(3, 7));
    fx.bleed(victim, 1.2, 1.8);
    yield* settle(victim);
};
/** The upper half is all that leaves the hatch. */
export const halfOfHim: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage, rise = random.range(...SHOT_UP), out = random.range(120, 260);
    start(victim, stage);
    const isUpper = random.chance(0.6);
    fx.scatter(victim, 50, 6, 380);
    fx.spray(victim, 60, 9, 340);
    victim.lost = isUpper ? LEGS : TRUNK;
    fx.dropGear(victim, 320, 1);
    yield* hurl(victim, course.x * out, rise, course.z * out, random.sign() * random.range(7, 13));
    fx.bleed(victim, 1, 1.4);
};
/** Nobody can say any more whose they were. */
export const inPieces: End = function* (victim, fx, stage) {
    start(victim, stage);
    const speed = victim.random.range(380, 560);
    fx.tearOff(victim, EVERYTHING, speed, HOT);
    fx.scatter(victim, 60, 7, speed);
    fx.spray(victim, 60, 12, speed);
    fx.mist(victim, 60, 1.4);
    victim.remains = undefined;
    yield 0;
};
/** The one who lives a little longer than the others: he climbs out of the smoke, hears nothing, goes in circles and sinks down. */
export const deafened: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    victim.smoking = 7;
    victim.doll?.singe(random.range(0.35, 0.6));
    if (random.chance(0.4)) {
        fx.tearOff(victim, [random.pick([Limb.LeftArm, Limb.RightArm])], 120, 0.4);
    }
    if (!(yield* getOut(victim, fx, stage, 0.7, Gesture.HoldHead))) {
        return yield* drowns(victim, fx);
    }
    yield* run(victim, fx, stage, "Walk", STAGGERING, random.range(1.6, 3.4), STUNNED, random.sign() * random.range(40, 70));
    victim.push(0, 0);
    victim.perform("Ready", Gesture.HoldHead);
    yield random.range(0.4, 1.2);
    yield* kneel(victim, random.range(0.6, 1.4), Gesture.HoldHead);
    yield* keelOver(victim, fx, course.x, course.z);
    fx.bleed(victim, 0.9, 2.4);
    yield* writhe(victim, random.int(0, 2));
};
/** Far enough away. He looks round, and only then he feels what has hit him. */
function* feelsHisWound(victim: Victim, fx: DeathFx, { course }: Stage): Death {
    const { random } = victim;
    victim.push(0, 0);
    victim.faceTo(-course.x, -course.z);
    victim.perform("Ready", Gesture.None);
    yield random.range(0.5, 1.1);
    victim.perform("Ready", Gesture.HoldBelly);
    fx.bleed(victim, 0.3, 1);
    yield random.range(0.5, 1);
    yield* kneel(victim, random.range(0.5, 1.2), Gesture.HoldBelly);
    yield* keelOver(victim, fx, course.x, course.z);
    fx.bleed(victim, 0.9, 2);
}
/** Gets out while it still burns. What becomes of him is decided when it goes off behind him, see `blownOn`. */
export const jumpsInTime: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    if (random.chance(0.45)) {
        fx.body.ignite(victim, 3, 0.8);
    }
    if (!(yield* getOut(victim, fx, stage, 1.7, Gesture.Shield))) {
        return yield* drowns(victim, fx);
    }
    yield* run(victim, fx, stage, "Panic", FLEEING * 1.1, random.range(1.6, 2.6), [victim.burning ? Gesture.Beat : Gesture.None], 5);
    if (victim.burning) {
        fx.char(victim);
        yield* topple(victim, fx, course.x, course.z, 3, Lay.Belly);
        victim.remains = { burnt: true, flames: 3 };
        return;
    }
    yield* feelsHisWound(victim, fx, stage);
};
/** A wheel or a mine took his legs with the floor of the vehicle. He falls out below the smoke and crawls. */
export const leftHisLegs: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    start(victim, stage);
    fx.tearOff(victim, random.chance(0.6) ? LEGS : [random.pick(LEGS)], 330, HOT);
    fx.scatter(victim, 30, 5, 320);
    fx.spray(victim, 30, 9, 300);
    victim.lay = Lay.Belly;
    yield* hurl(victim, course.x * 330, random.range(260, 420), course.z * 330, random.spread(6));
    fx.bleed(victim, 0.8, 1.6);
    yield random.range(0.4, 0.9);
    yield* crawl(victim, fx, random.int(5, 12), 200);
    fx.bleed(victim, 0.8, 2);
    yield* writhe(victim, 2);
};
/**
 * The wreck goes off beside somebody who has just got out of it, or is still on top.
 * @param force Like that of a `Blow`, @param x, z The way it pushes him
 */
export function blownOn(force: number, x: number, z: number, isInHatch: boolean): DeathScript {
    return function* (victim, fx) {
        const { random } = victim, speed = (260 + 380 * Math.min(1.3, force)) * random.range(0.85, 1.15), wasBurning = victim.burning > 0;
        victim.isHeld = false;
        victim.pose(SequenceType.Ready);
        if (force > 0.62 && random.chance(0.6)) {
            fx.tearOff(victim, pickLimbs(random, getLimbs(victim), random.int(1, 3)), speed, HOT);
            fx.scatter(victim, 60, 4, speed);
        }
        fx.spray(victim, 60, 7, speed * 0.7);
        if (wasBurning || random.chance(force * 0.5)) {
            setAlight(victim, fx);
        }
        const rise = isInHatch ? speed * random.range(1.2, 1.7) : speed * random.range(0.45, 0.85), out = isInHatch ? speed * 0.5 : speed;
        yield* hurl(victim, x * out, rise, z * out, random.sign() * random.range(3, 10));
        fx.bleed(victim, 0.9, 1.6);
        if (!victim.isCharred && force < 0.55 && random.chance(0.5)) {
            yield random.range(0.5, 1);
            yield* crawl(victim, fx, random.int(3, 9), 190);
        }
        yield* writhe(victim, random.int(0, 3));
    };
}
/** Comes up in the hatch in the very moment, and it is over before he has seen anything, see `blownOn`. If nothing goes off after all, he runs for it. */
export const looksOutTooLate: End = function* (victim, fx, stage) {
    const { random } = victim;
    victim.faceTo(stage.course.x, stage.course.z);
    if (!(yield* comeOut(victim, stage, INSIDE, 1, 0.4, Gesture.Brace)) || !(yield* stayIn(victim, stage, 1, random.range(0.25, 0.5), [Gesture.Shield])) ||
        !(yield* comeOut(victim, stage, 1, 2, 0.5, Gesture.Climb))) {
        return;
    }
    if (!(yield* leapDown(victim, fx, stage))) {
        return yield* drowns(victim, fx);
    }
    // Straight on: more than a trace of straying would lead him round the wreck and back to it.
    yield* run(victim, fx, stage, "Panic", FLEEING, random.range(1.4, 2.4), [Gesture.None], 0.3);
    yield* feelsHisWound(victim, fx, stage);
};
