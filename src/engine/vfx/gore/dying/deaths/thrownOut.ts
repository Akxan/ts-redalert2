import { SequenceType } from "@/game/art/SequenceType";
import type { DeathFx } from "../DeathFx";
import { Gesture, Lay } from "../postures";
import { crawl, hurl, keelOver, kneel, stagger, topple, writhe, type Death } from "../moves";
import type { Victim } from "../Victim";
import { EVERYTHING, getLimbs, pickLimbs, spinAlong } from "./blown";
import { runsBurning } from "./burnt";
/** Out of the hatch in a high arc, with smoke behind him. */
export function* thrownOut(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = random.range(300, 480);
    victim.smoking = 9;
    fx.dropGear(victim, speed, 1);
    if (random.chance(0.4)) {
        fx.tearOff(victim, pickLimbs(random, EVERYTHING.slice(1), 1), speed, 0.8);
    }
    yield* hurl(victim, wayX * speed * 0.8, speed * random.range(1.3, 1.8), wayZ * speed * 0.8, spinAlong(victim, 11));
    fx.bleed(victim, 0.9, 1.4);
    yield* writhe(victim, random.int(0, 2));
}
/** The same in flames. */
export function* thrownOutBurning(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = random.range(280, 430);
    fx.body.ignite(victim, 4.5, 1.2);
    fx.char(victim);
    yield* hurl(victim, wayX * speed * 0.8, speed * random.range(1.3, 1.8), wayZ * speed * 0.8, spinAlong(victim, 10));
    victim.remains = { burnt: true, flames: random.range(2, 3.5) };
    fx.body.scorch(victim);
}
/** Not much of him gets out at all. */
export function* comesOutInPieces(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = random.range(330, 450);
    fx.tearOff(victim, pickLimbs(random, getLimbs(victim), random.int(3, 5)), speed, 0.8);
    fx.scatter(victim, 60, 5, speed);
    fx.spray(victim, 70, 7, speed);
    fx.dropGear(victim, speed, 1);
    if (victim.doll) {
        // What does not fly off lands somewhere, too.
        yield* hurl(victim, wayX * speed * 0.6, speed * random.range(0.8, 1.2), wayZ * speed * 0.6, spinAlong(victim, 9));
        fx.bleed(victim, 0.7, 0.8);
        return;
    }
    victim.x += wayX * 90;
    victim.z += wayZ * 90;
    fx.bleed(victim, 0.7, 0.5, 0.3);
    victim.remains = undefined;
    yield 0;
}
/** Gets out by himself, but not far. */
export function* climbsOutBurning(victim: Victim, fx: DeathFx): Death {
    victim.faceTo(victim.wayX, victim.wayZ);
    yield* runsBurning(victim, fx);
}
/** Drags himself away from the wreck. */
export function* crawlsOut(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    victim.smoking = 4;
    victim.tilt = 0.1;
    victim.lie(wayX, wayZ, Lay.Belly);
    yield* crawl(victim, fx, random.int(9, 14), 260);
    fx.bleed(victim, 0.9, 1.8);
}
/** Stumbles out of the smoke, looks around and falls. */
export function* stumblesOut(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    victim.faceTo(wayX, wayZ);
    victim.smoking = 4;
    const [x, z] = victim.ahead;
    yield* stagger(victim, x, z, 170, random.range(0.45, 0.8), [random.pick([Gesture.HoldHead, Gesture.HoldBelly, Gesture.HoldThroat])]);
    fx.dropGear(victim, 50, 1);
    victim.pose(SequenceType.Ready);
    yield random.range(0.1, 0.35);
    if (random.chance(0.5)) {
        yield* topple(victim, fx, x, z, 1.6);
    }
    else {
        yield* kneel(victim, random.range(0.15, 0.4));
        yield* keelOver(victim, fx, x, z);
    }
    fx.bleed(victim, 0.9, 2);
}
