import { METER } from "@/engine/view3d/things/proportions";
import type { VfxContext } from "../core/VfxContext";
import type { AirField } from "./AirField";
interface Point {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/** Radius of the body in world units, gas behind the engine and radius of its nozzle, for each size of fire: a shell without any, a rocket, a V3, a nuclear missile. */
const BODIES = [
    { body: 9, gas: 0, nozzle: 0 }, { body: 13, gas: 90 * METER, nozzle: 5 }, { body: 26, gas: 140 * METER, nozzle: 9 }, { body: 34, gas: 200 * METER, nozzle: 13 },
] as const;
/** Heights over the ground up to which the gas of a rocket that rises spreads there, in radii of its nozzle, and what it does there. */
const SPLASH = { blades: 7, reach: 55, speed: 16 * METER };
/** The missile of a silo: radius of its fire and speed at which it spreads below, 60 m/s. */
const SILO = { radius: 105, speed: 27 * METER, gas: 200 * METER, nozzle: 16 };
/** Something flies past: it drags the air along on its whole way, and its engine blows out to the back. @param speed World units per second, @param fire 0..3 */
export function blowRocket({ air, ground }: VfxContext, track: object, tail: Point, nose: Point, speed: number, fire: number): void {
    const { body, gas, nozzle } = BODIES[Math.min(BODIES.length - 1, Math.max(0, Math.round(fire)))], { x, y, z } = tail;
    air.pass(track, x, y, z, nose.x * speed, nose.y * speed, nose.z * speed, body);
    if (gas) {
        const jet = findJet(track);
        air.jet(jet, x, y, z, -nose.x, -nose.y, -nose.z, Math.max(0, gas - speed), nozzle);
        if (nose.y > 0.4) {
            const floor = Math.max(ground.floorY(x, z, y), Math.min(y, ground.roofY(x, z)));
            if (y - floor < nozzle * SPLASH.reach) {
                air.wash(jet.below, { x, y, z, floor, radius: nozzle * SPLASH.blades, power: 1, speed: SPLASH.speed * nose.y });
            }
        }
    }
}
/** A great missile rises out of its shaft: its fire hits the ground and runs away to all sides. */
export function blowSilo(air: AirField, launch: object, { x, y, z }: Point, floor: number): void {
    const jet = findJet(launch);
    air.jet(jet, x, y, z, 0, -1, 0, SILO.gas, SILO.nozzle);
    air.wash(jet.below, { x, y, z, floor, radius: SILO.radius, power: 1, speed: SILO.speed });
}
/** One name for the jet of a rocket, and one for what it does on the ground. */
interface Jet {
    readonly below: object;
}
const jets = new WeakMap<object, Jet>();
function findJet(source: object): Jet {
    let jet = jets.get(source);
    if (!jet) {
        jets.set(source, (jet = { below: {} }));
    }
    return jet;
}
