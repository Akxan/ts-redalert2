import type { VfxContext } from "../core/VfxContext";
import type { Wound, WoundKind } from "../core/VfxSignals";
import type { Fragments } from "./Fragments";
import type { Smears } from "./Smears";
import type { Stains } from "./Stains";
/** How blood flies out of one kind of wound. Speeds are in world units per second. */
interface Spray {
    /** Drops of a graze, and how many more there are of the hardest hit. */
    readonly drops: readonly [number, number];
    /** Of the slowest and the fastest drop. */
    readonly speed: readonly [number, number];
    /** How far it spreads to the sides, 1 = as much as ahead. */
    readonly wide: number;
    readonly rise: readonly [number, number];
    /** Places of the fine mist, in world units along the way of the shot. */
    readonly mist: readonly number[];
    readonly mistSize: number;
    /** Strength from which on a jet shows, and from which on it leaves a mark on the ground, on walls and hulls. */
    readonly jet: number;
    readonly mark: number;
}
const SPRAYS: Record<WoundKind, Spray> = {
    // A short jet out of the other side.
    shot: { drops: [2, 7], speed: [70, 380], wide: 0.24, rise: [15, 130], mist: [16], mistSize: 0.62, jet: 0.2, mark: 0.56 },
    // One bullet of many: not much each time.
    stitch: { drops: [1, 2], speed: [60, 260], wide: 0.4, rise: [30, 150], mist: [12], mistSize: 0.48, jet: 0.45, mark: 2 },
    // Right through him: a long narrow cone.
    pierced: { drops: [6, 10], speed: [220, 820], wide: 0.11, rise: [0, 90], mist: [14, 42, 74], mistSize: 0.72, jet: 0, mark: 0 },
    // Thrown up to one side.
    torn: { drops: [3, 5], speed: [50, 230], wide: 0.5, rise: [90, 300], mist: [10], mistSize: 0.52, jet: 0.3, mark: 0.8 },
    // Out of many small wounds at once.
    blown: { drops: [3, 8], speed: [40, 300], wide: 0.75, rise: [60, 340], mist: [6, 24], mistSize: 0.62, jet: 2, mark: 0.66 },
    // An artery: a thin jet with every beat of the heart.
    pulse: { drops: [2, 4], speed: [70, 230], wide: 0.2, rise: [60, 190], mist: [], mistSize: 0, jet: 0, mark: 2 },
    drip: { drops: [1, 0], speed: [0, 14], wide: 1, rise: [-20, 10], mist: [], mistSize: 0, jet: 2, mark: 2 },
};
/** World units above the ground from which on nobody sees where a spray comes down. */
const HIGH = 200;
const FULL_TURN = Math.PI * 2;
/** Blood out of a wound of somebody in the 3D view: from its very place, and as the weapon has torn it. */
export class WoundSpray {
    constructor(private readonly ctx: VfxContext, private readonly fragments: Fragments, private readonly stains: Stains, private readonly smears: Smears) { }
    spray({ x, y, z, dirX, dirZ, strength, kind, isRotten = false }: Wound): void {
        const { particles, random, ground } = this.ctx, { drop, spurt, mist } = this.fragments.bloodOf(isRotten);
        const { drops: [least, more], speed: [slow, fast], wide, rise, mist: puffs, mistSize, jet, mark } = SPRAYS[kind];
        const hasWay = !!(dirX || dirZ);
        for (const way of puffs) {
            particles.spawn(mist, x + dirX * way + random.spread(5), y + random.spread(6), z + dirZ * way + random.spread(5), dirX * (60 + way) + random.spread(28),
                random.range(0, 40), dirZ * (60 + way) + random.spread(28), mistSize * (0.7 + 0.6 * strength));
        }
        if (hasWay && strength >= jet) {
            particles.spawn(spurt, x + dirX * 18, y, z + dirZ * 18, dirX * 100, random.range(20, 80), dirZ * 100, 0.7 + 0.5 * strength);
        }
        for (let i = this.ctx.amount(least + more * strength); i > 0; i--) {
            const speed = random.range(slow, slow + (fast - slow) * (0.45 + 0.55 * strength)), round = random.next() * FULL_TURN;
            const wayX = hasWay ? dirX + random.spread(wide) : Math.cos(round), wayZ = hasWay ? dirZ + random.spread(wide) : Math.sin(round);
            particles.spawn(drop, x, y + random.spread(5), z, wayX * speed, random.range(...rise), wayZ * speed, 0.75 + 0.35 * random.next());
        }
        const floor = ground.floorY(x, z, y), height = y - floor;
        if (hasWay && strength >= mark && height < HIGH) {
            const reach = 40 + height * 0.5 + fast * 0.22 * strength;
            this.stains.splatter(x + dirX * reach, floor, z + dirZ * reach, dirX, dirZ, 0.12 + height / 500, isRotten);
            this.smears.spray(x, y, z, dirX, dirZ);
        }
    }
}
