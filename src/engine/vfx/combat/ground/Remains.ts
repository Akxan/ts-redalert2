import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { BodyType, type BodyOptions } from "../../core/BodyPool";
import type { VfxContext } from "../../core/VfxContext";
import { Budget } from "../Budget";
import type { CombatTypes } from "../CombatTypes";
import type { Jet } from "./Ejecta";
import { getSpeedFor } from "./GrainField";
import { isSoaked, Stuff, type Site } from "./groundStuff";
/** Seconds that a piece keeps its place among those that stay. */
const STAYS = 150;
const SHARE_OF_DECALS = 0.09;
/** World units that a heavy piece gets above the ground at most, and share of its speed that the air takes. */
const HIGHEST = 420;
const AIR = 0.05;
/** Pieces of a shell with a power of 1. */
const PIECES: Partial<Record<Stuff, number>> = {
    [Stuff.Meadow]: 6, [Stuff.Earth]: 6, [Stuff.Mud]: 5, [Stuff.Sand]: 1.5, [Stuff.Snow]: 4, [Stuff.Rock]: 8, [Stuff.Asphalt]: 9, [Stuff.Concrete]: 10, [Stuff.Ice]: 2,
};
/** The largest pieces of the ground: real things that tumble, roll and stay lying. */
export class Remains {
    private readonly staying = new Budget(0);
    private readonly sod: BodyType;
    private readonly clod: BodyType;
    private readonly slab: BodyType;
    private readonly rod: BodyType;
    private readonly stone: BodyType;
    constructor(private ctx: VfxContext, private types: CombatTypes) {
        const { palette } = ctx;
        const stays = { after: "decal", shadow: true } satisfies Partial<BodyOptions>;
        const { clod } = types.sprites;
        this.sod = new BodyType({
            ...stays, sprite: clod, palette: palette.row("dust"), radius: 12, weight: 0.5, bounce: 0.1, friction: 0.9, rest: 6,
            models: ["PC_CLOD_GRASS", { model: "PC_CLOD_GRASS", size: 0.7 }, { model: "PC_CLOD_GRASS", size: 1.25 }],
        });
        this.clod = new BodyType({
            ...stays, sprite: clod, palette: palette.row("dust"), radius: 11, weight: 0.5, bounce: 0.12, friction: 0.85, rest: 6,
            models: ["PC_CLOD", { model: "PC_CLOD", size: 0.7 }, { model: "PC_CLOD", size: 1.3 }],
        });
        this.slab = new BodyType({
            ...stays, sprite: clod, palette: palette.row("smoke"), radius: 15, weight: 0.9, bounce: 0.18, friction: 0.7, rest: 6,
            models: [{ model: "PC_SLAB", size: 0.55 }, { model: "PC_CONCRETE3", size: 1.1 }, { model: "PC_SLAB", size: 0.8 }, { model: "PC_CONCRETE4", size: 0.7 }],
        });
        this.rod = new BodyType({
            ...stays, sprite: clod, palette: palette.row("metal"), radius: 9, weight: 0.8, bounce: 0.3, friction: 0.6, rest: 6,
            models: [{ model: "PC_ANGLE", size: 0.45 }, { model: "PC_PIPE_BENT", size: 0.5 }],
        });
        this.stone = new BodyType({
            ...stays, sprite: clod, palette: palette.row("smoke"), radius: 10, weight: 0.8, bounce: 0.36, friction: 0.5, rest: 6,
            models: ["PC_STONE", { model: "PC_PEBBLE", size: 1.6 }, { model: "PC_STONE", size: 0.7 }],
        });
    }
    setQuality({ maxDecals }: QualityProfile): void {
        this.staying.limit = Math.floor(maxDecals * SHARE_OF_DECALS);
    }
    update(dt: number): void {
        this.staying.update(dt);
    }
    /** @param jets The streams they fly in */
    throwOut(site: Site, radius: number, power: number, jets: readonly Jet[], share: number): void {
        const { ctx, types, staying } = this;
        const { random, bodies } = ctx;
        const row = site.stuff === Stuff.Mud || isSoaked(site) ? types.palettes.mud : -1;
        for (let i = ctx.amount((PIECES[site.stuff] ?? 0) * Math.sqrt(power) * share); i > 0 && jets.length; i--) {
            const { bearing, rise, height } = random.pick(jets);
            const angle = bearing + random.spread(0.25), up = getSpeedFor(Math.min(HIGHEST, height) * random.range(0.2, 0.7), AIR);
            const out = up / Math.tan(rise), from = radius * 0.4 * random.next();
            const type = staying.take(STAYS) ? this.pick(site) : this.getPassing(site);
            bodies.spawn(type, site.x + Math.cos(angle) * from, site.y + 10, site.z + Math.sin(angle) * from, Math.cos(angle) * out, up, Math.sin(angle) * out, -1, row);
        }
    }
    private pick({ stuff, dug }: Site): BodyType {
        const { random } = this.ctx;
        switch (stuff) {
            case Stuff.Meadow:
                return dug < 10 && random.chance(0.6) ? this.sod : this.clod;
            case Stuff.Rock:
                return this.stone;
            case Stuff.Asphalt:
                return random.chance(0.7) ? this.slab : this.stone;
            case Stuff.Concrete:
                return random.chance(0.22) ? this.rod : random.chance(0.75) ? this.slab : this.stone;
            default:
                return this.clod;
        }
    }
    /** These sink in soon. */
    private getPassing({ stuff }: Site): BodyType {
        const { clod, mudClod, rubble } = this.types;
        return stuff === Stuff.Mud ? mudClod : stuff === Stuff.Rock || stuff === Stuff.Asphalt || stuff === Stuff.Concrete ? rubble : clod;
    }
}
