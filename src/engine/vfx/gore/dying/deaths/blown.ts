import { SequenceType } from "@/game/art/SequenceType";
import type { VfxRandom } from "../../../core/VfxRandom";
import { CHEST } from "../../deathPlan";
import { Limb } from "../../figureCutter";
import { HOT, type DeathFx } from "../DeathFx";
import { Gesture, Lay, LIMP } from "../postures";
import { crawl, hurl, kneel, keelOver, settle, topple, writhe, type Death } from "../moves";
import type { Victim } from "../Victim";
const WAIST = 70;
const NECK = 125;
export const LEGS = [Limb.LeftLeg, Limb.RightLeg];
/** Everything above the waist. */
export const TRUNK = [Limb.Head, Limb.LeftArm, Limb.RightArm, Limb.Torso];
/** The most striking parts come first, weak devices leave out the rest. */
export const EVERYTHING = [Limb.Torso, Limb.Head, Limb.RightLeg, Limb.LeftArm, Limb.LeftLeg, Limb.RightArm];
/** What comes off somebody of whom something is left. The trunk of a figure is what everything else hangs on. */
export function getLimbs({ doll }: Victim): readonly Limb[] {
    return doll ? EVERYTHING.slice(1) : EVERYTHING;
}
/** Some of them, in any order. */
export function pickLimbs(random: VfxRandom, limbs: readonly Limb[], count: number): Limb[] {
    const left = [...limbs];
    return Array.from({ length: Math.min(count, left.length) }, () => left.splice(random.int(0, left.length - 1), 1)[0]);
}
/** World units per second at which an explosion throws what it hits. */
export function getThrow({ blow, random }: Victim): number {
    return (260 + 420 * Math.min(1.4, blow?.force ?? 0.5)) * random.range(0.85, 1.15);
}
/** Turns the way he flies. */
export function spinAlong({ wayX, wayZ, random }: Victim, speed: number): number {
    return (wayX - wayZ < 0 ? -1 : 1) * speed * random.range(0.6, 1.2);
}
/** Nothing is left in one piece. */
export function* tornApart(victim: Victim, fx: DeathFx): Death {
    const speed = getThrow(victim);
    fx.tearOff(victim, EVERYTHING, speed, HOT);
    fx.scatter(victim, CHEST, 7, speed);
    fx.spray(victim, CHEST, 12, speed);
    fx.mist(victim, CHEST, 1.4);
    fx.dropGear(victim, speed, 1);
    fx.bleed(victim, 1.1, 0.5);
    victim.remains = undefined;
}
/** The upper half flies away, the legs stand there for a moment. */
export function* cutInTwo(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = getThrow(victim);
    fx.scatter(victim, WAIST, 4, speed * 0.8);
    fx.spray(victim, WAIST, 9, speed * 0.8);
    fx.dropGear(victim, speed, 1);
    fx.split(victim, LEGS, function* (upper) {
        yield* hurl(upper, wayX * speed * 0.5, speed * random.range(0.9, 1.3), wayZ * speed * 0.5, spinAlong(upper, 9));
        fx.bleed(upper, 0.6, 1);
    });
    victim.lost = TRUNK;
    victim.pose(SequenceType.Ready);
    fx.fountain(victim, WAIST, 6);
    yield random.range(0.2, 0.5);
    fx.fountain(victim, WAIST, 3);
    yield* topple(victim, fx, wayX, wayZ, 1.4, Lay.Back);
    fx.bleed(victim, 0.7, 1.4);
}
/** Both legs are gone. He lives long enough to crawl on. */
export function* losesLegs(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = getThrow(victim);
    fx.tearOff(victim, LEGS, speed, HOT);
    fx.scatter(victim, 30, 4, speed);
    fx.spray(victim, 40, 9, speed);
    fx.dropGear(victim, speed * 0.7, 1);
    victim.lay = Lay.Belly;
    yield* hurl(victim, wayX * speed * 0.35, speed * random.range(0.6, 0.9), wayZ * speed * 0.35, spinAlong(victim, 4));
    fx.bleed(victim, 0.7, 1.2);
    yield 0.3;
    yield* crawl(victim, fx, random.int(3, 9), 240);
    fx.bleed(victim, 0.6, 1.4);
}
/** One leg is gone, he falls to that side. */
export function* losesLeg(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = getThrow(victim);
    const leg = random.pick(LEGS);
    fx.tearOff(victim, [leg], speed, HOT);
    fx.scatter(victim, 30, 2, speed);
    fx.spray(victim, 45, 9, speed * 0.8);
    fx.dropGear(victim, speed * 0.6);
    victim.pose(SequenceType.Ready, 0, Gesture.ArmsUp);
    victim.push(wayX * speed * 0.35, wayZ * speed * 0.35);
    yield 0.1;
    const side = leg === Limb.LeftLeg ? 1 : -1;
    yield* topple(victim, fx, wayX + side * 0.5, wayZ - side * 0.5, 3.5);
    fx.bleed(victim, 1.1, 1.8);
    yield* writhe(victim, random.int(2, 5));
}
/** An arm flies off, and what is left of him turns around once. */
export function* losesArm(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = getThrow(victim);
    fx.tearOff(victim, [random.pick([Limb.LeftArm, Limb.RightArm])], speed, HOT);
    fx.scatter(victim, CHEST, 2, speed);
    fx.spray(victim, CHEST + 15, 8, speed * 0.7);
    fx.dropGear(victim, speed * 0.6, 1);
    victim.push(wayX * speed * 0.5, wayZ * speed * 0.5);
    for (let i = random.int(2, 4); i > 0; i--) {
        victim.face(victim.facing + 2);
        victim.pose(SequenceType.Ready, 0, i & 1 ? Gesture.LimpA : Gesture.LimpC);
        yield 0.08;
    }
    fx.spray(victim, CHEST + 15, 4, 200);
    yield* topple(victim, fx, wayX, wayZ, 3.2);
    fx.bleed(victim, 1, 2);
    yield* settle(victim);
}
/** The head is gone. The body does not know it yet. */
export function* losesHead(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = getThrow(victim);
    fx.tearOff(victim, [Limb.Head], speed);
    fx.scatter(victim, NECK, 2, speed * 0.6);
    fx.spray(victim, NECK, 6, speed * 0.7);
    fx.dropGear(victim, speed * 0.6, 1);
    victim.pose(SequenceType.Ready);
    victim.push(wayX * 60, wayZ * 60);
    for (let i = random.int(2, 4); i > 0; i--) {
        fx.fountain(victim, NECK, 5);
        yield 0.13;
    }
    yield* topple(victim, fx, wayX, wayZ, 1.6);
    fx.bleed(victim, 1.1, 1.8);
}
/** Thrown through the air, turning, and hits the ground hard. */
export function* hurledAway(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = getThrow(victim);
    fx.spray(victim, CHEST, 7, speed * 0.7);
    fx.dropGear(victim, speed, 1);
    yield* hurl(victim, wayX * speed, speed * random.range(0.6, 0.95), wayZ * speed, spinAlong(victim, 10));
    fx.bleed(victim, 1, 1.6);
}
/** It went off below him: up and down again, and an arm or a leg stays in the air for longer. */
export function* blownUp(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    const speed = getThrow(victim);
    const drift = speed * 0.22;
    fx.tearOff(victim, [random.pick([Limb.LeftArm, Limb.RightArm, Limb.LeftLeg, Limb.RightLeg])], speed * 1.1, HOT);
    fx.scatter(victim, 40, 3, speed);
    fx.spray(victim, 60, 8, speed);
    fx.dropGear(victim, speed * 1.2, 1);
    yield* hurl(victim, random.spread(drift), speed * random.range(1.2, 1.55), random.spread(drift), random.sign() * random.range(5, 13));
    fx.scatter(victim, 10, 2, 200);
    fx.bleed(victim, 1.2, 1.2);
}
/** Only the pressure reaches him: he is swept off his feet and slides away. */
export function* pushedOver(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = getThrow(victim);
    fx.spray(victim, CHEST, 4, 190);
    fx.dropGear(victim, speed * 0.7);
    victim.push(wayX * speed, wayZ * speed);
    victim.pose(SequenceType.Ready, 0, random.pick(LIMP));
    yield* topple(victim, fx, wayX, wayZ, 6);
    victim.friction = 700;
    victim.push(wayX * speed * 0.7, wayZ * speed * 0.7);
    fx.bleed(victim, 0.9, 2, 0.4);
    yield* settle(victim);
    yield* writhe(victim, random.int(0, 3));
}
/** Splinters hit him: he stands, looks down at himself, and sinks. */
export function* fullOfSplinters(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    for (let i = 0; i < 3; i++) {
        fx.spray(victim, random.range(40, 120), 3, 210);
        victim.pose(SequenceType.Ready, 0, random.pick([Gesture.HoldHead, Gesture.LimpD, Gesture.HoldBelly]));
        victim.shakeX = random.pick([-1, 1]);
        yield 0.05;
    }
    victim.shakeX = 0;
    fx.dropGear(victim, 70);
    victim.push(wayX * 80, wayZ * 80);
    yield* kneel(victim, random.range(0.2, 0.5), Gesture.HoldBelly);
    yield* keelOver(victim, fx, wayX, wayZ);
    fx.bleed(victim, 1.2, 2.2);
}
