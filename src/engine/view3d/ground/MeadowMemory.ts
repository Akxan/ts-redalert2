import { landAir } from '@/engine/vfx/terrain/paint/LandAir';
import { WHIRL_INFLOW, WHIRL_WALL } from '@/engine/vfx/terrain/paint/landBreeze';
import type { Funnel } from './MeadowWind';
import type { PressField } from './PressField';
/** Seconds a rotor has to blow over a place until its grass stays down when it leaves, and share of its strength below which nothing stays. */
const SETTLING = 3.5;
const LEAST = 0.42;
/** How flat it lies then: in the middle, where the air comes down, just outside of the blades, and at the edge. */
const FLAT = [0.5, 0.74, 0.16] as const;
/** Share of the reach of a wash where its air is fastest, and where the grass that stays down ends. */
const RING = 0.19;
const EDGE = 0.56;
/** Radians by which it is swirled along with the blades. */
const SWIRL = 0.26;
/** World units a rotor may move until it presses another place, as a share of its reach. */
const MOVED = 0.08;
/** One place is pressed bit by bit over so many frames. */
const PARTS = 8;
/** Share of the way of a blast up to which the grass stays down behind its front, and how flat it lies in the middle and there. */
const BLOWN_DOWN = 0.62;
const BLOWN_FLAT = [0.95, 0.3] as const;
/** World units that the front has to run until the next ring is pressed. */
const RING_WIDTH = 60;
/** The tornado leaves a track as wide as so many of its walls, where the blades lie in the direction in which it turns. */
const TRACK = 1.9;
const TRACK_FLAT = [0.96, 0.45] as const;
const TRACK_SWIRL = -(Math.PI / 2 + Math.atan(WHIRL_INFLOW));
const WEAKEST = 0.3;
interface Rotor {
    x: number;
    z: number;
    reach: number;
    strength: number;
    /** Seconds it has blown here. */
    time: number;
    part: number;
    isFresh: boolean;
}
interface Front {
    x: number;
    z: number;
    /** Up to where the grass is pressed already. */
    done: number;
    isFresh: boolean;
}
/** What strong air leaves behind in a meadow: a swirled place where a helicopter was, blades that point away from where a shell went off. */
export class MeadowMemory {
    private readonly rotors: Rotor[] = [];
    private readonly fronts: Front[] = [];
    private part = 0;
    constructor(private readonly press: PressField) { }
    /** @param dt Seconds since the last frame @param funnel Of the tornado */
    update(dt: number, funnel?: Funnel): void {
        if (dt <= 0) {
            return;
        }
        if (funnel && funnel.strength > WEAKEST) {
            this.part = (this.part + 1) % PARTS;
            this.press.spread(funnel.x, funnel.z, 0, funnel.radius * WHIRL_WALL * TRACK, TRACK_FLAT[0], TRACK_FLAT[1], TRACK_SWIRL, this.part, PARTS);
        }
        this.rotors.forEach((rotor) => (rotor.isFresh = false));
        landAir.forEach(this.meet);
        for (let i = this.rotors.length - 1; i >= 0; i--) {
            const rotor = this.rotors[i];
            if (!rotor.isFresh) {
                this.rotors.splice(i, 1);
                continue;
            }
            rotor.time += dt;
            const hold = Math.min(1, rotor.time / SETTLING) * Math.min(1, (rotor.strength - LEAST) / (1 - LEAST) + 0.25);
            rotor.part = (rotor.part + 1) % PARTS;
            this.press.spread(rotor.x, rotor.z, 0, rotor.reach * RING, FLAT[0] * hold, FLAT[1] * hold, SWIRL, rotor.part, PARTS);
            this.press.spread(rotor.x, rotor.z, rotor.reach * RING, rotor.reach * EDGE, FLAT[1] * hold, FLAT[2] * hold, SWIRL, rotor.part, PARTS);
        }
        this.followFronts();
    }
    private readonly meet = (x: number, z: number, reach: number, strength: number): void => {
        if (strength < LEAST) {
            return;
        }
        const known = this.rotors.find((one) => Math.hypot(one.x - x, one.z - z) < reach * MOVED);
        if (known) {
            known.isFresh = true;
            known.strength = strength;
            known.reach = reach;
        }
        else {
            this.rotors.push({ x, z, reach, strength, time: 0, part: 0, isFresh: true });
        }
    };
    /** The rings of explosions as the shader gets them: place, radius, and below 0 how strong they are. */
    private followFronts(): void {
        const { fronts, press } = this, { uRushes: { value: rushes }, uRushCount: { value: count } } = landAir.uniforms;
        fronts.forEach((front) => (front.isFresh = false));
        for (let i = 0; i < count; i++) {
            const { x, y: z, z: radius, w } = rushes[i];
            if (w >= 0) {
                continue;
            }
            let front = fronts.find((one) => one.x === x && one.z === z && one.done <= radius);
            if (!front) {
                fronts.push((front = { x, z, done: 0, isFresh: true }));
            }
            front.isFresh = true;
            const strength = -w;
            if (radius - front.done >= RING_WIDTH && strength > 1 - BLOWN_DOWN) {
                const flat = BLOWN_FLAT[1] + (BLOWN_FLAT[0] - BLOWN_FLAT[1]) * Math.min(1, (strength - 1 + BLOWN_DOWN) / BLOWN_DOWN);
                press.spread(x, z, front.done, radius, flat, flat, 0);
                front.done = radius;
            }
        }
        for (let i = fronts.length - 1; i >= 0; i--) {
            if (!fronts[i].isFresh) {
                fronts.splice(i, 1);
            }
        }
    }
}
