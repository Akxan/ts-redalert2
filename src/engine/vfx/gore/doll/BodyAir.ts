import { GRAVITY, METER } from "@/engine/view3d/things/proportions";
import type { Flow } from "../../air/AirField";
import type { Bone } from "./bones";
/** Asks how the air moves at a place, in world units per second. */
export type AskAir = (x: number, y: number, z: number, flow: Flow) => void;
/** Kilograms of the heaviest piece of a body: `Bone.mass` is relative to it. A limb is no heavier than that of an actor, whatever its joints need. */
const TRUNK = 31;
const ARM = 2.9;
/** Half of the density of the air times the drag of a round limb in loose clothes. */
const GRASP = 0.6 * 1.3;
/** Wind that streams over something on the ground sucks it upwards, compared with how hard it pushes, up to so many of its radii above the ground. */
const SUCTION = 0.75;
const CLOSE = 2.6;
/** How uneven the air is close to the ground, and waves of it per second and unit of speed. */
const ROUGH = 0.34;
const FLAPPING = 0.0062;
/** World units per second that air can add to a piece within one frame: more is not a push any more. */
const MOST = 420;
/**
 * Limbs lie in the lee of each other, and somebody who lies flat catches more from below than from the side. So a storm pushes a
 * whole body with a quarter of its weight only, while it pushes a single arm with more than what the arm weighs.
 */
const LEE = 0.74;
const LEE_BELOW = 0.3;
const RIFLE = { area: 150, mass: 4 };
/** Area in world units² and weight in kilograms, as the speed that air of one unit per second gives it within a second. */
export function measureGrasp(bones: readonly Bone[], scale: number): Float64Array {
    return Float64Array.from(bones, ({ core, thickness, mass, isTrunk }) => {
        const length = core.length ? Math.hypot(core[3] - core[0], core[4] - core[1], core[5] - core[2]) + 2 * thickness : 0;
        const area = core.length ? 2 * thickness * length * scale * scale : RIFLE.area, kilograms = !core.length ? RIFLE.mass : isTrunk ? Math.max(5, mass * TRUNK) : Math.max(ARM, mass * TRUNK * 0.8);
        return (GRASP * area) / (kilograms * METER ** 3);
    });
}
/**
 * Moving air at the pieces of a body: sleeves and trouser legs flutter, an arm rises in a gust and falls to the other side, the
 * trunk stays where it is in anything but a tornado. Every piece asks for the air at its own place.
 */
export class BodyAir {
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    private time = 0;
    /** What the pieces of the body that is asked for right now have got so far, times their masses, and the sum of these. */
    private x = 0;
    private y = 0;
    private z = 0;
    private mass = 0;
    constructor(private readonly ask: AskAir, private readonly askPressure?: (x: number, y: number, z: number) => number) { }
    advance(dt: number): void {
        this.time += dt;
    }
    /** Call it for every body, then `pull` for each of its pieces, and `even` at last. */
    begin(): void {
        this.x = this.y = this.z = this.mass = 0;
    }
    /**
     * @param grasp See `measureGrasp`, @param place, speed of all pieces, @param high World units from its underside to the ground,
     * @param radius How thick it is, @param mass Compared with the others
     * @returns The push of the air compared with its weight
     */
    pull(i: number, grasp: number, place: Float64Array, speed: Float64Array, high: number, radius: number, mass: number, dt: number): number {
        const { flow, time } = this, at = i * 3;
        this.ask(place[at], place[at + 1], place[at + 2], flow);
        const wind = Math.sqrt(flow.x * flow.x + flow.z * flow.z), beat = time * Math.min(22, 4 + wind * FLAPPING) + i * 2.4;
        const gust = 1 + ROUGH * Math.sin(beat) + ROUGH * 0.6 * Math.sin(beat * 2.7 + i), x = flow.x * gust - speed[at], y = flow.y - speed[at + 1], z = flow.z * gust - speed[at + 2];
        const fast = Math.sqrt(x * x + y * y + z * z), force = grasp * fast * (this.askPressure?.(place[at], place[at + 1], place[at + 2]) ?? 1);
        const wanted = Math.min(0.4, force * dt), share = wanted * Math.min(1, MOST / (fast * wanted + 0.001));
        speed[at] += x * share;
        speed[at + 1] += y * share;
        speed[at + 2] += z * share;
        this.x += x * share * mass;
        this.y += Math.max(0, y * share) * mass;
        this.z += z * share * mass;
        this.mass += mass;
        const near = 1 - high / (radius * CLOSE);
        if (near > 0) {
            // It lifts in the gusts and lets go between them, which is what makes a limb flap.
            speed[at + 1] += Math.min(MOST, SUCTION * Math.min(1, near) * grasp * wind * wind * Math.max(0, 0.45 + 0.9 * Math.sin(beat * 0.53 + 1)) * dt);
        }
        return (force * fast) / GRAVITY;
    }
    /** Takes from all pieces what the body as a whole does not get. The limbs still move against each other. */
    even(speed: Float64Array, isThere: ArrayLike<number>): void {
        if (!this.mass) {
            return;
        }
        const x = (this.x / this.mass) * LEE, y = (this.y / this.mass) * LEE_BELOW, z = (this.z / this.mass) * LEE;
        for (let i = 0; i < isThere.length; i++) {
            if (isThere[i]) {
                speed[i * 3] -= x;
                speed[i * 3 + 1] -= y;
                speed[i * 3 + 2] -= z;
            }
        }
    }
}
