import { BodyType, type BodyImpact } from "../core/BodyPool";
import type { VfxContext } from "../core/VfxContext";
import { defineFlotsam, FLOTSAM_MODELS, type FlotsamName } from "./flotsamArt";
/** World units per pixel across the screen. */
const PIXEL = 256 / 30;
const LOUD_SPEED = 160;
/** What may come out of a ship or an aircraft. Names that are there twice come twice as often. */
const CARGO = {
    warship: ["plank", "plank", "brokenPlank", "brokenPlank", "raft", "crate", "ammoBox", "barrel", "hatch", "lifeRing", "lifeRing", "lifeJacket",
        "lifeJacket", "papers", "mattress", "cap", "oar", "rope", "buoy", "plate"],
    freight: ["crate", "crate", "crate", "drum", "drum", "ammoBox", "ammoBox", "raft", "plank", "brokenPlank", "lifeJacket", "lifeJacket", "rope", "cap"],
    submarine: ["papers", "papers", "lifeJacket", "mattress", "cap", "crate", "drum", "brokenPlank", "buoy"],
    boat: ["brokenPlank", "plank", "oar", "rope", "lifeRing", "lifeJacket", "buoy", "cap", "drum"],
    aircraft: ["papers", "papers", "lifeJacket", "cap", "drum", "plate", "plate"],
} satisfies Record<string, readonly FlotsamName[]>;
export type Cargo = keyof typeof CARGO;
/** What flies out of a ship that breaks up. Where it falls into the water it swims away. */
export class Jetsam {
    private types = new Map<FlotsamName, BodyType>();
    constructor(private ctx: VfxContext) {
        for (const [name, { sprite, weight, width }] of defineFlotsam(ctx.sprites)) {
            this.types.set(name, new BodyType({
                sprite, palette: ctx.palette.row("master"), radius: Math.max(16, (width * PIXEL) / 3), weight: Math.max(0.25, weight),
                bounce: 0.2, friction: 0.6, drag: weight < 0.1 ? 2 : 0, floats: true, rest: 6, models: FLOTSAM_MODELS[name],
                onImpact: (impact) => this.land(impact, weight > 0.8),
            }));
        }
    }
    throwOut(name: FlotsamName, x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
        this.ctx.bodies.spawn(this.types.get(name)!, x, y, z, vx, vy, vz);
    }
    /**
     * @param wide World units around the place where the pieces come from
     * @param speed Of the fastest, along the water
     */
    scatter(cargo: Cargo, count: number, x: number, y: number, z: number, wide: number, speed: number, rise: number): void {
        const { random } = this.ctx;
        for (let i = 0; i < count; i++) {
            const angle = random.next() * Math.PI * 2;
            const out = speed * random.range(0.25, 1);
            this.throwOut(random.pick<FlotsamName>(CARGO[cargo]), x + random.spread(wide), y, z + random.spread(wide),
                Math.cos(angle) * out, rise * random.range(0.5, 1), Math.sin(angle) * out);
        }
    }
    /** Something light that was held below comes up. */
    surface(cargo: Cargo, x: number, y: number, z: number): void {
        this.ctx.kit.splash(x, y, z, 0.6);
        this.scatter(cargo, 1, x, y + 4, z, 0, 25, 135);
    }
    private land({ x, y, z, speed, surface, contact }: BodyImpact, isMetal: boolean): void {
        if (speed > LOUD_SPEED && contact < 3) {
            this.ctx.signals.clatter.emit({ x, y, z, speed, surface, material: isMetal ? "metal" : "wood" });
        }
    }
}
