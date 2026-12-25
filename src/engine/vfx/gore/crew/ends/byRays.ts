import { SequenceType } from "@/game/art/SequenceType";
import type { DeathFx } from "../../dying/DeathFx";
import { hurl, keelOver, kneel, settle, topple, writhe, type Death } from "../../dying/moves";
import { CRAMPS, fallsToAsh, flicker, shocked } from "../../dying/deaths/shocked";
import { dissolve, meltsCrawling, sicken } from "../../dying/deaths/melted";
import { LEGS, TRUNK } from "../../dying/deaths/blown";
import { Gesture, Lay } from "../../dying/postures";
import type { Victim } from "../../dying/Victim";
import type { End } from "./endOptions";
import { BELT, comeOut, dropOff, getOut, INSIDE, run, STAGGERING, stayIn, tumbleOut } from "./moves";
/** Black from the current, with smoke and the last sparks. */
function blacken(victim: Victim, fx: DeathFx, sparks = 1.2): void {
    fx.char(victim);
    victim.smoking = 5;
    victim.remains = { burnt: true, sparks };
}
/** The hull is under power, and so is everybody who holds on to it. He cannot let go. */
export const jerksInHatch: End = function* (victim, fx, stage) {
    const { random } = victim;
    victim.faceTo(stage.course.x, stage.course.z);
    if (!(yield* comeOut(victim, stage, INSIDE, 1.05, 0.35, Gesture.Brace))) {
        return yield* shocked(victim, fx);
    }
    yield* flicker(victim, fx, random.int(8, 15));
    blacken(victim, fx);
    for (let i = random.int(3, 6); i > 0; i--) {
        if (!(yield* stayIn(victim, stage, 1.05, random.range(0.05, 0.16), [random.pick(CRAMPS)]))) {
            return yield* writhe(victim, 3);
        }
        fx.body.crackle(victim, 2);
    }
    const gesture = random.chance(0.5) ? Gesture.Slump : Gesture.SlumpBack;
    if (yield* stayIn(victim, stage, 1.05, 0.7, [gesture])) {
        stage.hangers.add(victim, stage, 1.05, gesture, true);
    }
    yield 0;
};
/** The jolt throws him out of the hatch, stiff like a board. */
export const thrownStiff: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    victim.faceTo(course.x, course.z);
    if (yield* comeOut(victim, stage, INSIDE, 1.3, 0.28, Gesture.ArmsUp)) {
        yield* flicker(victim, fx, random.int(3, 5));
        fx.body.shine(victim, 0.25);
        fx.body.crackle(victim, 5);
        victim.pose(SequenceType.Ready, 0, Gesture.Stiff);
        victim.isHeld = false;
        const way = stage.wreck.edge(victim, course) + 50;
        yield* hurl(victim, course.x * way * 2.4, random.range(280, 460), course.z * way * 2.4, random.spread(4));
    }
    blacken(victim, fx, 2);
    for (let i = random.int(3, 6); i > 0; i--) {
        fx.body.crackle(victim, 1);
        yield* writhe(victim, 1);
    }
};
/** He is down already, touches the hull with one hand, and hangs on it until the current lets him go. */
export const stuckToHull: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    if (!(yield* getOut(victim, fx, stage, 1.1))) {
        blacken(victim, fx);
        return yield* settle(victim);
    }
    victim.push(0, 0);
    victim.faceTo(-course.x, -course.z);
    victim.perform("Ready", Gesture.Grope);
    yield 0.22;
    yield* flicker(victim, fx, random.int(9, 16));
    blacken(victim, fx);
    victim.pose(SequenceType.Ready, 0, Gesture.Stiff);
    fx.body.shine(victim, 0.3);
    fx.body.crackle(victim, 5);
    yield* hurl(victim, course.x * 330, random.range(170, 260), course.z * 330, random.spread(3));
    yield* writhe(victim, random.int(2, 4));
};
/** Blind and with smoke in his hair he feels his way, until his heart stops. */
export const feelsHisWay: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    victim.smoking = 9;
    victim.doll?.singe(0.6);
    if (yield* getOut(victim, fx, stage, 0.75, Gesture.HoldHead)) {
        for (let i = random.int(2, 4); i > 0; i--) {
            yield* run(victim, fx, stage, "Walk", STAGGERING, random.range(0.4, 0.8), [Gesture.Grope, Gesture.Stiff], 40);
            fx.body.crackle(victim, 2);
            victim.shakeX = random.pick([-1, 1]);
            yield 0.06;
            victim.shakeX = 0;
        }
        victim.push(0, 0);
        yield* topple(victim, fx, course.x, course.z, 1.5, Lay.Belly);
    }
    blacken(victim, fx, 0.6);
    yield* writhe(victim, random.int(1, 3));
};
/** The rays have got him in his seat. He comes up, and what falls over the rim is not a man any more. */
export const meltsInHatch: End = function* (victim, fx, stage) {
    const { random } = victim;
    victim.faceTo(stage.course.x, stage.course.z);
    if ((yield* comeOut(victim, stage, INSIDE, BELT, 0.7, Gesture.HoldHead)) && (yield* stayIn(victim, stage, BELT, 0.2, [Gesture.HoldThroat]))) {
        yield* sicken(victim, fx, random.int(5, 8));
        const seconds = random.range(1, 1.6);
        for (let time = 0; time < seconds; time += yield 0) {
            // He sinks into himself and runs back into the hatch.
            victim.stretch = 1 - 0.5 * time / seconds;
            if (!(yield* comeOut(victim, stage, 1 - time / seconds * 0.6, 1 - time / seconds * 0.6, 0.02, Gesture.Slump))) {
                return yield* dissolve(victim, fx, 0.8);
            }
            if (random.chance(0.15)) {
                fx.body.fume(victim);
                fx.body.splashSlime(victim, 1);
            }
        }
        yield* comeOut(victim, stage, 0.4, -0.25, 0.7, Gesture.ArmsUp);
        victim.remains = undefined;
        return;
    }
    yield* dissolve(victim, fx, 1);
};
/** Falls out of the hatch and leaves more and more of himself behind on the way. */
export const crawlsMelting: End = function* (victim, fx, stage) {
    if (!(yield* tumbleOut(victim, fx, stage))) {
        return yield* dissolve(victim, fx, 1);
    }
    yield 0.3;
    yield* meltsCrawling(victim, fx);
};
/** Gets away from the vehicle, but not from what is in him. */
export const fallsIll: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    if (!(yield* getOut(victim, fx, stage, 0.8))) {
        return yield* dissolve(victim, fx, 1);
    }
    yield* run(victim, fx, stage, "Walk", STAGGERING, random.range(0.9, 2), [Gesture.HoldThroat, Gesture.HoldBelly], 20);
    victim.push(0, 0);
    yield* sicken(victim, fx, random.int(3, 5));
    yield* kneel(victim, random.range(0.6, 1.4), Gesture.HoldBelly);
    yield* keelOver(victim, fx, course.x, course.z, Lay.Curled);
    yield* dissolve(victim, fx, random.range(1, 1.6));
};
/** The beam went through the hatch, and through him. For a moment he does not know it. */
export const cutAtRim: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    victim.faceTo(course.x, course.z);
    if (!(yield* comeOut(victim, stage, INSIDE, 1.15, 0.32, Gesture.Brace))) {
        return;
    }
    fx.body.glint(victim, 6, 60);
    victim.smoking = 7;
    if (!(yield* stayIn(victim, stage, 1.15, random.range(0.25, 0.7), [Gesture.None]))) {
        return;
    }
    fx.split(victim, LEGS, function* (upper): Death {
        const way = stage.wreck.edge(upper, course) + 34;
        upper.isUpright = true;
        upper.smoking = 5;
        yield* dropOff(upper, course.x, course.z, way * 2.1, 70);
        fx.bleed(upper, 0.5, 1.6);
    });
    victim.lost = TRUNK;
    // What is left of him goes down into the hull.
    yield* comeOut(victim, stage, 1.15, -0.25, 0.8, Gesture.None);
    victim.remains = undefined;
};
/** The heat of a nuclear explosion has made a statue of him, half out of the hatch. The wind takes it apart. */
export const statueInHatch: End = function* (victim, fx, stage) {
    const { random } = victim;
    victim.faceTo(stage.course.x, stage.course.z);
    fx.char(victim);
    victim.doll?.char(true);
    victim.smoking = 6;
    const gesture = random.pick([Gesture.ArmsUp, Gesture.Shield, Gesture.Reach, Gesture.HoldHead]);
    if ((yield* comeOut(victim, stage, 0.5, 1.1, 0.25, gesture)) && (yield* stayIn(victim, stage, 1.1, random.range(4, 8), [gesture]))) {
        victim.isHeld = false;
        fx.body.dustOff(victim, 6);
        victim.remains = undefined;
        for (let time = 0; time < 0.8; time += yield 0) {
            if (!(yield* comeOut(victim, stage, 1.1 - time, 1.1 - time, 0.02, gesture))) {
                break;
            }
            fx.body.dustOff(victim, random.chance(0.4) ? 1 : 0);
        }
        return;
    }
    yield* fallsToAsh(victim, fx);
};
/** Walks out of the glow with his skin in rags, slowly and with his arms away from his body, and simply stops. */
export const walksOutOfGlow: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    victim.smoking = 8;
    victim.doll?.singe(0.85);
    if (yield* getOut(victim, fx, stage, 0.5, Gesture.Grope)) {
        yield* run(victim, fx, stage, "Walk", 52, random.range(2.5, 5), [Gesture.Grope], 4);
        victim.push(0, 0);
        victim.perform("Ready", Gesture.Grope);
        yield random.range(0.6, 1.6);
        yield* topple(victim, fx, course.x, course.z, 0.8, Lay.Belly);
    }
    blacken(victim, fx, 0);
};
