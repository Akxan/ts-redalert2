import { SequenceType } from "@/game/art/SequenceType";
import { CHEST } from "../../deathPlan";
import type { DeathFx } from "../DeathFx";
import { Gesture, Lay, WAVING } from "../postures";
import { chooseLay, comeDown, crawl, keelOver, kneel, settle, stagger, topple, type Death } from "../moves";
import type { Victim } from "../Victim";
const HEAD = 125;
/** What bullets make of somebody, one after the other. */
const JERKS = [Gesture.LimpA, Gesture.WaveRight, Gesture.LimpC, Gesture.Stiff, Gesture.LimpB, Gesture.ArmsUp];
/** The hit throws him back a step and down. */
export function* knockedBack(victim: Victim, fx: DeathFx): Death {
    const { wayX, wayZ, random } = victim;
    fx.spray(victim, CHEST, 8, 260);
    fx.dropGear(victim, 170);
    victim.pose(SequenceType.Ready, 0, random.pick([Gesture.ArmsUp, Gesture.WaveLeft, Gesture.WaveRight, Gesture.LimpB]));
    const speed = random.range(230, 330);
    victim.push(wayX * speed, wayZ * speed);
    yield* topple(victim, fx, wayX, wayZ, 4.5);
    victim.push(wayX * speed * 0.6, wayZ * speed * 0.6);
    fx.bleed(victim, 1, 2.2);
    yield* settle(victim);
}
/** A bullet in the shoulder turns him around before he falls. */
export function* spunAround(victim: Victim, fx: DeathFx): Death {
    const { wayX, wayZ, random } = victim;
    const side = random.sign();
    fx.spray(victim, CHEST + 15, 6, 230);
    victim.push(wayX * 190, wayZ * 190);
    const steps = random.int(4, 7);
    for (let i = 0; i < steps; i++) {
        victim.face(victim.facing + side);
        victim.pose(i < 3 ? SequenceType.Walk : SequenceType.Down, 0, i < 3 ? Gesture.WaveLeft : Gesture.HoldShoulder);
        if (i === 2) {
            fx.spray(victim, CHEST, 3, 160);
            fx.dropGear(victim, 150);
        }
        yield 0.06;
    }
    const [x, z] = victim.ahead;
    yield* topple(victim, fx, x + wayX, z + wayZ, 3.2);
    fx.bleed(victim, 0.9, 2.4);
}
/** Sinks to his knees, stays there for a moment and falls on his face. */
export function* sinksToKnees(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    fx.spray(victim, CHEST, 6, 170);
    victim.push(wayX * 60, wayZ * 60);
    victim.pose(SequenceType.Ready, 0, Gesture.HoldBelly);
    yield 0.16;
    yield* kneel(victim, random.range(0.3, 0.75), Gesture.HoldBelly);
    fx.dropGear(victim, 40);
    fx.drip(victim, 0.8);
    const [x, z] = victim.ahead;
    const aside = random.spread(0.7);
    yield* keelOver(victim, fx, x - z * aside, z + x * aside, Lay.Belly);
    fx.bleed(victim, 1, 2.6);
}
/** Bends over the wound, limps a few steps and falls. */
export function* holdsWound(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const [aheadX, aheadZ] = victim.ahead;
    fx.spray(victim, CHEST - 15, 5, 160);
    fx.dropGear(victim, 60);
    const gesture = random.pick([Gesture.HoldBelly, Gesture.HoldBelly, Gesture.HoldShoulder]);
    const isBackwards = random.chance(0.6);
    const x = isBackwards ? wayX : aheadX;
    const z = isBackwards ? wayZ : aheadZ;
    for (let i = random.int(3, 5); i > 0; i--) {
        victim.push(x * 95, z * 95);
        victim.pose(SequenceType.Walk, i, gesture);
        victim.shakeY = -1;
        fx.drip(victim, 0.55);
        yield 0.13;
        victim.push(x * 45, z * 45);
        victim.pose(SequenceType.Walk, i + 1, gesture);
        victim.shakeY = 0;
        yield 0.1;
    }
    yield* kneel(victim, 0.16, gesture);
    yield* keelOver(victim, fx, x, z);
    fx.bleed(victim, 1, 2.6);
}
/** The legs give way, and he is a heap on the spot. */
export function* crumples(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    fx.spray(victim, CHEST, 5, 150);
    fx.dropGear(victim, 30);
    for (const stretch of [0.92, 0.76, 0.58, 0.44]) {
        victim.stretch = stretch;
        victim.shakeX = random.int(-1, 1);
        yield 0.055;
    }
    victim.shakeX = 0;
    const angle = random.next() * Math.PI * 2;
    victim.tilt = 0.25;
    yield* keelOver(victim, fx, Math.cos(angle), Math.sin(angle), random.pick([Lay.Curled, Lay.Curled, Lay.Belly]));
    fx.bleed(victim, 0.9, 2.2);
}
/** The way the game has always shown it. */
export function* fallsAsEver(victim: Victim, fx: DeathFx): Death {
    const type = victim.count(SequenceType.Die2) > 1 && victim.random.chance(0.6) ? SequenceType.Die2 : SequenceType.Die1;
    const count = victim.count(type);
    fx.spray(victim, CHEST, 7, 230);
    fx.dropGear(victim, 120, 0.4);
    for (let i = 0; i < count; i++) {
        victim.pose(type, i);
        if (i === Math.floor(count * 0.55)) {
            fx.thud(victim, 0.7);
            fx.bleed(victim, 1, 2.4);
        }
        yield 0.06;
    }
    yield* comeDown(victim);
}
/** Runs on for two steps, falls and slides over the ground. */
export function* runsOn(victim: Victim, fx: DeathFx): Death {
    const [x, z] = victim.ahead;
    fx.spray(victim, CHEST, 6, 210);
    yield* stagger(victim, x, z, 250, victim.random.range(0.18, 0.4), [Gesture.None, Gesture.WaveLeft]);
    fx.dropGear(victim, 170);
    victim.push(x * 300, z * 300);
    victim.pose(SequenceType.Walk, 0, Gesture.ArmsUp);
    yield* topple(victim, fx, x, z, 5, Lay.Belly);
    victim.friction = 560;
    victim.push(x * 270, z * 270);
    fx.bleed(victim, 1, 2.2, 0.3);
    while (victim.speed > 0) {
        fx.drip(victim, 0.7);
        yield 0.07;
    }
}
/** Falls on his belly and drags himself on for a bit, with a red trail behind him. */
export function* crawlsAway(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    fx.spray(victim, CHEST - 20, 6, 190);
    victim.push(victim.wayX * 80, victim.wayZ * 80);
    yield* kneel(victim, 0.12, Gesture.HoldBelly);
    fx.dropGear(victim, 50, 1);
    const [x, z] = victim.ahead;
    yield* keelOver(victim, fx, x, z, Lay.Belly);
    yield random.range(0.2, 0.4);
    yield* crawl(victim, fx, random.int(6, 12), 250);
    fx.bleed(victim, 0.9, 1.8);
}
/** Pulls the trigger once more while he falls. */
export function* lastShot(victim: Victim, fx: DeathFx): Death {
    const { wayX, wayZ, random } = victim;
    fx.spray(victim, CHEST, 7, 230);
    victim.push(wayX * 90, wayZ * 90);
    for (let i = random.int(2, 3); i > 0; i--) {
        victim.pose(SequenceType.Cheer, i & 1);
        fx.shootUp(victim);
        yield 0.09;
    }
    fx.dropGear(victim, 130, 1);
    yield* topple(victim, fx, wayX, wayZ, 3.4);
    fx.bleed(victim, 1, 2.2);
}
/** Stands there as if nothing had happened, then falls like a board. */
export function* fallsLikeBoard(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const [x, z] = victim.ahead;
    const isForwards = random.chance(0.65);
    fx.spray(victim, CHEST, 6, 210);
    victim.shakeX = 1;
    yield 0.05;
    victim.shakeX = 0;
    yield random.range(0.2, 0.45);
    yield* topple(victim, fx, isForwards ? x : wayX, isForwards ? z : wayZ, 1.1);
    fx.dropGear(victim, 90);
    fx.bleed(victim, 1, 2.6);
}
/** Stumbles backwards until his feet do not follow any more. */
export function* staggersBack(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    fx.spray(victim, CHEST, 7, 230);
    yield* stagger(victim, wayX, wayZ, 170, random.range(0.3, 0.55), WAVING);
    fx.drip(victim, 0.6);
    fx.dropGear(victim, 90);
    yield* topple(victim, fx, wayX, wayZ, 2.6);
    victim.push(wayX * 80, wayZ * 80);
    fx.bleed(victim, 1, 2.4);
    yield* settle(victim);
}
/** Lies on the ground already: jerks, and stays there or rolls on his side. */
export function* diesProne(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const [x, z] = victim.ahead;
    fx.spray(victim, 28, 5, 170);
    fx.dropGear(victim, 60);
    for (let i = random.int(2, 4); i > 0; i--) {
        victim.pose(SequenceType.Crawl, i);
        victim.shakeX = i & 1 ? 1 : -1;
        yield 0.06;
    }
    victim.shakeX = 0;
    if (random.chance(0.45)) {
        const side = random.sign();
        victim.push(-z * side * 120 + wayX * 60, x * side * 120 + wayZ * 60);
        victim.tilt = 0.1;
        victim.lie(x, z, Lay.Curled);
        yield 0.12;
        victim.lie(x, z, random.pick([Lay.Back, Lay.Flung]));
    }
    else {
        victim.tilt = 0.1;
        victim.lie(x, z, Lay.Belly);
    }
    fx.bleed(victim, 0.9, 2.2);
    yield* settle(victim);
}
/** One bullet after the other shakes him before he falls. */
export function* shaken(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const hits = random.int(4, 7);
    const from = random.int(0, JERKS.length - 1);
    for (let i = 0; i < hits; i++) {
        victim.push(wayX * 110, wayZ * 110);
        victim.shakeX = random.pick([-1, 1]);
        victim.shakeY = i & 1;
        if (i % 3 === 2) {
            victim.face(victim.facing + random.sign());
        }
        victim.pose(SequenceType.Ready, 0, JERKS[(from + i) % JERKS.length]);
        fx.spray(victim, random.range(45, HEAD), 3, 260);
        if (i === 2) {
            fx.dropGear(victim, 170, 0.9);
        }
        yield 0.065;
    }
    victim.shakeX = victim.shakeY = 0;
    yield* random.pick([falls, folds])(victim, fx);
    fx.bleed(victim, 1.3, 2);
    yield* settle(victim);
}
function* falls(victim: Victim, fx: DeathFx): Death {
    const { wayX, wayZ } = victim;
    victim.push(wayX * 190, wayZ * 190);
    yield* topple(victim, fx, wayX, wayZ, 3.6);
    victim.push(wayX * 110, wayZ * 110);
}
function* folds(victim: Victim, fx: DeathFx): Death {
    const [x, z] = victim.ahead;
    yield* kneel(victim, 0.1);
    yield* keelOver(victim, fx, x, z, chooseLay(victim, x, z));
}
/** All strength is gone at once. A fine red mist stands behind him. */
export function* dropsLikeSack(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    fx.mist(victim, HEAD, 1);
    fx.spray(victim, HEAD, 5, 330);
    victim.push(wayX * 70, wayZ * 70);
    yield 0.07;
    victim.stretch = 0.8;
    yield 0.05;
    victim.stretch = 0.55;
    yield 0.05;
    const aside = random.spread(1.2);
    victim.tilt = 0.4;
    yield* keelOver(victim, fx, wayX - wayZ * aside, wayZ + wayX * aside);
    fx.dropGear(victim, 40, 1);
    fx.bleed(victim, 1.1, 2);
}
