import { SequenceType } from "@/game/art/SequenceType";
import type { DeathFx } from "../DeathFx";
import { Gesture, Lay } from "../postures";
import { crawl, keelOver, kneel, topple, type Death } from "../moves";
import { Form, NO_GLOW, type Victim } from "../Victim";
const SICK = [0.95, 1.5, 0.75] as const;
const SINKING = [0.88, 0.74, 0.6, 0.46, 0.33, 0.2];
/** Seconds of green fumes from what is left. */
const FUMES = 3.5;
/** The colour of his skin and clothes comes and goes, faster and faster. */
export function* sicken(victim: Victim, fx: DeathFx, times: number): Death {
    const { random } = victim;
    const pace = random.range(0.75, 1.3);
    const from = random.int(0, 1);
    for (let i = 0; i < times; i++) {
        const isGreen = (i + from) % 2 === 1;
        victim.palette = isGreen && i > times / 2 ? fx.props.slimy(victim) : undefined;
        victim.glow = isGreen ? SICK : NO_GLOW;
        victim.shakeX = random.int(-1, 1);
        fx.body.fume(victim);
        yield Math.max(0.05, 0.16 - i * 0.014) * pace;
    }
    victim.shakeX = 0;
    victim.glow = NO_GLOW;
    victim.palette = fx.props.slimy(victim);
}
/** Only bones in a green puddle are left. */
function turnToPuddle(victim: Victim, fx: DeathFx): void {
    victim.palette = victim.underlay = victim.overlay = undefined;
    victim.stretch = 1;
    victim.form = Form.Bones;
    victim.figure = fx.props.puddle(victim);
    victim.isUpright = true;
    victim.remains = { flat: true, fumes: FUMES };
}
/** Sinks into the puddle that he becomes. */
function* sinkDown(victim: Victim, fx: DeathFx, seconds: number): Death {
    for (const [i, stretch] of SINKING.entries()) {
        victim.stretch = stretch;
        victim.underlay = fx.props.slime(victim, i / (SINKING.length - 1));
        fx.body.fume(victim);
        yield seconds / SINKING.length;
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
    yield 0.06;
    victim.glow = NO_GLOW;
    fx.body.splashSlime(victim, 14);
    fx.body.fume(victim, 3);
    fx.dropGear(victim, 260, 1);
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
/** The slime below somebody who lies there spreads, and more of it wells up until it covers him. */
export function* dissolve(victim: Victim, fx: DeathFx, seconds: number): Death {
    victim.palette = fx.props.slimy(victim);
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
