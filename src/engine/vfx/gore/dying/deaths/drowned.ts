import { SWIMMING } from "../../deathPlan";
import type { DeathFx } from "../DeathFx";
import type { Death } from "../moves";
import { Gesture, WAVING } from "../postures";
import type { Victim } from "../Victim";
/** Pixels of him below the surface. */
const CHIN = 13;
const GONE = 21;
/** The last thing to see of him. */
function* closeAbove(victim: Victim, fx: DeathFx): Death {
    const { ctx: { particles, kit } } = fx;
    victim.coverage = 0;
    victim.remains = undefined;
    victim.doll?.drown();
    fx.splash(victim, 0.7);
    for (let i = victim.random.int(1, 3); i > 0; i--) {
        particles.spawn(kit.ripple, victim.x, victim.y, victim.z);
        yield 0.35;
    }
}
/** Waves with both arms, goes under, comes up again, and then no more. */
export function* drowns(victim: Victim, fx: DeathFx): Death {
    const { random, x, y, z } = victim;
    const { ctx: { particles, kit } } = fx;
    fx.bleed(victim, 0.5, 1);
    for (let i = 0, count = random.int(7, 12); i < count; i++) {
        const depth = CHIN - 3 + Math.round(Math.sin(i * 1.1) * 3) + Math.round((i / count) * 5);
        victim.wade(WAVING[i % WAVING.length], depth);
        if (i % 2) {
            particles.spawn(kit.ripple, x, y, z);
            kit.burst(kit.droplet, 2, x, y + 20, z, 110, 230);
        }
        yield 0.13;
    }
    victim.wade(Gesture.ArmsUp, GONE - 4);
    yield 0.1;
    yield* closeAbove(victim, fx);
}
/** Something below pulls at him, twice, then he is gone. */
export function* pulledUnder(victim: Victim, fx: DeathFx): Death {
    const { random } = victim;
    victim.wade(Gesture.ArmsUp, CHIN - 4);
    fx.splash(victim, 1);
    fx.spray(victim, SWIMMING, 5, 190);
    yield random.range(0.2, 0.4);
    for (const depth of [CHIN + 3, GONE - 3, CHIN + 1, CHIN - 2]) {
        victim.wade(random.pick(WAVING), depth);
        victim.shakeX = random.int(-1, 1);
        yield 0.07;
    }
    fx.bleed(victim, 0.7, 0.6);
    yield random.range(0.15, 0.4);
    victim.wade(Gesture.ArmsUp, GONE - 3);
    fx.splash(victim, 1.4);
    yield 0.06;
    yield* closeAbove(victim, fx);
}
/** Rolls over and drifts away. */
export function* driftsDead(victim: Victim, fx: DeathFx): Death {
    const { random, wayX, wayZ } = victim;
    fx.spray(victim, SWIMMING, 7, 220);
    fx.dropGear(victim, 90);
    victim.wade(Gesture.Stiff, CHIN - 4);
    victim.push(wayX * 60, wayZ * 60);
    yield 0.16;
    victim.wade(Gesture.HoldBelly, CHIN - 2);
    yield 0.12;
    fx.splash(victim, 0.8);
    victim.isAfloat = true;
    victim.letGo();
    victim.push(wayX * random.range(20, 60), wayZ * random.range(20, 60));
}
