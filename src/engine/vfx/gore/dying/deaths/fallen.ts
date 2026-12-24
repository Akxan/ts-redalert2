import { SequenceType } from "@/game/art/SequenceType";
import { CHEST } from "../../deathPlan";
import type { DeathFx } from "../DeathFx";
import { PACE } from "../../doll/pace";
import { flyLimp, hurl, settle, topple, writhe, type Death } from "../moves";
import { Gesture, WAVING } from "../postures";
import type { Victim } from "../Victim";
import { EVERYTHING, getLimbs, pickLimbs } from "./blown";
/** World units per second at which a body does not stay in one piece. */
const SMASHING = 900;
/** Speed of a parachute without anybody who steers it. */
const SINKING = 165;
const TO_VIEWER = 4;
/** Radians in which he swings below it. */
const SWING = 0.13;
/** He hits the ground after a long fall. */
function* smash(victim: Victim, fx: DeathFx, speed: number): Death {
    if (!victim.isAfloat) {
        const { random } = victim;
        fx.scatter(victim, 14, 3, 230);
        fx.spray(victim, 14, 9, 250);
        fx.dropGear(victim, 220);
        if (speed > SMASHING) {
            fx.tearOff(victim, pickLimbs(random, getLimbs(victim), 2), 260);
            victim.lie(victim.headX, victim.headZ);
        }
        fx.bleed(victim, 1.2, 1.4);
    }
    yield* settle(victim);
}
/** Falls out of the air with limp limbs. */
export function* fallsLimp(victim: Victim, fx: DeathFx): Death {
    const { random, dirX, dirZ } = victim;
    fx.releaseChute(victim);
    fx.spray(victim, CHEST, 6, 200);
    const speed = yield* flyLimp(victim, dirX * 90 + random.spread(40), 0, dirZ * 90 + random.spread(40), random.spread(4));
    yield* smash(victim, fx, speed);
}
/** Rows with his arms as if there were something to hold on to. */
export function* fallsFlailing(victim: Victim, fx: DeathFx): Death {
    const { random, dirX, dirZ } = victim;
    fx.releaseChute(victim);
    fx.spray(victim, CHEST, 4, 170);
    victim.fly(dirX * 50 + random.spread(30), 0, dirZ * 50 + random.spread(30), 0);
    let speed = 0;
    for (let i = 0; victim.isAirborne && !victim.contacts; i++) {
        victim.pose(SequenceType.Walk, i % 6, WAVING[i % WAVING.length]);
        victim.turn = Math.sin(i * 1.7) * 0.5;
        speed = -victim.vy;
        yield 0.07;
    }
    yield* smash(victim, fx, speed);
}
/** Goes on hanging there, swinging, until the ground takes him. */
export function* hangsDead(victim: Victim, fx: DeathFx): Death {
    const { ctx: { ground, wind } } = fx;
    fx.holdChute(victim);
    fx.spray(victim, CHEST, 6, 200);
    fx.dropGear(victim, 40, 1);
    victim.face(TO_VIEWER);
    victim.pose(SequenceType.Ready, 0, Gesture.Hang);
    // Cloth holds everybody the same, whatever his size.
    const speed = victim.doll ? SINKING / PACE : SINKING;
    victim.fly(wind.x * 0.4, -speed, wind.z * 0.4, 0);
    for (let time = 0; victim.isAirborne && !victim.contacts; ) {
        victim.vy = -speed;
        victim.turn = Math.sin(time * 4) * SWING;
        time += yield 0;
    }
    fx.releaseChute(victim);
    if (!victim.isAfloat && !ground.isWater(victim.x, victim.z, victim.y)) {
        fx.bleed(victim, 0.8, 2);
    }
    yield* settle(victim);
}
/** A rocketeer hits the ground and is thrown up once more. */
export function* crashesDown(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    fx.scatter(victim, 14, 3, 300);
    fx.spray(victim, 14, 9, 320);
    fx.dropGear(victim, 330, 1);
    fx.thud(victim, 1.2);
    fx.tearOff(victim, pickLimbs(random, getLimbs(victim), random.int(1, 2)), 320, 0.5);
    yield* hurl(victim, wayX * 190, random.range(260, 380), wayZ * 190, random.sign() * random.range(7, 12));
    fx.bleed(victim, 1.2, 1.2);
}
/** Slides over the ground and leaves a trail of fire and blood. */
export function* skids(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    fx.dropGear(victim, 330, 1);
    fx.spray(victim, 14, 7, 320);
    fx.thud(victim, 1.2);
    fx.body.ignite(victim, 3, 0.7);
    victim.tilt = 0.4;
    victim.lie(-wayX, -wayZ);
    victim.friction = random.range(420, 620);
    victim.push(wayX * 460, wayZ * 460);
    victim.spin = random.spread(6);
    while (victim.speed > 0) {
        fx.drip(victim, 1);
        yield 0.06;
    }
    victim.touchDown();
    fx.bleed(victim, 1, 1.4);
    victim.remains = { flames: 1.5 };
    yield* writhe(victim, random.int(0, 2));
}
/** The fuel on his back goes off as well. */
export function* explodesOnImpact(victim: Victim, fx: DeathFx): Death {
    const { x, y, z, random } = victim;
    const { kit } = fx.ctx;
    kit.burst(kit.fireball, 2, x, y + 25, z, 60, 90);
    kit.flash(x, y + 20, z, 230, "fire", 0.25);
    fx.tearOff(victim, EVERYTHING, 430, 0.8);
    fx.scatter(victim, 30, 5, 380);
    fx.spray(victim, 30, 9, 330);
    fx.dropGear(victim, 420, 1);
    fx.bleed(victim, 0.9, 0.5);
    fx.body.scorch(victim);
    victim.remains = undefined;
    yield random.range(0, 0.1);
}
/** Stands on what breaks away below his feet. */
export function* losesGround(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    const speed = yield* flyLimp(victim, random.spread(60), 0, random.spread(60), random.spread(2));
    yield* smash(victim, fx, speed);
}
/** What a paratrooper does who touches the ground dead. */
export function* fallsFromBelt(victim: Victim, fx: DeathFx): Death {
    const { wayX, wayZ } = victim;
    fx.releaseChute(victim);
    fx.spray(victim, CHEST, 6, 210);
    yield* topple(victim, fx, wayX, wayZ, 2.4);
    fx.bleed(victim, 1, 2);
}
