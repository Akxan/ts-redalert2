import { SequenceType } from "@/game/art/SequenceType";
import type { DeathFx } from "../DeathFx";
import { Gesture, Lay, WAVING } from "../postures";
import { crawl, hurl, keelOver, kneel, settle, topple, writhe, type Death } from "../moves";
import type { Victim } from "../Victim";
import { getThrow, spinAlong } from "./blown";
const STEP_SECONDS = 0.075;
/** Seconds of small flames on a body. */
const BURNING = 5;
/** Lies there black, and small flames go on for some seconds. */
function* burnOut(victim: Victim, fx: DeathFx): Death {
    fx.char(victim);
    victim.remains = { burnt: true, flames: victim.random.range(2.5, BURNING) };
    victim.burning = 0.7;
    yield* writhe(victim, victim.random.int(1, 4));
    yield* settle(victim);
    fx.body.scorch(victim);
}
/** Steps in flames, with waving arms. `turn` says where he turns before each of them. */
function* run(victim: Victim, fx: DeathFx, steps: number, speed: number, turn: (step: number) => number): Death {
    for (let i = 0; i < steps; i++) {
        victim.face(victim.facing + turn(i));
        const [x, z] = victim.ahead;
        victim.push(x * speed, z * speed);
        victim.pose(SequenceType.Walk, i % 6, WAVING[(i >> 1) % WAVING.length]);
        victim.shakeY = i & 1;
        if (i === Math.floor(steps * 0.55)) {
            fx.char(victim);
        }
        yield STEP_SECONDS;
    }
    victim.shakeY = 0;
}
/** Runs a few steps in flames, here and there, then falls. */
export function* runsBurning(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    fx.body.ignite(victim, BURNING);
    yield* run(victim, fx, random.int(9, 19), 330, () => (random.chance(0.3) ? random.pick([-2, -1, 1, 2]) : 0));
    const [x, z] = victim.ahead;
    if (random.chance(0.5)) {
        yield* topple(victim, fx, x, z, 4, Lay.Belly);
    }
    else {
        yield* kneel(victim, 0.2);
        yield* keelOver(victim, fx, x, z, Lay.Belly);
    }
    yield* burnOut(victim, fx);
}
/** Runs in a circle and does not know where to go. */
export function* circlesBurning(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const side = random.sign();
    fx.body.ignite(victim, BURNING, 1.2);
    yield* run(victim, fx, random.int(11, 18), 260, (step) => (step % 2 ? side : 0));
    yield* topple(victim, fx, wayX, wayZ, 3, Lay.Flung);
    yield* burnOut(victim, fx);
}
/** Throws himself down and rolls, which does not help any more. */
export function* rollsBurning(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    fx.body.ignite(victim, BURNING);
    const [x, z] = victim.ahead;
    victim.push(x * 200, z * 200);
    yield 0.18;
    yield* topple(victim, fx, x, z, 5, Lay.Belly);
    let side = random.sign();
    for (let i = 0, turns = random.int(5, 9); i < turns; i++) {
        if (i === Math.ceil(turns / 2)) {
            side = -side;
            fx.char(victim);
        }
        victim.push(-z * side * 190, x * side * 190);
        victim.lie(x, z, [Lay.Curled, Lay.Back, Lay.Curled, Lay.Belly][i & 3]);
        yield 0.12;
    }
    yield* burnOut(victim, fx);
}
/** Stands in the flames with raised arms until his knees give way. */
export function* standsBurning(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    fx.body.ignite(victim, BURNING, 1.3);
    for (let i = 0, count = random.int(6, 11); i < count; i++) {
        victim.pose(SequenceType.Ready, 0, WAVING[i % WAVING.length]);
        victim.shakeX = random.pick([-1, 0, 1]);
        if (i === 4) {
            fx.char(victim);
        }
        yield 0.09;
    }
    victim.shakeX = 0;
    yield* kneel(victim, random.range(0.25, 0.5), Gesture.ArmsUp);
    const [x, z] = victim.ahead;
    yield* keelOver(victim, fx, x, z);
    yield* burnOut(victim, fx);
}
/** The fire takes his breath at once: he falls and burns where he lies. */
export function* fallsBurning(victim: Victim, fx: DeathFx): Death {
    const { wayX, wayZ } = victim;
    fx.body.ignite(victim, BURNING, 1.2);
    victim.pose(SequenceType.Ready, 0, Gesture.ArmsUp);
    victim.push(wayX * 170, wayZ * 170);
    yield* topple(victim, fx, wayX, wayZ, 3);
    yield* burnOut(victim, fx);
}
/** Falls on his belly and tries to get out of the fire. */
export function* crawlsBurning(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    fx.body.ignite(victim, BURNING);
    yield* kneel(victim, 0.15, Gesture.ArmsUp);
    const [x, z] = victim.ahead;
    yield* keelOver(victim, fx, x, z, Lay.Belly);
    yield* crawl(victim, fx, random.int(3, 5), 250);
    fx.char(victim);
    yield* crawl(victim, fx, random.int(3, 6), 190);
    yield* burnOut(victim, fx);
}
/** A burning body flies through the air and draws a trail of smoke. */
export function* hurledBurning(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = getThrow(victim);
    fx.body.ignite(victim, BURNING, 1.2);
    fx.char(victim);
    fx.dropGear(victim, speed);
    yield* hurl(victim, wayX * speed, speed * random.range(0.8, 1.2), wayZ * speed, spinAlong(victim, 9));
    yield* burnOut(victim, fx);
}
