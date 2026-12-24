import type { SoundTools } from "./SoundTools";
import type { Trees } from "./Trees";
/** Wind in units per second below which no gust is heard, from which it is a strong one, and one that tears things away. */
const BREEZE = 140;
const STRONG = 430;
const GALE = 850;
/** How much stronger than before the wind gets in a gust. */
const RISE = 1.15;
/** Seconds the ear takes to get used to a wind. */
const HABIT = 3;
const PAUSE = [4, 8] as const;
const WIDTH = 0.6;
/** A gust that the grass and the smoke show goes by with the wind. */
export class Gusts {
    private usual = 0;
    private pause = 0;
    constructor(private tools: SoundTools, private trees: Trees) { }
    /** @param seconds Match time */
    update(seconds: number): void {
        const { ctx: { wind, random }, voices } = this.tools;
        const speed = Math.hypot(wind.x, wind.z);
        this.pause -= seconds;
        if (this.pause <= 0 && speed > BREEZE && speed > this.usual * RISE) {
            this.pause = random.range(...PAUSE);
            const isStrong = speed > STRONG;
            const name = speed > GALE ? "gustGale" : isStrong ? "gustStrong" : "gustSoft";
            const side = wind.x - wind.z > 0 ? WIDTH : -WIDTH;
            voices.request(name, Math.min(1.2, 0.5 + speed / (isStrong ? 1200 : 600)), -side, { panTo: side });
            this.trees.blowAt(isStrong ? 0.9 : 0.5);
        }
        this.usual += (speed - this.usual) * (1 - Math.exp(-seconds / HABIT));
    }
}
