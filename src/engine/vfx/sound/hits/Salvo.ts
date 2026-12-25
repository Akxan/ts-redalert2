import type { Place } from "../../core/VfxSignals";
import type { SingleName } from "../levels";
import type { SoundTools } from "../SoundTools";
/** What many bullets at once sound like. Those in snow are too soft to run into each other. */
const RATTLES: Partial<Record<SingleName, SingleName>> = {
    shotArmor: "rattleArmor", shotSheet: "rattleSheet", shotStone: "rattleStone", shotEarth: "rattleEarth", shotSand: "rattleEarth", shotMud: "rattleEarth",
    shotWater: "rattleWater",
};
/** Seconds after which only a third of the bullets is still in the ear. */
const MEMORY = 0.45;
/** So many of them one can tell apart. */
const APART = 6;
/** Seconds from one rattle to the next, which overlap a little, and the crowd that makes them as loud as in `hitLevels`. */
const PAUSE = 0.72;
const CROWD = 12;
/** Share of the single bullets that stay in front of the rattle at least, and how loud they are. */
const LEAST = 0.25;
const BEHIND = 0.8;
interface Rush {
    /** Bullets within the last moments. */
    density: number;
    pause: number;
}
/** Lets the bullets of a firefight melt into one another: a few single ones in front of a rattle, instead of a drum roll of the same knock. */
export class Salvo {
    private rushes = new Map<SingleName, Rush>();
    constructor(private tools: SoundTools) { }
    /** @param seconds Match time */
    update(seconds: number): void {
        const rest = Math.exp(-seconds / MEMORY);
        for (const rush of this.rushes.values()) {
            rush.density *= rest;
            rush.pause -= seconds;
        }
    }
    /** One more bullet hits. @returns How loud it still is by itself, 0 if it is lost in the crowd */
    join(name: SingleName, place: Place): number {
        const rattle = RATTLES[name];
        if (!rattle) {
            return 1;
        }
        const { voices, ctx: { random } } = this.tools;
        let rush = this.rushes.get(rattle);
        if (!rush) {
            this.rushes.set(rattle, (rush = { density: 0, pause: 0 }));
        }
        rush.density++;
        if (rush.density <= APART) {
            return 1;
        }
        if (rush.pause <= 0) {
            rush.pause = PAUSE * random.range(0.85, 1.15);
            voices.play(rattle, place, Math.min(1.25, 0.5 + (0.5 * rush.density) / CROWD));
        }
        return random.chance(Math.max(LEAST, APART / rush.density)) ? BEHIND : 0;
    }
}
