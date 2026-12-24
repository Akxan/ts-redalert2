import { SequenceType } from "@/game/art/SequenceType";
import type { DeathFx } from "../DeathFx";
import { Gesture, Lay } from "../postures";
import { keelOver, kneel, stagger, topple, writhe, type Death } from "../moves";
import type { Victim } from "../Victim";
const PALE = [0.92, 1.12, 0.84] as const;
/** Bends down and up again. */
function* cough(victim: Victim, fx: DeathFx, times: number): Death {
    const { random } = victim;
    victim.glow = PALE;
    for (let i = 0; i < times; i++) {
        victim.pose(SequenceType.Down, 0, Gesture.HoldThroat);
        victim.shakeY = -1;
        fx.body.fume(victim);
        yield random.range(0.1, 0.17);
        victim.shakeY = 0;
        victim.pose(SequenceType.Walk, random.int(0, 5), Gesture.HoldThroat);
        victim.shakeX = random.int(-1, 1);
        yield random.range(0.07, 0.13);
    }
    victim.shakeX = 0;
}
/** Coughs, sinks to his knees and falls on his face. */
export function* coughs(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    yield* cough(victim, fx, random.int(3, 5));
    fx.dropGear(victim, 40, 1);
    yield* kneel(victim, random.range(0.25, 0.5));
    const [x, z] = victim.ahead;
    yield* keelOver(victim, fx, x, z, Lay.Belly);
    yield* writhe(victim, random.int(1, 3));
}
/** Staggers around and does not find any air. */
export function* gasps(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    victim.glow = PALE;
    fx.dropGear(victim, 60, 1);
    for (let i = random.int(3, 5); i > 0; i--) {
        victim.face(victim.facing + random.pick([-2, -1, 1, 2]));
        const [x, z] = victim.ahead;
        yield* stagger(victim, x, z, 110, 0.18, [Gesture.HoldThroat]);
        victim.pose(SequenceType.Ready, 0, Gesture.ArmsUp);
        fx.body.fume(victim);
        yield 0.09;
    }
    const [x, z] = victim.ahead;
    yield* topple(victim, fx, -x, -z, 2, Lay.Flung);
    yield* writhe(victim, random.int(3, 6));
}
/** Falls at once and fights for air on the ground. */
export function* convulses(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    victim.glow = PALE;
    fx.dropGear(victim, 60);
    yield* topple(victim, fx, wayX, wayZ, 2.6, Lay.Back);
    const { headX, headZ } = victim;
    for (let i = random.int(4, 8); i > 0; i--) {
        victim.lie(headX, headZ, random.pick([Lay.Back, Lay.Curled, Lay.Flung]));
        victim.shakeX = random.int(-1, 1);
        fx.body.fume(victim);
        yield random.range(0.1, 0.18);
    }
    victim.shakeX = 0;
    victim.lie(headX, headZ, random.pick([Lay.Curled, Lay.Back]));
}
