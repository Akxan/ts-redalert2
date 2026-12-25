import { crawl, settle, topple, writhe } from "../../dying/moves";
import { flattened } from "../../dying/deaths/crushed";
import { LEGS, pickLimbs } from "../../dying/deaths/blown";
import { Gesture, Lay } from "../../dying/postures";
import { Limb } from "../../figureCutter";
import type { End } from "./endOptions";
import { comeOut, INSIDE, leapDown } from "./moves";
/** Speed at which the weight presses everything out. */
const PRESSURE = 330;
const ENDS = [Limb.LeftArm, Limb.RightArm, Limb.Head, Limb.LeftLeg, Limb.RightLeg];
/** World units from the edge of the crushed hull to the middle of somebody who lies half below it. */
const HALF_OUT = 12;
/** Pressed flat with it. What comes out at the seam is not much of a man any more. */
export const pressedOut: End = function* (victim, fx, { course, wreck, ctx: { ground, random } }) {
    const middle = wreck.at(0, 0, 0) ?? victim, reach = wreck.edge(middle, course) * random.range(0.8, 1.05);
    victim.x = middle.x + course.x * reach;
    victim.z = middle.z + course.z * reach;
    victim.y = ground.floorY(victim.x, victim.z, victim.y);
    victim.lie(course.x, course.z, Lay.Belly);
    fx.squeeze(victim, pickLimbs(random, ENDS, random.int(1, 3)), PRESSURE);
    fx.spray(victim, 16, 9, PRESSURE);
    fx.flatten(victim, 1.3);
    yield 0.1;
};
/** His legs are below it. He is still alive, and the one thing he can move are his arms. */
export const caughtByLegs: End = function* (victim, fx, { course, wreck, ctx: { ground } }) {
    const { random } = victim, middle = wreck.at(0, 0, 0) ?? victim, reach = wreck.edge(middle, course) + HALF_OUT;
    victim.x = middle.x + course.x * reach;
    victim.z = middle.z + course.z * reach;
    victim.y = ground.floorY(victim.x, victim.z, victim.y);
    fx.squeeze(victim, LEGS, PRESSURE * 0.8);
    victim.lost = LEGS;
    victim.lie(course.x, course.z, Lay.Belly);
    fx.bleed(victim, 0.8, 3);
    yield random.range(0.4, 1);
    if (random.chance(0.45)) {
        yield* crawl(victim, fx, random.int(4, 9), 170);
    }
    else {
        // It holds him. He pulls, and does not get away from the spot.
        for (let i = random.int(3, 6); i > 0; i--) {
            victim.crawl(i);
            yield random.range(0.25, 0.5);
        }
        victim.lie(course.x, course.z, Lay.Belly);
        victim.letGo();
    }
    yield* writhe(victim, random.int(1, 3));
};
/** Sees it come, jumps down, and the other one does not stop. */
export const jumpsTooLate: End = function* (victim, fx, stage) {
    const { course, ctx: { random } } = stage;
    if (!(yield* comeOut(victim, stage, INSIDE, 1.6, 0.16, Gesture.Climb)) || !(yield* leapDown(victim, fx, stage, Gesture.ArmsUp))) {
        return yield* settle(victim);
    }
    if (random.chance(0.5)) {
        return yield* flattened(victim, fx);
    }
    // Only the bow has caught him.
    fx.spray(victim, 60, 6, 240);
    yield* topple(victim, fx, course.x, course.z, 6);
    fx.bleed(victim, 1, 2);
    yield* writhe(victim, random.int(1, 4));
};
