import { airField } from "../air/AirField";
import { Surface } from "../core/GroundModel";
import type { VfxContext } from "../core/VfxContext";
import type { Blast } from "../core/VfxSignals";
import { landAir } from "../terrain/paint/LandAir";
import { toPlace, type Place } from "../weather/places";
import type { LeafBudget } from "./leafBudget";
import { LeafShape, mixColors } from "./leafKinds";
import { leafSwarm } from "./LeafSwarm";
/** Green and withered blades. */
const BLADES = [0x6f8a3a, 0x87984a, 0x5f7a34, 0xa89a55, 0xb8a765] as const;
const SOIL = 0x4a3826;
/** Below this strength on the ground a rotor tears nothing off, and what a strong one tears off per second. */
const LEAST = 0.35;
const PER_SECOND = 34;
/** Where it does that, as shares of the reach of its wash. */
const RING = [0.1, 0.5] as const;
/** World units per second. */
const RISING = [100, 270] as const;
/** Blades that an explosion on grass throws up: always, for each unit of its power, and at most. */
const THROWN = [10, 14, 90] as const;
/** World units from its middle within which they come loose, in the same way, and how high above the ground it may be. */
const HOLE = [55, 60] as const;
const TOO_HIGH = 160;
/** World units per second at which they fly up. */
const THROW = [220, 760] as const;
/** Wind from which a gale tears off blades as well, world units per second, and how many per second in the whole picture. */
const GALE = 700;
const GALE_PER_SECOND = 7;
const place: Place = { x: 0, z: 0 };
/** Blades of grass that are torn off and whirl: below a rotor, around the hole of a shell, and in a gale. */
export class TornGrass {
    private dt = 0;
    private share = 0;
    constructor(private readonly ctx: VfxContext) { }
    /** @param dt Seconds since the last frame */
    update(dt: number, budget: LeafBudget): void {
        const { wind, view, random } = this.ctx;
        this.dt = dt;
        // Wet grass sticks, and below snow there is none.
        this.share = this.looseness * Math.max(0, 1 - leafSwarm.flying / budget.flying) * Math.min(1, budget.flying / 900);
        if (this.share <= 0) {
            return;
        }
        if (landAir.isBlowing) {
            landAir.forEach(this.whirl);
        }
        const speed = Math.hypot(wind.x, wind.z);
        for (let i = speed > GALE ? random.round(GALE_PER_SECOND * dt * this.share * Math.min(2, speed / GALE - 0.5)) : 0; i > 0; i--) {
            const { x, z } = toPlace(view.centerX + random.spread(view.halfWidth), view.centerY + random.spread(view.halfHeight), place);
            this.tear(x, z, wind.x * 0.4, random.range(RISING[0], RISING[1]), wind.z * 0.4, 0);
        }
    }
    /** @param budget What the device has room for */
    blow({ x, y, z, power, kind }: Blast, budget: LeafBudget): void {
        const { random, ground, view } = this.ctx;
        if (kind === "electric" || !view.contains(x, y, z, 200) || y > ground.groundY(x, z) + TOO_HIGH) {
            return;
        }
        const count = Math.min(THROWN[2], THROWN[0] + THROWN[1] * power) * Math.min(1, budget.flying / 900) * this.looseness, reach = HOLE[0] + HOLE[1] * Math.min(power, 5);
        for (let i = random.round(count); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, away = reach * (0.35 + 0.65 * Math.sqrt(random.next())), speed = random.range(THROW[0], THROW[1]);
            // The closer, the steeper and the blacker.
            const near = 1 - away / reach;
            this.tear(x + Math.cos(angle) * away, z + Math.sin(angle) * away, Math.cos(angle) * speed * (0.9 - 0.6 * near), speed * (0.35 + 0.65 * near), Math.sin(angle) * speed * (0.9 - 0.6 * near), near);
        }
    }
    private get looseness(): number {
        const { wetness, snow } = this.ctx.weather;
        return (1 - 0.6 * wetness) * (1 - Math.min(1, snow * 1.6));
    }
    private readonly whirl = (x: number, z: number, reach: number, strength: number): void => {
        const { random } = this.ctx;
        for (let i = strength > LEAST ? random.round(PER_SECOND * strength * strength * this.dt * this.share) : 0; i > 0; i--) {
            const angle = random.next() * Math.PI * 2, away = reach * random.range(RING[0], RING[1]), out = random.range(120, 420) * strength;
            this.tear(x + Math.cos(angle) * away, z + Math.sin(angle) * away, Math.cos(angle) * out, random.range(RISING[0], RISING[1]) * strength, Math.sin(angle) * out, 0);
        }
    };
    /** @param soiled 0..1 how much earth or soot is on it */
    private tear(x: number, z: number, vx: number, vy: number, vz: number, soiled: number): void {
        const { random, ground } = this.ctx;
        if (ground.surfaceAt(x, z) !== Surface.Grass || ground.hasRoof(x, z)) {
            return;
        }
        leafSwarm.launch(LeafShape.Blade, mixColors(random.pick(BLADES), SOIL, soiled * random.next()), x, ground.groundY(x, z) + random.range(4, 14), z, vx, vy, vz, random, random.range(0.7, 1.15));
    }
}
let isFound = false;
const find = () => (isFound = true);
/** Does anything besides the weather blow anywhere on the map? */
export function isStirred(): boolean {
    isFound = landAir.isBlowing;
    if (!isFound) {
        airField.forEachSource(find);
    }
    return isFound;
}
