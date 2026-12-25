import type { DeathFx } from "../../dying/DeathFx";
import { crawl, keelOver, kneel, settle, topple, writhe, type Death } from "../../dying/moves";
import { Gesture, Lay } from "../../dying/postures";
import type { Victim } from "../../dying/Victim";
import { drowns } from "../../dying/deaths/drowned";
import { CHEST } from "../../deathPlan";
import type { End } from "./endOptions";
import { BELT, comeOut, dropOff, EYES, getOut, getUp, INSIDE, LIMPING, OUT, run, STAGGERING, stayIn, tumbleOut } from "./moves";
const WOUNDED = [Gesture.HoldBelly, Gesture.HoldShoulder, Gesture.HoldLeg] as const;
/** World units between the side of a wreck and the back of somebody who leans against it. */
const AT_THE_SIDE = 11;
/** Out of breath he drags himself on, and then no more. */
function* bleedsOut(victim: Victim, fx: DeathFx, amount = 1): Death {
    fx.bleed(victim, amount, 2.6);
    yield* writhe(victim, victim.random.int(0, 3));
}
function* endsInWater(victim: Victim, fx: DeathFx): Death {
    yield* drowns(victim, fx);
}
/** The last thing he does is to come up. Then he hangs over the rim, forwards or backwards. */
export const slumpsOverRim: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage, gesture = random.chance(0.62) ? Gesture.Slump : Gesture.SlumpBack;
    victim.faceTo(course.x, course.z);
    const out = stage.exit.isDoor ? 1 : random.range(0.92, 1.2);
    if (!(yield* comeOut(victim, stage, INSIDE, EYES, 0.45, Gesture.Brace)) || !(yield* stayIn(victim, stage, EYES, random.range(0.1, 0.5), [Gesture.Brace])) ||
        !(yield* comeOut(victim, stage, EYES, out, random.range(0.5, 0.9), Gesture.Brace))) {
        return yield* bleedsOut(victim, fx);
    }
    if (random.chance(0.5)) {
        // Another shot, or only the last of his strength.
        fx.spray(victim, CHEST, 6, 230);
    }
    if (!(yield* stayIn(victim, stage, out, random.range(0.15, 0.6), [random.pick([Gesture.HoldHead, Gesture.HoldThroat, Gesture.HoldBelly])])) ||
        !(yield* stayIn(victim, stage, out, 0.8, [gesture]))) {
        return yield* bleedsOut(victim, fx);
    }
    stage.hangers.add(victim, stage, out, gesture);
    yield 0;
};
/** Nearly out: on the roof of the wreck he is hit again and falls down its side. */
export const shotOnTheHull: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    victim.faceTo(course.x, course.z);
    if ((yield* comeOut(victim, stage, INSIDE, BELT, 0.36, Gesture.Brace)) && (yield* comeOut(victim, stage, BELT, OUT, 0.5, Gesture.Climb)) &&
        (yield* stayIn(victim, stage, OUT, random.range(0.05, 0.35), [Gesture.None]))) {
        fx.spray(victim, CHEST, 8, 280);
        fx.mist(victim, CHEST, 0.8);
        if (yield* stayIn(victim, stage, OUT, random.range(0.06, 0.25), [Gesture.ArmsUp])) {
            const way = stage.wreck.edge(victim, course) + 36;
            yield* dropOff(victim, course.x, course.z, way * random.range(2, 2.6), random.range(90, 190));
        }
    }
    yield* settle(victim);
    yield* bleedsOut(victim, fx);
};
/** Gets down and away, but with a bullet in him. Some steps further on he falls. */
export const limpsAway: End = function* (victim, fx, stage) {
    const { random } = victim, { course, situation } = stage, wound = random.pick(WOUNDED);
    if (!(yield* getOut(victim, fx, stage, 0.8))) {
        return yield* endsInWater(victim, fx);
    }
    fx.drip(victim, 1.2);
    const farther = situation.isNarrow ? 0.6 : 1;
    yield* run(victim, fx, stage, "Walk", wound === Gesture.HoldLeg ? LIMPING * 0.8 : LIMPING, random.range(2, 4.6) * farther, [wound], 6);
    victim.push(0, 0);
    if (random.chance(0.45)) {
        // He looks back at what he came from.
        victim.faceTo(-course.x, -course.z);
        victim.perform("Ready", wound);
        yield random.range(0.5, 1.2);
    }
    else {
        yield* run(victim, fx, stage, "Walk", 45, random.range(0.5, 1.2), [Gesture.HoldBelly], 20);
        victim.push(0, 0);
    }
    if (random.chance(0.6)) {
        yield* kneel(victim, random.range(0.5, 1.5), Gesture.HoldBelly);
        yield* keelOver(victim, fx, course.x, course.z);
    }
    else {
        yield* topple(victim, fx, course.x, course.z, 1.4);
    }
    yield* bleedsOut(victim, fx);
};
/** Falls down the side, crawls on with a red trail behind him, and after some seconds he lies still. */
export const crawlsAway: End = function* (victim, fx, stage) {
    const { random } = victim;
    if (!(yield* tumbleOut(victim, fx, stage))) {
        return yield* bleedsOut(victim, fx);
    }
    yield random.range(0.4, 1.1);
    yield* crawl(victim, fx, random.int(8, 17), random.range(150, 215));
    if (random.chance(0.4)) {
        yield random.range(0.5, 1);
        yield* crawl(victim, fx, random.int(3, 6), 120);
    }
    yield* bleedsOut(victim, fx);
};
/** Gets down, takes one step back and sits down against the track. His head sinks, and later he tips over. */
export const sitsAgainstWreck: End = function* (victim, fx, stage) {
    const { random } = victim, { course, ctx: { ground }, wreck } = stage;
    if (!(yield* getOut(victim, fx, stage, 0.7))) {
        return yield* endsInWater(victim, fx);
    }
    victim.push(0, 0);
    victim.perform("Ready", Gesture.HoldBelly);
    yield random.range(0.3, 0.8);
    // Backwards, until he feels the side of it.
    const middle = wreck.at(0, 0, 0);
    const back = middle ? Math.hypot(victim.x - middle.x, victim.z - middle.z) - wreck.edge(middle, course) - AT_THE_SIDE : 0;
    for (let gone = 0; gone < Math.min(back, 90);) {
        const step = Math.min(70 * (yield 0), back - gone);
        gone += step;
        victim.x -= course.x * step;
        victim.z -= course.z * step;
        victim.y = ground.floorY(victim.x, victim.z, victim.y);
        victim.perform("Walk", Gesture.HoldBelly);
    }
    victim.isHeld = true;
    victim.perform("Ready", Gesture.Sit);
    fx.bleed(victim, 0.8, 5);
    for (let time = random.range(1.6, 4.2); time > 0; time -= yield 0) {
        if (!wreck.at(0, 0, 0)) {
            break;
        }
        victim.shakeX = random.chance(0.04) ? 1 : 0;
    }
    victim.isHeld = false;
    victim.shakeX = 0;
    const side = random.sign();
    victim.letGo(-course.z * side, course.x * side, 0.9);
    yield* settle(victim);
    yield 0.6;
};
/** Only one arm comes out, feels for the rim, and slides back. */
export const handComesOut: End = function* (victim, _fx, stage) {
    const { random } = victim;
    victim.faceTo(stage.course.x, stage.course.z);
    if ((yield* comeOut(victim, stage, INSIDE, 0.24, 0.9, Gesture.ArmsUp)) && (yield* stayIn(victim, stage, 0.24, random.range(0.5, 1.2), [Gesture.ArmsUp, Gesture.WaveLeft], 0.5)) &&
        (yield* comeOut(victim, stage, 0.24, -0.25, 1.3, Gesture.Reach))) {
        victim.remains = undefined;
    }
};
/** His legs do not carry him. He lets himself down the side, drags them along and gives up. */
export const dragsHisLegs: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    if (!(yield* getOut(victim, fx, stage, 0.75))) {
        return yield* endsInWater(victim, fx);
    }
    yield* topple(victim, fx, course.x, course.z, 2.4, Lay.Belly);
    yield random.range(0.2, 0.5);
    for (let i = random.int(2, 4); i > 0; i--) {
        yield* crawl(victim, fx, random.int(3, 5), 130);
        yield random.range(0.3, 0.8);
    }
    yield* bleedsOut(victim, fx, 1.2);
};
/** Gets up again and again. */
export const fallsTwice: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    if (!(yield* getOut(victim, fx, stage, 0.85))) {
        return yield* endsInWater(victim, fx);
    }
    yield* run(victim, fx, stage, "Walk", STAGGERING * 1.3, random.range(0.5, 1), [Gesture.HoldShoulder], 12);
    yield* topple(victim, fx, course.x, course.z, 2, Lay.Belly);
    fx.bleed(victim, 0.4, 1);
    yield random.range(0.6, 1.2);
    yield* getUp(victim, 1.1);
    course.x = victim.headX;
    course.z = victim.headZ;
    yield* run(victim, fx, stage, "Walk", STAGGERING, random.range(0.9, 1.9), [Gesture.HoldBelly, Gesture.HoldBelly, Gesture.HoldHead], 18);
    victim.push(0, 0);
    yield* kneel(victim, random.range(0.3, 0.9), Gesture.HoldBelly);
    yield* keelOver(victim, fx, course.x, course.z);
    yield* bleedsOut(victim, fx);
};
/** The door opens and he falls out of it like a sack, dead already. */
export const fallsFromDoor: End = function* (victim, fx, stage) {
    const { random } = victim, side = stage.wreck.side(stage.exit.left);
    victim.faceTo(side.x, side.z);
    if (yield* comeOut(victim, stage, INSIDE, random.range(1.1, 1.5), random.range(0.4, 0.8), Gesture.Slump)) {
        victim.isHeld = false;
        victim.push(side.x * 40, side.z * 40);
        yield* topple(victim, fx, side.x, side.z, 2.2);
    }
    yield* bleedsOut(victim, fx);
};
