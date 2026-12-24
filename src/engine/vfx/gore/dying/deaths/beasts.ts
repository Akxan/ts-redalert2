import { SequenceType } from "@/game/art/SequenceType";
import { Limb } from "../../figureCutter";
import type { DeathFx } from "../DeathFx";
import { comeDown, hurl, settle, stagger, writhe, type Death } from "../moves";
import { NO_GLOW, type Victim } from "../Victim";
import { getThrow, spinAlong } from "./blown";
import { dissolve } from "./melted";
const SIDE = 45;
const HEAD = Limb.Head;
const LEG = Limb.LeftLeg;
/** Falls the way the game shows it, one way or the other. */
export function* dropsOnSide(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    const falls = [SequenceType.Die1, SequenceType.Die2].filter((type) => victim.count(type) > 1);
    if (falls.length) {
        const type = random.pick(falls);
        const count = victim.count(type);
        const pause = random.range(0.045, 0.07);
        for (let i = 0; i < count; i++) {
            victim.pose(type, i);
            if (i === count >> 1) {
                fx.thud(victim, 0.6);
            }
            yield pause;
        }
        yield* comeDown(victim);
        return;
    }
    for (const stretch of [0.85, 0.7]) {
        victim.stretch = stretch;
        yield 0.06;
    }
    victim.lie(random.sign(), 0);
    fx.thud(victim, 0.6);
}
export function* beastFalls(victim: Victim, fx: DeathFx): Death {
    const { wayX, wayZ } = victim;
    fx.spray(victim, SIDE, 6, 210);
    victim.push(wayX * 90, wayZ * 90);
    yield* dropsOnSide(victim, fx);
    fx.bleed(victim, 0.8, 2);
}
/** The hit throws it over, and it slides on. */
export function* beastTumbles(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    fx.spray(victim, SIDE, 7, 240);
    yield* hurl(victim, wayX * 260, random.range(170, 260), wayZ * 260, spinAlong(victim, 13));
    fx.bleed(victim, 0.8, 1.8);
    yield* writhe(victim, random.int(1, 3));
}
/** Goes on for a few steps, lower and lower, and lies down. */
export function* beastLimps(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    fx.spray(victim, SIDE, 5, 190);
    for (let i = 0, steps = random.int(5, 9); i < steps; i++) {
        const [x, z] = victim.ahead;
        const speed = i & 1 ? 40 : 130;
        victim.push(x * speed, z * speed);
        victim.pose(SequenceType.Walk, i % 6);
        victim.stretch = 1 - (i & 1) * 0.1;
        fx.drip(victim, 0.6);
        yield 0.12;
    }
    victim.stretch = 1;
    for (let i = 0, count = Math.min(victim.count(SequenceType.Down), 6); i < count; i++) {
        victim.pose(SequenceType.Down, i);
        yield 0.07;
    }
    yield random.range(0.1, 0.4);
    yield* dropsOnSide(victim, fx);
    fx.bleed(victim, 0.8, 2);
}
/** Turns after its own wound before it falls. */
export function* beastTurns(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    const side = random.sign();
    fx.spray(victim, SIDE, 5, 190);
    for (let i = 0, steps = random.int(5, 10); i < steps; i++) {
        victim.face(victim.facing + side);
        victim.pose(SequenceType.Walk, i % 6);
        fx.drip(victim, 0.5);
        yield 0.07;
    }
    yield* dropsOnSide(victim, fx);
    fx.bleed(victim, 0.8, 2);
}
export function* beastHurled(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const speed = getThrow(victim);
    if (random.chance(0.6)) {
        fx.tearOff(victim, [LEG], speed, 0.5);
    }
    fx.scatter(victim, SIDE, 3, speed);
    fx.spray(victim, SIDE, 7, speed * 0.7);
    yield* hurl(victim, wayX * speed * 0.8, speed * random.range(0.7, 1.1), wayZ * speed * 0.8, spinAlong(victim, 11));
    fx.bleed(victim, 0.8, 1.4);
}
export function* beastTorn(victim: Victim, fx: DeathFx): Death {
    const speed = getThrow(victim);
    fx.tearOff(victim, [Limb.Torso, HEAD, LEG, Limb.LeftArm], speed, 0.5);
    fx.scatter(victim, SIDE, 6, speed);
    fx.spray(victim, SIDE, 10, speed);
    fx.bleed(victim, 1, 0.5);
    victim.remains = undefined;
    yield 0;
}
/** Runs as fast as it can, which only makes the flames larger. */
export function* beastBurns(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    fx.body.ignite(victim, 5, 1.1);
    for (let i = 0, legs = random.int(2, 5); i < legs; i++) {
        victim.face(victim.facing + random.pick([-2, -1, 1, 2]));
        const [x, z] = victim.ahead;
        yield* stagger(victim, x, z, 380, 0.28);
        if (i) {
            fx.char(victim);
        }
    }
    fx.char(victim);
    yield* dropsOnSide(victim, fx);
    victim.remains = { burnt: true, flames: random.range(2.5, 5) };
    fx.body.scorch(victim);
}
export function* beastBurnsHere(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    fx.body.ignite(victim, 5, 1.2);
    yield random.range(0.15, 0.4);
    fx.char(victim);
    yield* dropsOnSide(victim, fx);
    victim.remains = { burnt: true, flames: random.range(2.5, 5) };
    yield* writhe(victim, random.int(1, 3));
    fx.body.scorch(victim);
}
export function* beastShocked(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    fx.body.shine(victim, 0.3);
    victim.face(random.chance(0.5) ? 6 : 2);
    for (let i = random.int(0, 1), flashes = random.int(6, 12); i < flashes; i++) {
        const isLit = i % 2 === 1;
        victim.pose(SequenceType.Ready);
        victim.overlay = isLit ? fx.props.bones(victim) : undefined;
        victim.showsBones = isLit;
        victim.glow = isLit ? [0.35, 0.4, 0.6] : [1.25, 1.6, 1.95];
        victim.shakeX = random.int(-1, 1);
        fx.body.crackle(victim, 1);
        yield 0.06;
    }
    victim.overlay = undefined;
    victim.showsBones = false;
    victim.glow = NO_GLOW;
    victim.shakeX = 0;
    fx.char(victim);
    victim.smoking = 8;
    victim.remains = { burnt: true, sparks: 1.2 };
    if (random.chance(0.5)) {
        yield* hurl(victim, wayX * 200, 260, wayZ * 200, spinAlong(victim, 9));
    }
    else {
        yield* dropsOnSide(victim, fx);
    }
}
export function* beastMelts(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    for (let i = random.int(3, 6); i > 0; i--) {
        victim.palette = i & 1 ? undefined : fx.props.slimy(victim);
        victim.shakeX = random.int(-1, 1);
        victim.taint = Math.max(victim.taint, 1 / i);
        fx.body.fume(victim);
        yield 0.1;
    }
    victim.shakeX = 0;
    victim.palette = fx.props.slimy(victim);
    if (random.chance(0.6)) {
        yield* dropsOnSide(victim, fx);
    }
    yield* dissolve(victim, fx, 0.8);
}
/** Below a tank. */
export function* beastFlattened(victim: Victim, fx: DeathFx): Death {
    fx.squeeze(victim, [LEG, HEAD, Limb.LeftArm], 300);
    fx.flatten(victim, 1);
    yield 0.1;
}
/** Out of the air or out of a wreck. */
export function* beastDrops(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ, y } = victim;
    const isHigh = y - fx.ctx.ground.floorY(victim.x, victim.z, y) > SIDE;
    yield* hurl(victim, wayX * 150, isHigh ? 0 : random.range(300, 500), wayZ * 150, random.spread(8));
    fx.bleed(victim, 0.8, 1.4);
    yield* settle(victim);
}
