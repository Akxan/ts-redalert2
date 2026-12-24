import type { VfxRandom } from "../core/VfxRandom";
import type { Blast } from "../core/VfxSignals";
import { PACE } from "./doll/pace";
import type { Ragdoll } from "./doll/Ragdoll";
interface Point {
    x: number;
    y: number;
    z: number;
}
/** What reaches a place from an explosion. */
export interface Shove {
    /** 1 in the middle, 0 at the end of its reach. */
    closeness: number;
    dirX: number;
    dirZ: number;
    speed: number;
}
/** World units that an explosion reaches up and down. */
const HEIGHT = 130;
/** Share of its speed with which it throws somebody away from it, and up. */
const AWAY = 0.45;
const UP = [0.6, 0.95] as const;
/** World units below the ground in which the push seems to begin, so that it also lifts who lies there. */
const BELOW = 40;
/** So much faster is what is close to it than the rest of him, and world units in which that is over. */
const TEARING = 0.9;
const NEAR = 190;
/** Most radians per second at which it turns him. */
const SPIN = 6;
/** What a body feels of an explosion. Undefined when it is too far away, or when there is no pressure. */
export function measureShove(random: VfxRandom, place: Point, { x, y, z, power, kind }: Blast): Shove | undefined {
    const reach = 120 + 110 * Math.sqrt(power);
    const dx = place.x - x;
    const dz = place.z - z;
    const distance = Math.hypot(dx, dz);
    if (kind === "toxic" || kind === "electric" || distance > reach || Math.abs(place.y - y) > HEIGHT) {
        return undefined;
    }
    const closeness = 1 - distance / reach;
    const speed = Math.min(950, (240 + 640 * closeness) * Math.pow(power, 0.3)) * random.range(0.8, 1.15);
    return { closeness, dirX: dx / (distance || 1), dirZ: dz / (distance || 1), speed };
}
/** Throws a body up and away. Every piece of it feels the explosion from its own side. */
export function shoveBody(limp: Ragdoll, { dirX, dirZ, speed }: Shove, { x, y, z }: Point, random: VfxRandom): void {
    const real = speed * PACE, turning = Math.min(SPIN, real / 60) * random.range(0.2, 1);
    limp.takeOff();
    limp.burst({ x, y: y - BELOW, z }, real * TEARING, NEAR, 0.3);
    limp.twirl(dirZ * turning, random.spread(turning), -dirX * turning, limp.middle);
    limp.steer(dirX * real * AWAY, dirZ * real * AWAY, real * random.range(...UP));
}
