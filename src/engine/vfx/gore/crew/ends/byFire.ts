import { SequenceType } from "@/game/art/SequenceType";
import type { DeathFx } from "../../dying/DeathFx";
import { crawl, keelOver, kneel, settle, topple, writhe, type Death } from "../../dying/moves";
import { Gesture, Lay, WAVING } from "../../dying/postures";
import type { Victim } from "../../dying/Victim";
import { drowns } from "../../dying/deaths/drowned";
import type { End } from "./endOptions";
import { BELT, comeOut, EYES, FLEEING, getOut, getUp, holdIn, INSIDE, leapDown, OUT, rollOnGround, run, singe, STAGGERING, stayIn, tumbleOut } from "./moves";
import type { Stage } from "./Stage";
/** Seconds of small flames on somebody who does not move any more. */
const BURNING_DOWN = [2.5, 5] as const;
const FRANTIC = [Gesture.ArmsUp, Gesture.WaveLeft, Gesture.HoldHead, Gesture.WaveRight, Gesture.Shield];
const BLINDED = [Gesture.Grope, Gesture.HoldHead, Gesture.Shield];
/** His clothes burn. Light and sound follow it. */
function alight(victim: Victim, fx: DeathFx, strength = 1): void {
    fx.body.ignite(victim, 4, strength);
    victim.smoking = 3;
}
/** Nobody puts it out any more: he lies there and turns black. */
function* burnDown(victim: Victim, fx: DeathFx): Death {
    fx.char(victim);
    victim.burning = Math.max(victim.burning, 0.7);
    victim.remains = { burnt: true, flames: victim.random.range(...BURNING_DOWN) };
    yield* writhe(victim, victim.random.int(1, 4));
    yield* settle(victim);
    fx.body.scorch(victim);
}
/** What becomes of somebody in flames who fell into open water. */
function* intoWater(victim: Victim, fx: DeathFx): Death {
    singe(victim, 0.5);
    victim.smoking = 0;
    victim.pose(SequenceType.Tread, 0, Gesture.ArmsUp);
    yield* drowns(victim, fx);
}
/** The fire is out, but it was too long on him. He gets up once more and goes on until his legs give way. */
function* goesOnSmoking(victim: Victim, fx: DeathFx, stage: Stage): Death {
    const { random } = victim;
    singe(victim, random.range(0.45, 0.75));
    yield random.range(0.35, 0.9);
    if (random.chance(0.3)) {
        yield* crawl(victim, fx, random.int(4, 9), 170);
        yield* writhe(victim, random.int(1, 3));
        return;
    }
    yield* getUp(victim, random.range(0.7, 1.1));
    stage.course.x = victim.headX;
    stage.course.z = victim.headZ;
    yield* run(victim, fx, stage, "Walk", STAGGERING, random.range(1.1, 3.2), [random.pick([Gesture.HoldBelly, Gesture.HoldHead, Gesture.HoldShoulder])], 14);
    victim.push(0, 0);
    yield* kneel(victim, random.range(0.4, 1.1), random.pick([Gesture.HoldBelly, Gesture.HoldHead]));
    yield* keelOver(victim, fx, stage.course.x, stage.course.z);
    yield* writhe(victim, random.int(0, 2));
}
/** Runs blind through the night of his own flames until he falls. */
export const runsInFlames: End = function* (victim, fx, stage) {
    const { random } = victim;
    alight(victim, fx, 1.1);
    if (!(yield* getOut(victim, fx, stage, 1.25, Gesture.ArmsUp))) {
        return yield* intoWater(victim, fx);
    }
    yield* run(victim, fx, stage, "Panic", FLEEING, random.range(1.1, 2.7), FRANTIC, 34);
    fx.char(victim);
    yield* run(victim, fx, stage, "Walk", 110, random.range(0.3, 0.7), BLINDED, 30);
    if (random.chance(0.5)) {
        yield* topple(victim, fx, stage.course.x, stage.course.z, 3, Lay.Belly);
    }
    else {
        victim.push(0, 0);
        yield* kneel(victim, random.range(0.3, 0.8), Gesture.ArmsUp);
        yield* keelOver(victim, fx, stage.course.x, stage.course.z, Lay.Belly);
    }
    yield* burnDown(victim, fx);
};
/** Runs a few steps, throws himself down and rolls. Snow, mud and rain put the fire out, dry ground does not. */
export const rollsItOut: End = function* (victim, fx, stage) {
    const { random } = victim, { situation: { relief } } = stage;
    alight(victim, fx);
    if (!(yield* getOut(victim, fx, stage, 1.15, Gesture.Shield))) {
        return yield* intoWater(victim, fx);
    }
    // Far enough from the heat of the wreck, or to where the ground is wet.
    const way = Math.min(1.5, Math.max(0.45, (relief && !relief.isWater ? relief.distance - 60 : 110) / FLEEING));
    yield* run(victim, fx, stage, "Panic", FLEEING, way * random.range(0.85, 1.2), [Gesture.Shield, Gesture.Beat], 8);
    if (yield* rollOnGround(victim, fx, stage, random.int(2, 5))) {
        return yield* goesOnSmoking(victim, fx, stage);
    }
    victim.lie(victim.headX, victim.headZ, random.pick([Lay.Back, Lay.Belly, Lay.Curled]));
    yield* burnDown(victim, fx);
};
/** Sees water and runs for it. It hisses, and whoever is not drowned by his clothes is still not saved. */
export const runsToWater: End = function* (victim, fx, stage) {
    const { random } = victim, { course, ctx: { ground, kit, palette }, situation: { relief } } = stage;
    alight(victim, fx);
    if (!(yield* getOut(victim, fx, stage, 1.3, Gesture.Shield))) {
        return yield* intoWater(victim, fx);
    }
    if (relief) {
        course.x = relief.x;
        course.z = relief.z;
    }
    const isWet = () => ground.isWater(victim.x, victim.z, victim.y) || ground.poolDepth(victim.x, victim.z, victim.y) > 5;
    yield* run(victim, fx, stage, "Panic", FLEEING, ((relief?.distance ?? 150) + 90) / FLEEING, [Gesture.ArmsUp, Gesture.Shield], 0, isWet, false);
    if (!isWet()) {
        yield* topple(victim, fx, course.x, course.z, 3, Lay.Belly);
        return yield* burnDown(victim, fx);
    }
    fx.splash(victim, 1.7);
    kit.burst(kit.steam, 5, victim.x, victim.y + 20, victim.z, 60, 150, 1, palette.row("steam"));
    if (ground.isWater(victim.x, victim.z, victim.y)) {
        victim.x += course.x * 70;
        victim.z += course.z * 70;
        return yield* intoWater(victim, fx);
    }
    singe(victim, random.range(0.4, 0.7));
    yield* topple(victim, fx, course.x, course.z, 2.4, Lay.Belly);
    yield random.range(0.5, 1.2);
    yield* writhe(victim, random.int(1, 4));
};
/** Only half of him gets out. He stands in the flames of the hatch, sinks over the rim and stays there. */
export const burnsInHatch: End = function* (victim, fx, stage) {
    const { random } = victim;
    alight(victim, fx, 1.3);
    victim.faceTo(stage.course.x, stage.course.z);
    if (!(yield* comeOut(victim, stage, INSIDE, 1.1, 0.4, Gesture.Reach)) || !(yield* stayIn(victim, stage, 1.1, random.range(0.7, 1.7), FRANTIC, 0.22))) {
        return yield* burnDown(victim, fx);
    }
    fx.char(victim);
    const gesture = random.pick([Gesture.Slump, Gesture.Slump, Gesture.SlumpBack]);
    if (!(yield* stayIn(victim, stage, 1.1, 1.1, [gesture]))) {
        return yield* burnDown(victim, fx);
    }
    victim.remains = { burnt: true };
    stage.hangers.add(victim, stage, 1.1, gesture, true);
};
/** Comes up once, with his arms in the air, and the fire takes him back. */
export const sinksBack: End = function* (victim, fx, stage) {
    const { random } = victim;
    alight(victim, fx, 1.4);
    victim.faceTo(stage.course.x, stage.course.z);
    if ((yield* comeOut(victim, stage, INSIDE, 0.85, 0.35, Gesture.ArmsUp)) && (yield* stayIn(victim, stage, 0.85, random.range(0.5, 1.3), FRANTIC, 0.2))) {
        fx.char(victim);
        if ((yield* comeOut(victim, stage, 0.85, EYES, 0.7, Gesture.ArmsUp)) && (yield* comeOut(victim, stage, EYES, -0.25, 1.1, Gesture.Reach))) {
            victim.remains = undefined;
            return;
        }
    }
    yield* burnDown(victim, fx);
};
/** Beats at his sleeves, turns round and round, and thinks for a moment that it helps. */
export const beatsFlames: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    alight(victim, fx, 0.9);
    if (!(yield* getOut(victim, fx, stage, 1.1))) {
        return yield* intoWater(victim, fx);
    }
    yield* run(victim, fx, stage, "Panic", FLEEING, random.range(0.4, 0.8), [Gesture.Beat, Gesture.Shield], 10);
    victim.push(0, 0);
    const side = random.sign();
    for (let i = 0, count = random.int(5, 9); i < count; i++) {
        const angle = Math.atan2(course.z, course.x) + side * i * 0.8;
        victim.faceTo(Math.cos(angle), Math.sin(angle));
        victim.perform("Ready", [Gesture.Beat, Gesture.HoldShoulder, Gesture.HoldBelly][i % 3]);
        yield 0.19;
    }
    fx.char(victim);
    yield* kneel(victim, random.range(0.4, 0.9), Gesture.Beat);
    yield* keelOver(victim, fx, course.x, course.z);
    yield* burnDown(victim, fx);
};
/** Stands on the wreck like a torch, for longer than one wants to look, and falls off it. */
export const standsAsTorch: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    alight(victim, fx, 1.5);
    victim.faceTo(course.x, course.z);
    if ((yield* comeOut(victim, stage, INSIDE, BELT, 0.4, Gesture.Brace)) && (yield* comeOut(victim, stage, BELT, OUT, 0.55, Gesture.Climb)) &&
        (yield* stayIn(victim, stage, OUT, random.range(1.6, 2.8), WAVING, 0.4))) {
        fx.char(victim);
        if (yield* stayIn(victim, stage, OUT, random.range(0.5, 1.1), [Gesture.Stiff])) {
            victim.isHeld = false;
            yield* topple(victim, fx, course.x, course.z, 2.2);
        }
    }
    yield* burnDown(victim, fx);
};
/** Falls out head first and drags himself on, with burning legs. */
export const crawlsBurning: End = function* (victim, fx, stage) {
    const { random } = victim;
    alight(victim, fx, 0.9);
    if (!(yield* tumbleOut(victim, fx, stage))) {
        return yield* burnDown(victim, fx);
    }
    yield random.range(0.25, 0.6);
    yield* crawl(victim, fx, random.int(5, 9), 230);
    fx.char(victim);
    yield* crawl(victim, fx, random.int(3, 7), 150);
    yield* burnDown(victim, fx);
};
/** The smoke was faster than the fire: he gets out black in the face, coughs, and does not get far. */
export const chokesOnSmoke: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    victim.smoking = 8;
    victim.doll?.singe(random.range(0.3, 0.55));
    if (!(yield* getOut(victim, fx, stage, 0.75, Gesture.Shield))) {
        return yield* intoWater(victim, fx);
    }
    for (let i = random.int(2, 3); i > 0; i--) {
        yield* run(victim, fx, stage, "Walk", STAGGERING, random.range(0.7, 1.4), BLINDED, 22);
        victim.push(0, 0);
        victim.perform("Ready", Gesture.HoldThroat);
        yield 0.35;
        victim.perform("Ready", Gesture.HoldBelly);
        yield 0.3;
    }
    victim.smoking = 2;
    yield* kneel(victim, random.range(0.7, 1.5), Gesture.HoldThroat);
    yield* keelOver(victim, fx, course.x, course.z);
    yield* writhe(victim, random.int(1, 3));
    victim.remains = {};
};
/** He is out already, turns round and climbs up again for somebody who is still inside. */
export const goesBack: End = function* (victim, fx, stage) {
    const { random } = victim, { course, exit, wreck } = stage;
    victim.smoking = 4;
    if (!(yield* getOut(victim, fx, stage, 1.2))) {
        return yield* intoWater(victim, fx);
    }
    yield* run(victim, fx, stage, "Panic", FLEEING, random.range(0.55, 0.9), [Gesture.None], 6);
    victim.push(0, 0);
    const rim = wreck.rim(exit) ?? victim;
    const length = Math.hypot(rim.x - victim.x, rim.z - victim.z) || 1, back = { x: (rim.x - victim.x) / length, z: (rim.z - victim.z) / length };
    victim.faceTo(back.x, back.z);
    victim.perform("Ready", Gesture.HoldHead);
    yield random.range(0.5, 0.9);
    course.x = back.x;
    course.z = back.z;
    yield* run(victim, fx, stage, "Panic", 170, Math.max(0.1, (length - wreck.edge(rim, { x: -back.x, z: -back.z }) - 40) / 170), [Gesture.None, Gesture.Shield]);
    victim.push(0, 0);
    alight(victim, fx, 1);
    if (holdIn(victim, stage, OUT)) {
        // His hands are in the hatch when the fire comes out of it.
        if (yield* stayIn(victim, stage, OUT, 0.8, [Gesture.HoldBelly, Gesture.Reach], 0.4)) {
            victim.burning = 1.4;
            if (yield* stayIn(victim, stage, OUT, 0.7, FRANTIC, 0.2)) {
                yield* leapDown(victim, fx, stage, Gesture.ArmsUp);
            }
        }
    }
    fx.char(victim);
    yield* topple(victim, fx, course.x, course.z, 2.5);
    yield* burnDown(victim, fx);
};
