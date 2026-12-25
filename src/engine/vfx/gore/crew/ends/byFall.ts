import { SequenceType } from "@/game/art/SequenceType";
import type { DeathFx } from "../../dying/DeathFx";
import { HOT } from "../../dying/DeathFx";
import { PACE } from "../../doll/pace";
import { crawl, flyLimp, hurl, keelOver, kneel, settle, topple, writhe, type Death } from "../../dying/moves";
import { getLimbs, pickLimbs } from "../../dying/deaths/blown";
import { drowns } from "../../dying/deaths/drowned";
import { Gesture, Lay, WAVING } from "../../dying/postures";
import type { Victim } from "../../dying/Victim";
import type { End } from "./endOptions";
import { getUp, LIMPING, run, singe, STAGGERING } from "./moves";
import type { Stage } from "./Stage";
/** Speed of somebody on a parachute, and seconds that he falls before it opens. */
const SINKING = 165;
const UNTIL_OPEN = [0.45, 0.85] as const;
/** Radians in which he swings below it. */
const SWING = 0.16;
/** Beside the wreck of an aircraft, where the cockpit was. */
function lieBeside(victim: Victim, { wreck, course, ctx: { ground } }: Stage, way: number): void {
    const from = wreck.at(0.6, 0, 0.2) ?? wreck.loss, reach = Math.min(120, wreck.edge(from, course)) + way;
    victim.x = from.x + course.x * reach;
    victim.z = from.z + course.z * reach;
    victim.y = ground.floorY(victim.x, victim.z, from.y);
}
/** Through the glass and on over the ground, the way the aircraft came. */
export const throughTheGlass: End = function* (victim, fx, stage) {
    const { random } = victim, { course, wreck: { loss } } = stage, speed = 420 + Math.min(380, Math.hypot(loss.vx, loss.vz) * 0.6);
    lieBeside(victim, stage, 0);
    victim.y += 30;
    fx.scatter(victim, 40, 3, 360);
    fx.spray(victim, 50, 8, 320);
    if (random.chance(0.55)) {
        fx.tearOff(victim, pickLimbs(random, getLimbs(victim), random.int(1, 3)), 420, HOT);
    }
    yield* hurl(victim, course.x * speed, random.range(190, 360), course.z * speed, random.sign() * random.range(5, 12));
    fx.bleed(victim, 1.2, 1.6);
    yield* writhe(victim, random.int(0, 2));
};
/** The fuel is all over him. */
export const thrownInFuel: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage, speed = random.range(330, 520);
    lieBeside(victim, stage, 0);
    victim.y += 30;
    fx.body.ignite(victim, 5, 1.4);
    fx.char(victim);
    victim.smoking = 12;
    victim.remains = { burnt: true, flames: random.range(3, 5) };
    yield* hurl(victim, course.x * speed, random.range(230, 420), course.z * speed, random.sign() * random.range(5, 10));
    fx.body.scorch(victim);
    yield* writhe(victim, random.int(0, 3));
};
/** Out of the smoke comes somebody on his elbows. */
export const crawlsFromCockpit: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    lieBeside(victim, stage, -20);
    victim.smoking = 6;
    singe(victim, random.range(0.3, 0.6));
    victim.lie(course.x, course.z, Lay.Belly);
    yield* crawl(victim, fx, random.int(9, 16), 190);
    if (random.chance(0.4)) {
        yield* getUp(victim, 1.2);
        course.x = victim.headX;
        course.z = victim.headZ;
        yield* run(victim, fx, stage, "Walk", STAGGERING, random.range(0.8, 1.8), [Gesture.HoldHead, Gesture.HoldBelly], 25);
        victim.push(0, 0);
        yield* kneel(victim, random.range(0.4, 1), Gesture.HoldBelly);
        yield* keelOver(victim, fx, course.x, course.z);
    }
    fx.bleed(victim, 1, 2.4);
    yield* writhe(victim, random.int(0, 2));
};
/** Gets out as if nothing had happened, takes off his helmet, and falls over. */
export const walksFromWreck: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    lieBeside(victim, stage, 20);
    victim.smoking = 5;
    victim.faceTo(course.x, course.z);
    yield* run(victim, fx, stage, "Walk", LIMPING, random.range(1.6, 3), [Gesture.None], 6);
    victim.push(0, 0);
    victim.faceTo(-course.x, -course.z);
    victim.perform("Ready", Gesture.HoldHead);
    yield random.range(0.7, 1.6);
    yield* topple(victim, fx, course.x, course.z, 0.9);
    fx.bleed(victim, 0.7, 3);
};
/** He hits the ground after a long fall. */
function* smash(victim: Victim, fx: DeathFx): Death {
    if (!victim.isAfloat) {
        fx.scatter(victim, 14, 4, 240);
        fx.spray(victim, 14, 9, 260);
        fx.bleed(victim, 1.3, 1.4);
    }
    yield* settle(victim);
}
/** Out of the falling aircraft into the empty air. */
export const jumpsWithoutChute: End = function* (victim, fx, stage) {
    const { random } = victim, { course } = stage;
    if (random.chance(0.45)) {
        fx.body.ignite(victim, 5, 1.1);
        victim.smoking = 10;
        fx.char(victim);
        victim.remains = { burnt: true, flames: 2 };
    }
    victim.fly(course.x * 220, random.range(60, 170), course.z * 220, 0);
    for (let i = 0, count = random.int(9, 16); i < count && victim.isAirborne && !victim.contacts; i++) {
        victim.pose(SequenceType.Walk, i % 6, WAVING[i % WAVING.length]);
        victim.turn = Math.sin(i * 1.3) * 0.7;
        yield 0.07;
    }
    if (victim.isAirborne && !victim.contacts) {
        yield* flyLimp(victim, victim.vx, victim.vy, victim.vz, random.spread(4));
    }
    yield* smash(victim, fx);
};
/** Only few have a parachute, and only for some of them it opens in time. */
export const jumpsWithChute: End = function* (victim, fx, stage) {
    const { random, casualty } = victim, { course, ctx: { ground, wind } } = stage;
    casualty.chute = true;
    victim.fly(course.x * 260, random.range(60, 140), course.z * 260, random.spread(3));
    for (let time = 0, open = random.range(...UNTIL_OPEN); time < open && victim.isAirborne; time += yield 0) {
        victim.pose(SequenceType.Ready, 0, Gesture.Leap);
    }
    if (!victim.isAirborne) {
        return yield* smash(victim, fx);
    }
    fx.holdChute(victim);
    // Cloth holds everybody the same, whatever his size.
    const speed = victim.doll ? SINKING / PACE : SINKING, burst = random.chance(0.3) ? random.range(1.4, 3) : Infinity;
    const isHigh = () => victim.y - ground.floorY(victim.x, victim.z, victim.y) > (victim.doll?.half ?? 0) + 16;
    for (let time = 0; isHigh() && victim.isAirborne && !victim.contacts;) {
        // The cords catch him with a jerk.
        victim.vy = Math.min(-speed, victim.vy * Math.exp(-time * 3));
        victim.turn = Math.sin(time * 2.6) * SWING;
        victim.pose(SequenceType.Ready, 0, time > burst * 0.6 ? Gesture.ArmsUp : Gesture.Brace);
        const dt = yield 0, follow = Math.min(1, dt * 1.2);
        time += dt;
        victim.vx += (wind.x * 0.5 / PACE - victim.vx) * follow;
        victim.vz += (wind.z * 0.5 / PACE - victim.vz) * follow;
        if (time > burst) {
            // Sparks of the wreck were in the cloth, and it is gone in a moment.
            fx.releaseChute(victim);
            fx.body.ignite(victim, 3, 0.8);
            yield* flyLimp(victim, victim.vx, victim.vy, victim.vz, random.spread(3));
            return yield* smash(victim, fx);
        }
    }
    fx.releaseChute(victim);
    victim.isAirborne = false;
    victim.isUpright = true;
    victim.y = ground.floorY(victim.x, victim.z, victim.y);
    victim.push(0, 0);
    victim.turn = 0;
    if (ground.isWater(victim.x, victim.z, victim.y)) {
        fx.splash(victim, 1.5);
        return yield* drowns(victim, fx);
    }
    victim.pose(SequenceType.Down, 1);
    yield random.range(0.3, 0.6);
    // Down, but the splinters were in him before he jumped.
    yield* run(victim, fx, stage, "Walk", LIMPING, random.range(1.8, 4), [random.pick([Gesture.HoldLeg, Gesture.HoldShoulder, Gesture.HoldBelly])], 8);
    victim.push(0, 0);
    yield* kneel(victim, random.range(0.5, 1.4), Gesture.HoldBelly);
    yield* keelOver(victim, fx, course.x, course.z);
    fx.bleed(victim, 1, 2.6);
};
