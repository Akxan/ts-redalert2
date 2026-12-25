import { Coords } from "@/game/Coords";
import type { Jolt, Underfoot } from "../core/Underfoot";
import type { FarAction, Material, Strike } from "../core/VfxSignals";
import { getForceLevel } from "../hits/hitTable";
import { toPlace } from "../weather/places";
import type { SingleName } from "./levels";
import type { SoundTools } from "./SoundTools";
/** The same three degrees as in the picture: a graze, a solid and a heavy hit. */
const STRIKES: Record<Material, readonly [SingleName, SingleName, SingleName]> = {
    metal: ["kickMetal", "metalPlate", "metalHeavy"],
    brass: ["kickMetal", "metalPlate", "metalPipe"],
    stone: ["kickStone", "stoneSmall", "stoneBig"],
    wood: ["kickWood", "woodPlank", "woodBreak"],
    glass: ["glassShards", "glassShards", "glassWindow"],
    flesh: ["flesh", "flesh", "flesh"],
};
/** What glances off rings high and short. */
const RICOCHET = 1.5;
/** Hertz above which a gun behind the horizon is dull. */
const FAR = 240;
/** Seconds per tile that the sound of a far gun needs, as for thunder. */
const DELAY = 0.07;
/** The shots of a barrage run into each other, one rumble in so many seconds is enough. */
const BARRAGE = 2.2;
const HARD: ReadonlySet<Underfoot> = new Set<Underfoot>(["paved", "rock", "metal", "wood"]);
const LOOSE: Partial<Record<Underfoot, SingleName>> = {
    snow: "snowPuff", slush: "squelch", mud: "squelch", sand: "sandPuff", puddle: "splashSmall", water: "splashSmall",
};
/** What a weapon does to bodies, whatever `WeaponHits` does not know, the knocks of rough ground, and the guns of the war beyond the map. */
export class Blows {
    private quiet = 0;
    constructor(private tools: SoundTools) { }
    /** @param seconds Match time */
    update(seconds: number): void {
        this.quiet -= seconds;
    }
    strike({ x, y, z, force, isBlocked, material }: Strike): void {
        const { voices } = this.tools;
        if (isBlocked) {
            voices.play(material === "metal" ? "metalPipe" : STRIKES[material][0], { x, y, z }, 0.6, { pitch: RICOCHET });
            return;
        }
        voices.play(STRIKES[material][getForceLevel(force)], { x, y, z }, 0.55 + 0.6 * force, { pitch: 1.2 - 0.3 * force });
    }
    /** The rim of a crater breaks off, a hull hits the bottom, tracks find hold again. */
    jolt({ x, y, z, what, on, heft, force }: Jolt): void {
        const { voices } = this.tools;
        const loudness = (0.4 + 0.6 * force) * (0.5 + 0.5 * heft);
        if (what === "bottom") {
            voices.play(HARD.has(on) ? "metalHeavy" : "metalSoft", { x, y, z }, loudness, { pitch: 0.95 - 0.25 * heft });
        }
        else {
            voices.play(LOOSE[on] ?? (HARD.has(on) ? "scrapeStone" : "gravelSpill"), { x, y, z }, loudness);
        }
    }
    farAction({ kind, x, z, strength }: FarAction): void {
        if (kind !== "gun" || this.quiet > 0) {
            return;
        }
        this.quiet = BARRAGE;
        const { voices, listener, ctx: { view } } = this.tools;
        const center = toPlace(view.centerX, view.centerY);
        const distance = Math.hypot(x - center.x, z - center.z) / Coords.LEPTONS_PER_TILE;
        voices.request("rumble", 0.2 + 0.25 * strength, listener.getPan(x, z), { delay: distance * DELAY, pitch: 0.8, tone: FAR });
    }
}
