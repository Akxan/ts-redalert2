import type { Blast } from "../../core/VfxSignals";
import type { SingleName } from "../levels";
import type { SoundTools } from "../SoundTools";
import { getBed, type Bed } from "./bed";
/** What an explosion throws up from each ground and what comes down again. The recordings begin with the explosion. */
const RAINS: Readonly<Record<Bed, SingleName>> = {
    soil: "soilRain", hard: "stoneRain", rock: "stoneRain", sand: "sandRain", snow: "snowRain", mud: "mudRain", water: "waterRain", ice: "iceBreak",
};
/** Smaller explosions throw up nothing that one could hear. */
const LEAST = 0.22;
/** World units above the ground from which on an explosion does not reach it, for one of power 1, and close to a roof. */
const HIGH = 115;
const ROOF = 60;
/** Earth, stones and water that a shell throws up come down again. */
export class Downpour {
    constructor(private tools: SoundTools) { }
    /** @param material What was hit if it was not the ground */
    blast({ x, y, z, power, kind, material }: Blast & { material?: number }): void {
        const { voices, ctx, ctx: { ground } } = this.tools;
        if (material || power < LEAST || (kind !== "shell" && kind !== "nuke")) {
            return;
        }
        const floor = ground.floorY(x, z, y);
        const isOnRoof = ground.hasRoof(x, z) && y > ground.roofY(x, z) - ROOF;
        if (isOnRoof || y - floor > HIGH * Math.max(1, power)) {
            return;
        }
        const size = Math.sqrt(Math.min(6, power));
        voices.play(RAINS[getBed(ctx, x, floor, z)], { x, y: floor, z }, Math.min(1.3, 0.45 + 0.5 * size), { pitch: 1.14 - 0.13 * size });
    }
}
