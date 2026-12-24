import { SequenceType } from "@/game/art/SequenceType";
import { Limb } from "../../figureCutter";
import type { DeathFx } from "../DeathFx";
import { hurl, keelOver, stagger, topple, type Death } from "../moves";
import { NO_GLOW, type Victim } from "../Victim";
import { EVERYTHING, getThrow, pickLimbs, spinAlong } from "./blown";
const FLASH = [1.6, 1.7, 1.8] as const;
/** Jerks and throws sparks. */
function* malfunction(victim: Victim, fx: DeathFx, times: number): Death {
    const { random } = victim;
    victim.smoking = 7;
    for (let i = 0; i < times; i++) {
        victim.face(victim.facing + random.int(-1, 1));
        victim.pose(random.pick([SequenceType.Walk, SequenceType.Ready, SequenceType.Down]), 0);
        victim.glow = i & 1 ? FLASH : NO_GLOW;
        victim.shakeX = random.int(-1, 1);
        fx.body.crackle(victim, 2);
        yield random.range(0.05, 0.11);
    }
    victim.glow = NO_GLOW;
    victim.shakeX = 0;
}
/** The current goes out, and it falls like a tin. */
export function* shutsDown(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    yield* malfunction(victim, fx, random.int(3, 7));
    yield random.range(0.1, 0.4);
    const [x, z] = victim.ahead;
    const isForwards = random.chance(0.5);
    yield* topple(victim, fx, isForwards ? x : wayX, isForwards ? z : wayZ, 1);
    victim.remains = { sparks: 1.6 };
}
/** Blows up from inside. */
export function* blowsUp(victim: Victim, fx: DeathFx): Death {
    const { kit } = fx.ctx;
    yield* malfunction(victim, fx, victim.random.int(2, 6));
    const { x, y, z } = victim;
    kit.burst(kit.fireball, 2, x, y + 70, z, 60, 90);
    kit.flash(x, y + 60, z, 230, "fire", 0.25);
    fx.tearOff(victim, EVERYTHING, 380);
    fx.body.glint(victim, 8, 70);
    victim.remains = undefined;
}
/** A leg or an arm comes off, and it goes on without it for a moment. */
export function* losesParts(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    fx.tearOff(victim, pickLimbs(random, EVERYTHING.slice(1), random.int(1, 2)), 250);
    fx.body.glint(victim, 5, 80);
    yield* malfunction(victim, fx, random.int(2, 4));
    const [x, z] = victim.ahead;
    yield* stagger(victim, x, z, 90, 0.3);
    yield* topple(victim, fx, x, z, 2);
    victim.remains = { sparks: 1.6 };
}
/** The knees give way under the weight. */
export function* collapses(victim: Victim, fx: DeathFx): Death {
    yield* malfunction(victim, fx, victim.random.int(2, 5));
    for (const stretch of [0.85, 0.65, 0.5]) {
        victim.stretch = stretch;
        yield 0.06;
    }
    victim.tilt = 0.3;
    yield* keelOver(victim, fx, victim.wayX, victim.wayZ);
    victim.remains = { sparks: 2 };
}
export function* machineHurled(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = getThrow(victim);
    fx.tearOff(victim, [random.pick([Limb.LeftArm, Limb.LeftLeg, Limb.Head])], speed);
    fx.body.glint(victim, 6, 70);
    victim.smoking = 10;
    yield* hurl(victim, wayX * speed, speed * random.range(0.6, 0.9), wayZ * speed, spinAlong(victim, 9));
    victim.remains = { sparks: 1.6 };
}
/** Below a tank. */
export function* scrapped(victim: Victim, fx: DeathFx): Death {
    fx.tearOff(victim, [Limb.Head, Limb.LeftArm, Limb.RightLeg], 260);
    fx.body.glint(victim, 9, 20);
    fx.crush(victim);
    fx.char(victim);
    victim.remains = { flat: true, sparks: 1 };
    yield 0.1;
}
