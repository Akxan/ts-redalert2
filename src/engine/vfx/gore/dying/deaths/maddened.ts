import { SequenceType } from "@/game/art/SequenceType";
import { Limb } from "../../figureCutter";
import type { DeathFx } from "../DeathFx";
import { keelOver, kneel, stagger, topple, writhe, type Death } from "../moves";
import { Gesture, WAVING } from "../postures";
import { NO_GLOW, type Victim } from "../Victim";
const HEAD = 125;
const HAZE = [1.35, 1, 1.45] as const;
/** Holds his head, which hurts more and more. */
function* suffer(victim: Victim, times: number): Death {
    const { random } = victim;
    for (let i = 0; i < times; i++) {
        victim.pose(SequenceType.Ready, 0, Gesture.HoldHead);
        victim.glow = i & 1 ? HAZE : NO_GLOW;
        victim.shakeX = random.int(-1, 1);
        yield Math.max(0.04, 0.13 - i * 0.01);
    }
    victim.glow = NO_GLOW;
    victim.shakeX = 0;
}
function burstHead(victim: Victim, fx: DeathFx): void {
    victim.lost = [Limb.Head];
    victim.pose(SequenceType.Ready, 0, Gesture.Stiff);
    fx.scatter(victim, HEAD, 5, 300);
    fx.spray(victim, HEAD, 8, 260);
    fx.mist(victim, HEAD, 1);
    fx.dropGear(victim, 260, 1);
}
/** The head bursts, and the body stays on its feet for a moment. */
export function* headBursts(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    yield* suffer(victim, random.int(6, 10));
    burstHead(victim, fx);
    for (let i = random.int(2, 5); i > 0; i--) {
        fx.fountain(victim, HEAD, 4);
        yield 0.12;
    }
    yield* topple(victim, fx, wayX, wayZ, 1.4);
    fx.bleed(victim, 1.1, 1.8);
}
/** Runs around as if he were blind before it happens. */
export function* goesMad(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    fx.dropGear(victim, 90, 1);
    for (let i = random.int(3, 5); i > 0; i--) {
        victim.face(victim.facing + random.pick([-3, -2, 2, 3]));
        const [x, z] = victim.ahead;
        yield* stagger(victim, x, z, 200, 0.18, [Gesture.HoldHead]);
        yield* suffer(victim, 2);
    }
    burstHead(victim, fx);
    fx.fountain(victim, HEAD, 6);
    yield 0.16;
    const [x, z] = victim.ahead;
    yield* topple(victim, fx, x, z, 3);
    fx.bleed(victim, 1.1, 1.8);
}
/** Goes down on his knees first. */
export function* burstsKneeling(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    yield* suffer(victim, random.int(3, 5));
    yield* kneel(victim, random.range(0.25, 0.5), Gesture.HoldHead);
    burstHead(victim, fx);
    victim.stretch = 0.7;
    fx.fountain(victim, 85, 6);
    yield 0.2;
    yield* keelOver(victim, fx, wayX, wayZ);
    fx.bleed(victim, 1.1, 1.8);
}
/** The mind goes out like a light. */
export function* goesOut(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    yield* suffer(victim, random.int(5, 9));
    victim.pose(SequenceType.Ready);
    yield random.range(0.15, 0.4);
    const [x, z] = victim.ahead;
    yield* topple(victim, fx, x, z, 1);
    fx.dropGear(victim, 50, 1);
    fx.bleed(victim, 0.4, 2);
    yield* writhe(victim, random.int(0, 3));
}
/** Fights with somebody who is not there and falls backwards. */
export function* fightsItself(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    for (let i = random.int(6, 10); i > 0; i--) {
        victim.face(victim.facing + random.int(-1, 1));
        victim.pose(SequenceType.Walk, i % 6, random.pick([...WAVING, Gesture.HoldThroat]));
        victim.shakeX = random.int(-1, 1);
        victim.shakeY = random.int(0, 1);
        yield 0.08;
    }
    victim.shakeX = victim.shakeY = 0;
    fx.dropGear(victim, 150, 1);
    const [x, z] = victim.ahead;
    yield* topple(victim, fx, -x, -z, 3);
    fx.bleed(victim, 0.4, 2);
}
