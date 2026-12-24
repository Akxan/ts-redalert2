import { SequenceType } from "@/game/art/SequenceType";
import { Limb } from "../../figureCutter";
import type { DeathFx } from "../DeathFx";
import { Gesture, Lay } from "../postures";
import { keelOver, kneel, settle, topple, writhe, type Death } from "../moves";
import type { Victim } from "../Victim";
import { LEGS } from "./blown";
const THROAT = 118;
const FLOOR = 14;
/** The jump throws him down, on his back or to one side. */
function* bringDown(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const aside = random.spread(1);
    fx.spray(victim, 95, 5, 190);
    victim.pose(SequenceType.Ready, 0, random.pick([Gesture.ArmsUp, Gesture.WaveLeft, Gesture.WaveRight, Gesture.HoldThroat]));
    victim.push(wayX * 260, wayZ * 260);
    yield* topple(victim, fx, wayX - wayZ * aside, wayZ + wayX * aside, random.range(4, 7));
    victim.push(wayX * 90, wayZ * 90);
    fx.dropGear(victim, 170);
}
/** Teeth shake him to and fro. */
function* shake(victim: Victim, fx: DeathFx, times: number): Death {
    const { headX, headZ, lay, random } = victim;
    for (let i = 0; i < times; i++) {
        const side = i & 1 ? 1 : -1;
        victim.push(-headZ * side * 150, headX * side * 150);
        victim.lie(headX, headZ, i & 1 ? lay : Lay.Curled);
        victim.shakeY = i & 1;
        fx.spray(victim, FLOOR, 3, random.range(140, 230));
        fx.drip(victim, 0.9);
        yield random.range(0.08, 0.13);
    }
    victim.shakeY = 0;
    victim.lie(headX, headZ, lay);
}
/** Thrown down and torn. */
export function* mauled(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    yield* bringDown(victim, fx);
    yield* shake(victim, fx, random.int(4, 8));
    fx.bleed(victim, 1.1, 1.8);
    yield* writhe(victim, random.int(0, 2));
}
/** An arm stays between the teeth. */
export function* armTorn(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    yield* bringDown(victim, fx);
    yield* shake(victim, fx, random.int(3, 5));
    fx.tearOff(victim, [random.pick([Limb.LeftArm, Limb.RightArm])], 230);
    fx.scatter(victim, FLOOR, 2, 190);
    victim.lie(victim.headX, victim.headZ);
    fx.bleed(victim, 1.2, 1.8);
    yield* writhe(victim, random.int(2, 4));
}
/** Bitten in the throat: he holds it with both hands, and it does not help. */
export function* throatTorn(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    fx.spray(victim, THROAT, 6, 210);
    for (let i = random.int(4, 7); i > 0; i--) {
        victim.push(wayX * 60, wayZ * 60);
        victim.pose(i & 1 ? SequenceType.Down : SequenceType.Ready, 0, Gesture.HoldThroat);
        fx.fountain(victim, THROAT, 2);
        fx.drip(victim, 0.7);
        yield 0.12;
    }
    fx.dropGear(victim, 40, 1);
    yield* kneel(victim, random.range(0.15, 0.4));
    fx.fountain(victim, 60, 2);
    const [x, z] = victim.ahead;
    yield* keelOver(victim, fx, x, z);
    fx.bleed(victim, 1.2, 1.8);
}
/** Pulled over the ground by a leg. */
export function* draggedOff(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    yield* bringDown(victim, fx);
    yield* settle(victim);
    yield 0.1;
    const { headX, headZ } = victim;
    for (let i = random.int(6, 11); i > 0; i--) {
        // By jerks, feet first.
        victim.push(-headX * 190, -headZ * 190);
        victim.shakeY = i & 1;
        fx.drip(victim, 1);
        yield 0.12;
    }
    victim.shakeY = 0;
    fx.bleed(victim, 1.1, 1.6);
    yield* settle(victim);
}
/** One cut after the other, and with each something of him is gone. */
export function* shredded(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const order = random.chance(0.5) ? [Limb.LeftArm, Limb.RightArm, Limb.Head] : [Limb.RightArm, Limb.Head, Limb.LeftArm];
    fx.dropGear(victim, 220, 1);
    for (const limb of order) {
        fx.tearOff(victim, [limb], 260);
        fx.scatter(victim, 90, 2, 260);
        fx.spray(victim, random.range(60, 120), 5, 250);
        victim.face(victim.facing + random.int(-2, 2));
        victim.pose(SequenceType.Ready, 0, random.pick([Gesture.LimpA, Gesture.LimpC, Gesture.Stiff]));
        victim.shakeX = random.sign();
        yield random.range(0.12, 0.2);
    }
    victim.shakeX = 0;
    fx.fountain(victim, 115, 4);
    yield* topple(victim, fx, wayX, wayZ, 2);
    fx.bleed(victim, 1.2, 1.4);
}
/** Cut off his legs from below. */
export function* mownDown(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    fx.tearOff(victim, LEGS, 280);
    fx.scatter(victim, 25, 3, 270);
    fx.spray(victim, 30, 7, 280);
    fx.dropGear(victim, 170);
    victim.tilt = 0.5;
    yield* keelOver(victim, fx, -wayX, -wayZ, Lay.Belly);
    fx.bleed(victim, 1.3, 1.6);
    yield* writhe(victim, random.int(3, 6));
}
