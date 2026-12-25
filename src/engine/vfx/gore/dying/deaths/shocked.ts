import { SequenceType } from "@/game/art/SequenceType";
import type { DeathFx } from "../DeathFx";
import { Gesture, Lay } from "../postures";
import { hurl, keelOver, kneel, topple, writhe, type Death } from "../moves";
import { Form, NO_GLOW, type Victim } from "../Victim";
const GLARE = [1.25, 1.6, 1.95] as const;
const DARK = [0.35, 0.4, 0.6] as const;
export const CRAMPS = [Gesture.Stiff, Gesture.ArmsUp, Gesture.LimpA, Gesture.Stiff, Gesture.HoldBelly];
/** Every other flash shows the bones. */
export function* flicker(victim: Victim, fx: DeathFx, flashes: number): Death {
    const { random } = victim;
    fx.body.shine(victim, 0.3);
    for (let i = random.int(0, 1); i < flashes; i++) {
        const isLit = i % 2 === 1;
        victim.pose(SequenceType.Ready, 0, isLit ? Gesture.None : random.pick(CRAMPS));
        victim.overlay = isLit ? fx.props.bones(victim) : undefined;
        victim.showsBones = isLit;
        victim.glow = isLit ? DARK : GLARE;
        victim.shakeX = isLit ? 0 : random.pick([-1, 1]);
        fx.body.crackle(victim, isLit ? 1 : 2);
        yield isLit ? 0.08 : 0.05;
    }
    victim.overlay = undefined;
    victim.showsBones = false;
    victim.shakeX = 0;
    victim.glow = NO_GLOW;
}
/** Black from now on, with smoke and the last sparks. */
function blacken(victim: Victim, fx: DeathFx): void {
    fx.char(victim);
    victim.smoking = 4;
    victim.remains = { burnt: true, sparks: 1.2 };
}
/** What is left of him falls together to a heap of ash. */
export function* fallsToAsh(victim: Victim, fx: DeathFx): Death {
    for (const stretch of [0.86, 0.68, 0.48, 0.3]) {
        victim.stretch = stretch;
        fx.body.dustOff(victim, 1);
        yield 0.075;
    }
    victim.stretch = 1;
    victim.palette = victim.overlay = undefined;
    victim.form = Form.Ash;
    victim.figure = fx.props.ash(victim, false);
    // His figure sinks into the ground, so that a black spot stays behind
    if (victim.doll)
        fx.body.scorch(victim);
    fx.body.dustOff(victim, 3);
    fx.dropGear(victim, 40, 1);
    yield victim.random.range(0.5, 0.8);
    victim.figure = fx.props.ash(victim, true);
    victim.remains = { flat: true };
}
/** Shakes stiffly while his bones show in the flashes, then falls like a board. */
export function* shocked(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    yield* flicker(victim, fx, random.int(7, 12));
    blacken(victim, fx);
    yield random.range(0.1, 0.3);
    const [x, z] = victim.ahead;
    const isForwards = random.chance(0.5);
    yield* topple(victim, fx, isForwards ? x : wayX, isForwards ? z : wayZ, 1.2);
    fx.dropGear(victim, 60);
    yield* writhe(victim, random.int(0, 3));
}
/** Burns up from inside. */
export function* turnsToAsh(victim: Victim, fx: DeathFx): Death {
    yield* flicker(victim, fx, victim.random.int(5, 8));
    blacken(victim, fx);
    victim.pose(SequenceType.Ready, 0, Gesture.Stiff);
    yield 0.16;
    yield* fallsToAsh(victim, fx);
    victim.smoking = 0;
}
/** The jolt throws him back. He goes on twitching on the ground. */
export function* jolted(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    yield* flicker(victim, fx, random.int(2, 4));
    fx.body.shine(victim, 0.2);
    fx.dropGear(victim, 230, 1);
    const speed = random.range(260, 420);
    yield* hurl(victim, wayX * speed, random.range(260, 420), wayZ * speed, random.spread(5));
    blacken(victim, fx);
    for (let i = random.int(3, 6); i > 0; i--) {
        fx.body.crackle(victim, 1);
        yield* writhe(victim, 1);
    }
}
/** Holds on to his weapon, sinks and curls up. */
export function* curlsUp(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    yield* flicker(victim, fx, random.int(5, 8));
    fx.body.crackle(victim, 2);
    blacken(victim, fx);
    yield* kneel(victim, random.range(0.2, 0.4), Gesture.HoldBelly);
    const angle = random.next() * Math.PI * 2;
    yield* keelOver(victim, fx, Math.cos(angle), Math.sin(angle), Lay.Curled);
    yield* writhe(victim, random.int(1, 3));
}
/** Goes on for a few stiff steps, blind and with sparks around him. */
export function* staggersBlind(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    yield* flicker(victim, fx, random.int(3, 5));
    blacken(victim, fx);
    for (let i = 0, steps = random.int(4, 7); i < steps; i++) {
        victim.face(victim.facing + random.int(-1, 1));
        const [x, z] = victim.ahead;
        victim.push(x * 130, z * 130);
        victim.pose(SequenceType.Walk, i % 6, i & 1 ? Gesture.Stiff : Gesture.HoldHead);
        victim.shakeX = i & 1;
        fx.body.crackle(victim, 1);
        yield 0.13;
    }
    victim.shakeX = 0;
    const [x, z] = victim.ahead;
    yield* topple(victim, fx, x, z, 1.6, Lay.Belly);
    fx.dropGear(victim, 60);
}
/** The clothes catch fire, and he sinks down burning. */
export function* catchesFire(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    yield* flicker(victim, fx, random.int(4, 7));
    blacken(victim, fx);
    fx.body.ignite(victim, 4);
    victim.pose(SequenceType.Ready, 0, Gesture.ArmsUp);
    yield random.range(0.2, 0.45);
    yield* kneel(victim, 0.06, Gesture.HoldHead);
    yield* keelOver(victim, fx, wayX, wayZ);
    victim.remains = { burnt: true, flames: random.range(2, 3.5) };
    fx.body.scorch(victim);
}
