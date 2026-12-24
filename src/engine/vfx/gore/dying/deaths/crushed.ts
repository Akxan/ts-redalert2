import type { DeathFx } from "../DeathFx";
import { Limb } from "../../figureCutter";
import { Lay } from "../postures";
import { crawl, hurl, settle, topple, writhe, type Death } from "../moves";
import type { Victim } from "../Victim";
import { EVERYTHING, LEGS, pickLimbs } from "./blown";
/** World units between the middle of a vehicle and one of its tracks. */
const TRACK = 52;
/** So close to its middle and he is below it. */
const UNDER = 95;
/** Seconds after which it is there or will not come any more. */
const PATIENCE = 0.7;
/** Speed at which the weight presses everything out. */
const PRESSURE = 330;
/** Blood below somebody who is pressed flat, 1 = what a body loses. */
const LOSS = 1.3;
const ENDS = [Limb.LeftArm, Limb.RightArm, Limb.LeftLeg, Limb.RightLeg, Limb.Head];
/** The match kills whoever is in a cell as soon as a tank enters it, so it still has to come. */
function* awaitTracks(victim: Victim): Death {
    const { vehicle } = victim.casualty;
    let last = Infinity;
    for (let time = 0; vehicle?.isSpawned && time < PATIENCE; time += yield 0) {
        const { x, z } = vehicle.position.worldPosition;
        const distance = Math.hypot(x - victim.x, z - victim.z);
        if (distance < UNDER || distance > last) {
            return;
        }
        last = distance;
    }
}
/** The bow hits him and pushes him over. */
function* bumped(victim: Victim, fx: DeathFx): Death {
    const { wayX, wayZ } = victim;
    fx.dropGear(victim, 170);
    victim.push(wayX * 210, wayZ * 210);
    yield* topple(victim, fx, wayX, wayZ, 6);
}
/** Burst by the weight: limbs and blood shoot out to both sides. */
export function* flattened(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    if (random.chance(0.6)) {
        yield* bumped(victim, fx);
    }
    yield* awaitTracks(victim);
    fx.squeeze(victim, pickLimbs(random, ENDS, random.int(2, 5)), PRESSURE);
    fx.flatten(victim, LOSS);
    yield 0.1;
}
/** Nothing whole is left. */
export function* burstsUnderTracks(victim: Victim, fx: DeathFx): Death {
    yield* awaitTracks(victim);
    fx.squeeze(victim, EVERYTHING, PRESSURE * 1.2);
    fx.spray(victim, 20, 9, PRESSURE);
    fx.dropGear(victim, 280, 1);
    fx.flatten(victim, LOSS);
    yield 0.1;
}
/** The track takes him along and leaves him bit by bit. */
export function* pulledAlong(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const { vehicle } = victim.casualty;
    const side = random.sign() * TRACK;
    yield* bumped(victim, fx);
    yield* awaitTracks(victim);
    fx.squeeze(victim, pickLimbs(random, ENDS, 2), PRESSURE);
    fx.flatten(victim, LOSS);
    let left = random.range(180, 420);
    let idle = 0;
    let sinceDrop = 0;
    while (vehicle?.isSpawned && left > 0 && idle < 0.4) {
        const { x, z } = vehicle.position.worldPosition;
        // Below the rear end of one track.
        const toX = x - wayX * TRACK - wayZ * side;
        const toZ = z - wayZ * TRACK + wayX * side;
        const way = Math.min(Math.hypot(toX - victim.x, toZ - victim.z), 40);
        const angle = Math.atan2(toZ - victim.z, toX - victim.x);
        victim.x += Math.cos(angle) * way;
        victim.z += Math.sin(angle) * way;
        left -= way;
        sinceDrop += way;
        if (sinceDrop > 40) {
            sinceDrop = 0;
            fx.drip(victim, 1);
        }
        const dt = yield 0;
        idle = way > 0.5 ? 0 : idle + dt;
    }
    fx.bleed(victim, 0.4, 0);
}
/** The bow rolls him along in front of it before the tracks get him. */
export function* rolledUnder(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const { vehicle } = victim.casualty;
    const side = random.sign();
    yield* bumped(victim, fx);
    for (let i = 0, turns = random.int(3, 7); i < turns && vehicle?.isSpawned; i++) {
        victim.lie(-wayZ * side, wayX * side, [Lay.Curled, Lay.Belly, Lay.Curled, Lay.Back][i & 3]);
        victim.push(wayX * 230, wayZ * 230);
        victim.shakeY = i & 1;
        fx.drip(victim, 0.8);
        yield 0.09;
    }
    victim.shakeY = 0;
    yield* awaitTracks(victim);
    fx.squeeze(victim, pickLimbs(random, ENDS, 3), PRESSURE);
    fx.flatten(victim, LOSS);
    yield 0.1;
}
/** Only the legs come under it. What is left of him lies beside the track. */
export function* halfUnder(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const side = random.sign();
    fx.dropGear(victim, 190, 1);
    victim.push(-wayZ * side * 230, wayX * side * 230);
    yield* topple(victim, fx, -wayZ * side, wayX * side, 6, Lay.Belly);
    yield* awaitTracks(victim);
    fx.squeeze(victim, LEGS, PRESSURE * 0.8);
    victim.lost = LEGS;
    victim.lie(victim.headX, victim.headZ);
    fx.markTracks(victim);
    fx.bleed(victim, 1, 1.4);
    yield* crawl(victim, fx, random.int(2, 8), 220);
    yield* writhe(victim, 2);
}
/** The bow throws him aside, but not all of him. */
export function* thrownAside(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    const side = random.sign();
    const limb = random.pick([Limb.LeftLeg, Limb.RightLeg, Limb.LeftArm, Limb.RightArm]);
    fx.tearOff(victim, [limb], 280);
    fx.spray(victim, 60, 8, 280);
    fx.scatter(victim, 40, 3, 260);
    fx.dropGear(victim, 260, 1);
    fx.markTracks(victim);
    yield* hurl(victim, (wayX * 0.6 - wayZ * side) * 250, random.range(230, 330), (wayZ * 0.6 + wayX * side) * 250, random.sign() * random.range(5, 9));
    fx.bleed(victim, 1.2, 1.6);
    yield* settle(victim);
}
