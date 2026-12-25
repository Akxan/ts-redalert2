import { SequenceType } from "@/game/art/SequenceType";
import type { DeathFx } from "../DeathFx";
import { Gesture, Lay } from "../postures";
import { crawl, keelOver, kneel, topple, type Death } from "../moves";
import { Form, NO_GLOW, type Victim } from "../Victim";
const SICK = [1.2, 1.3, 0.55] as const;
const LIT_THROUGH = [1.5, 1.6, 1.1] as const;
const SINKING = [0.88, 0.74, 0.6, 0.46, 0.33, 0.2];
/** Seconds of fumes from what is left. */
const FUMES = 6;
/** What his arms do while it burns in his lungs. */
const RETCHING = [Gesture.HoldBelly, Gesture.HoldThroat, Gesture.HoldBelly, Gesture.HoldHead];
/** Seconds in which all flesh has come off a figure that falls apart while one looks at it. */
const WASTING = [1.8, 2.8] as const;
/** The ray of a desolator goes through him, and his bones show in it. */
function* lightUp(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    fx.body.shine(victim, 0.3, "acid");
    for (let i = random.int(2, 4); i > 0; i--) {
        victim.pose(SequenceType.Ready, 0, random.pick([Gesture.Stiff, Gesture.ArmsUp, Gesture.LimpA]));
        victim.overlay = fx.props.bones(victim);
        victim.showsBones = true;
        victim.glow = LIT_THROUGH;
        yield random.range(0.05, 0.1);
        victim.overlay = undefined;
        victim.showsBones = false;
        victim.glow = NO_GLOW;
        yield random.range(0.04, 0.09);
    }
}
/** His skin lights up and goes out again, faster and faster. */
export function* sicken(victim: Victim, fx: DeathFx, times: number): Death {
    const { random, casualty: { attacker } } = victim;
    const pace = random.range(0.75, 1.3);
    const from = random.int(0, 1);
    victim.taint = Math.max(victim.taint, 0.4);
    if (attacker?.weapon?.rules?.isRadBeam && !victim.rot) {
        yield* lightUp(victim, fx);
    }
    for (let i = 0; i < times; i++) {
        const isLit = (i + from) % 2 === 1;
        victim.palette = isLit && i > times / 2 ? fx.props.slimy(victim) : undefined;
        victim.glow = isLit ? SICK : NO_GLOW;
        victim.taint = Math.max(victim.taint, (i + 1) / times);
        victim.shakeX = random.int(-1, 1);
        fx.body.fume(victim);
        fx.body.drip(victim, isLit ? 2 : 0);
        yield Math.max(0.05, 0.16 - i * 0.014) * pace;
    }
    victim.shakeX = 0;
    victim.glow = NO_GLOW;
    victim.palette = fx.props.slimy(victim);
}
/** Doubles up again and again. */
function* retch(victim: Victim, fx: DeathFx, times: number): Death {
    const { random } = victim;
    for (let i = 0; i < times; i++) {
        victim.pose(SequenceType.Down, 0, RETCHING[i % RETCHING.length]);
        victim.shakeX = random.sign();
        fx.body.drip(victim, 2);
        yield random.range(0.12, 0.2);
        victim.pose(SequenceType.Ready, 0, RETCHING[i % RETCHING.length]);
        victim.shakeX = 0;
        yield random.range(0.1, 0.28);
    }
}
/** From now on the flesh comes off his bones. Only somebody with a figure can show that. */
function waste({ doll, random, rot }: Victim, seconds: number = random.range(...WASTING)): number {
    return doll ? (1 - rot) / seconds : 0;
}
/** Waits until so much of him is gone. */
function* lose(victim: Victim, share: number): Death {
    while (victim.doll && victim.rot < share) {
        yield 0;
    }
}
/** Only bones in a pool of slime are left. */
function turnToPuddle(victim: Victim, fx: DeathFx): void {
    victim.palette = victim.underlay = victim.overlay = undefined;
    victim.stretch = victim.rot = 1;
    victim.form = Form.Bones;
    victim.figure = fx.props.puddle(victim);
    victim.isUpright = true;
    victim.remains = { flat: true, fumes: FUMES };
}
/** For a moment his bones stay the way he was. Then nothing holds them any more. */
function* fallToBones(victim: Victim, fx: DeathFx, seconds: number): Death {
    const { random } = victim, angle = random.next() * Math.PI * 2;
    yield* lose(victim, 1);
    fx.body.corrode(victim);
    yield seconds;
    if (victim.isUpright && !victim.doll?.isLoose) {
        yield* keelOver(victim, fx, Math.cos(angle), Math.sin(angle));
    }
    turnToPuddle(victim, fx);
    yield 0.2;
}
/** Sinks into the puddle that he becomes. */
function* sinkDown(victim: Victim, fx: DeathFx, seconds: number): Death {
    victim.rotting = waste(victim);
    yield* lose(victim, 0.4);
    for (const [i, stretch] of SINKING.entries()) {
        victim.stretch = stretch;
        victim.underlay = fx.props.slime(victim, i / (SINKING.length - 1));
        fx.body.fume(victim);
        yield seconds / SINKING.length;
    }
    if (victim.doll) {
        yield* fallToBones(victim, fx, victim.random.range(0.3, 0.9));
        return;
    }
    turnToPuddle(victim, fx);
    yield 0.2;
}
/** Sinks into himself where he stands. */
export function* melts(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    victim.pose(SequenceType.Ready, 0, random.pick([Gesture.HoldHead, Gesture.ArmsUp, Gesture.None]));
    yield* sicken(victim, fx, random.int(5, 9));
    fx.dropGear(victim, 40, 1);
    yield* sinkDown(victim, fx, random.range(0.7, 1.1));
}
/** Goes down on his knees before he dissolves. */
export function* meltsKneeling(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    yield* sicken(victim, fx, random.int(3, 5));
    fx.dropGear(victim, 40, 1);
    yield* kneel(victim, random.range(0.2, 0.5), Gesture.HoldHead);
    yield* sinkDown(victim, fx, random.range(0.5, 0.8));
}
/** Falls and dissolves on the ground. */
export function* meltsLying(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    yield* sicken(victim, fx, random.int(3, 6));
    victim.push(wayX * 80, wayZ * 80);
    yield* topple(victim, fx, wayX, wayZ, 2, random.pick([Lay.Back, Lay.Curled, Lay.Flung]));
    fx.dropGear(victim, 60);
    yield* dissolve(victim, fx, random.range(0.7, 1.1));
}
/** Tries to get away, with less and less of him. */
export function* meltsCrawling(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    yield* sicken(victim, fx, 3);
    fx.dropGear(victim, 60, 1);
    yield* kneel(victim, 0.1, Gesture.HoldThroat);
    const [x, z] = victim.ahead;
    yield* keelOver(victim, fx, x, z, Lay.Belly);
    victim.rotting = waste(victim);
    for (let i = random.int(2, 4); i > 0; i--) {
        yield* crawl(victim, fx, 2, 240);
        fx.body.fume(victim);
    }
    yield* dissolve(victim, fx, 0.7);
}
/** Trembles, swells with light and bursts. */
export function* burstsGreen(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    victim.pose(SequenceType.Ready, 0, Gesture.HoldBelly);
    yield* sicken(victim, fx, random.int(5, 8));
    victim.pose(SequenceType.Ready, 0, Gesture.Stiff);
    yield* sicken(victim, fx, 3);
    victim.glow = [1.6, 2, 1.2];
    fx.body.shine(victim, 0.25, "acid");
    yield 0.06;
    victim.glow = NO_GLOW;
    fx.body.splashSlime(victim, 14);
    fx.body.fume(victim, 3);
    fx.dropGear(victim, 260, 1);
    if (victim.doll) {
        // What was inside of him still stands there for a blink.
        victim.rot = 1;
        yield* fallToBones(victim, fx, 0.16);
        return;
    }
    turnToPuddle(victim, fx);
    yield 0.3;
}
/** Holds on to himself and tips over like a plant without water. */
export function* wilts(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    victim.pose(SequenceType.Down, 0, Gesture.HoldBelly);
    yield* sicken(victim, fx, random.int(4, 7));
    const angle = random.next() * Math.PI * 2;
    yield* keelOver(victim, fx, Math.cos(angle), Math.sin(angle), Lay.Curled);
    yield* dissolve(victim, fx, random.range(0.8, 1.2));
}
/** Goes on and on, while more and more of him stays behind on the way, until it is only his bones that walk. */
export function* walksToBones(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    yield* retch(victim, fx, random.int(1, 2));
    yield* sicken(victim, fx, 3);
    fx.dropGear(victim, 40, 1);
    victim.rotting = waste(victim, random.range(1.7, 2.3));
    for (let i = random.int(0, 5), rest = random.int(2, 4); rest > 0; i++) {
        if (random.chance(0.3)) {
            victim.face(victim.facing + random.sign());
        }
        const [x, z] = victim.ahead;
        victim.push(x * 85, z * 85);
        victim.pose(SequenceType.Walk, i % 6, i % 6 < 3 ? Gesture.LimpB : Gesture.HoldBelly);
        rest -= victim.rot < 1 && victim.doll ? 0 : 1;
        yield 0.14;
    }
    fx.body.corrode(victim);
    const [x, z] = victim.ahead;
    yield* topple(victim, fx, x, z, 1.3, Lay.Belly);
    turnToPuddle(victim, fx);
    yield 0.2;
}
/** Holds his head, on his knees, until nothing but his bones holds it. */
export function* kneelsAsBones(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    victim.pose(SequenceType.Ready, 0, Gesture.HoldHead);
    yield* sicken(victim, fx, random.int(3, 5));
    fx.dropGear(victim, 40, 1);
    yield* kneel(victim, random.range(0.1, 0.3), Gesture.HoldHead);
    victim.rotting = waste(victim, random.range(1.4, 2.2));
    yield* fallToBones(victim, fx, random.range(0.8, 1.5));
}
/** The slime below somebody who lies there spreads, and more of it wells up until it covers him. */
export function* dissolve(victim: Victim, fx: DeathFx, seconds: number): Death {
    victim.palette = fx.props.slimy(victim);
    if (victim.doll) {
        victim.rotting = waste(victim);
        yield* lose(victim, 1);
        fx.body.corrode(victim);
        turnToPuddle(victim, fx);
        return;
    }
    for (let time = 0; time < seconds; time += yield 0) {
        const growth = time / seconds;
        victim.underlay = fx.props.slime(victim, Math.min(1, growth + 0.2));
        victim.overlay = growth > 0.3 ? fx.props.slime(victim, (growth - 0.3) / 0.7) : undefined;
        if (victim.random.chance(0.12)) {
            fx.body.fume(victim);
        }
    }
    turnToPuddle(victim, fx);
}
