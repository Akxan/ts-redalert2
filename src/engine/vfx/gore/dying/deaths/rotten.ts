import { SequenceType } from "@/game/art/SequenceType";
import { CHEST } from "../../deathPlan";
import { Limb } from "../../figureCutter";
import type { DeathFx } from "../DeathFx";
import { crawl, keelOver, kneel, settle, topple, type Death } from "../moves";
import { Gesture, Lay } from "../postures";
import type { Victim } from "../Victim";
const NECK = 125;
const HIPS = 60;
const EVERYTHING = [Limb.Head, Limb.LeftArm, Limb.RightArm, Limb.LeftLeg, Limb.RightLeg, Limb.Torso];
/** Speed of what rots off when a shot goes through it, world units per second. */
const LOOSE = 260;
/** An arm that hung by a thread flies off. He takes no notice of it and goes down a moment later. */
export function* shedsArm(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim, arm = random.pick([Limb.LeftArm, Limb.RightArm]);
    fx.tearOff(victim, [arm], LOOSE);
    fx.spray(victim, CHEST, 7, 240);
    victim.push(wayX * 70, wayZ * 70);
    victim.pose(SequenceType.Walk, 0, Gesture.LimpB);
    yield random.range(0.25, 0.6);
    fx.spray(victim, CHEST, 5, 200);
    yield* topple(victim, fx, wayX, wayZ, 2.6);
    fx.bleed(victim, 0.9, 2.2);
}
/** The head comes off, the body stands there as if nothing had happened, and tips over. */
export function* shedsHead(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    fx.tearOff(victim, [Limb.Head], LOOSE * 1.2);
    fx.scatter(victim, NECK, 2, 180);
    fx.fountain(victim, NECK, 4);
    victim.pose(SequenceType.Ready);
    yield random.range(0.35, 0.9);
    const [x, z] = victim.ahead;
    if (random.chance(0.5)) {
        yield* kneel(victim, random.range(0.2, 0.4), Gesture.LimpA);
        yield* keelOver(victim, fx, x, z, Lay.Belly);
    }
    else {
        yield* topple(victim, fx, wayX, wayZ, 1.2);
    }
    fx.bleed(victim, 1, 2);
}
/** Both legs are gone, and he still comes on over his arms until there is nothing left in him. */
export function* dragsOn(victim: Victim, fx: DeathFx): Death {
    const { random } = victim, [x, z] = victim.ahead;
    fx.tearOff(victim, [Limb.LeftLeg, Limb.RightLeg], LOOSE);
    fx.spray(victim, HIPS, 8, 240);
    fx.bleed(victim, 0.5, 0.8);
    yield* topple(victim, fx, x, z, 2.4, Lay.Belly);
    yield 0.3;
    yield* crawl(victim, fx, random.int(7, 13), 62);
    fx.bleed(victim, 0.6, 1.8);
}
/** Too heavy for any shot to push him: his knees give way, then all of him comes down. */
export function* comesDownHard(victim: Victim, fx: DeathFx): Death {
    const { random } = victim, [x, z] = victim.ahead;
    fx.spray(victim, CHEST, 12, 260);
    victim.pose(SequenceType.Ready, 0, Gesture.HoldBelly);
    yield 0.35;
    fx.spray(victim, CHEST, 6, 200);
    yield* kneel(victim, random.range(0.55, 0.9), Gesture.LimpA);
    const aside = random.spread(0.5);
    yield* keelOver(victim, fx, x - z * aside, z + x * aside, Lay.Belly);
    fx.bleed(victim, 2.4, 3);
}
/** The same, but backwards like a tree. */
export function* fallsLikeTree(victim: Victim, fx: DeathFx): Death {
    const { wayX, wayZ } = victim;
    fx.spray(victim, CHEST, 14, 280);
    victim.pose(SequenceType.Ready, 0, Gesture.ArmsUp);
    yield 0.4;
    yield* topple(victim, fx, wayX, wayZ, 0.9, Lay.Back);
    yield* settle(victim);
    fx.bleed(victim, 2.4, 3);
}
/** Swells up for a blink and bursts: what was in him flies to all sides, and not all of it is blood. */
export function* burstsOpen(victim: Victim, fx: DeathFx): Death {
    victim.glow = [1.5, 1.9, 1.2];
    fx.body.shine(victim, 0.2, "acid");
    victim.pose(SequenceType.Ready, 0, Gesture.Stiff);
    yield 0.07;
    fx.tearOff(victim, EVERYTHING, 430);
    fx.scatter(victim, CHEST, 9, 430);
    fx.spray(victim, CHEST, 12, 420);
    fx.mist(victim, CHEST, 1.2);
    fx.body.splashSlime(victim, 18);
    fx.body.fume(victim, 5);
    fx.bleed(victim, 1.3, 0.4);
    victim.remains = undefined;
}
