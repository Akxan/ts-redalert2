import { EffectsQuality } from "@/performance/quality/VisualQuality";
import type { Blast, Clatter, Material, Place, Shot, Strike } from "../../core/VfxSignals";
import type { Impacts } from "../Impacts";
import type { SingleName } from "../levels";
import type { SoundTools } from "../SoundTools";
import { Downfalls } from "./Downfalls";
import { Downpour } from "./Downpour";
import { Pieces } from "./Pieces";
import { Salvo } from "./Salvo";
import { WeaponHits } from "./WeaponHits";
/** Files that every battle needs, the most important ones first, and those with more variety for devices with enough memory. */
const FILES = ["hits/bullets", "hits/shells"];
const MORE_FILES = ["hits/pieces", "hits/soils", "hits/rattles"];
const VARIETY = ["hits/bulletsMore", "hits/shellsMore", "hits/piecesMore", "hits/walls", "hits/trees", "hits/heavies", "hits/hulls"];
/** What one hears of somebody who welds, hammers or fills a hole: the recording, how loud and how high. */
const MENDING: Partial<Record<Material, readonly (readonly [name: SingleName, loudness: number, pitch: number])[]>> = {
    metal: [["arcMetal", 0.35, 1.1], ["metalPlate", 0.5, 1.12], ["kickMetal", 1.1, 1]], stone: [["stoneSmall", 0.7, 1.1], ["kickStone", 1.2, 1]],
    wood: [["woodPlank", 0.6, 1.15], ["kickWood", 1.2, 1]],
};
/** Seconds after which they are loaded. */
const PRELOAD_DELAY = 3;
/** Everything one hears of hits, falling things and destruction. Whatever is not known here stays with `Blows` and `Impacts`. */
export class HitSounds {
    readonly downfalls: Downfalls;
    private salvo: Salvo;
    private weapons: WeaponHits;
    private pieces: Pieces;
    private downpour: Downpour;
    private preloadDelay = PRELOAD_DELAY;
    constructor(private tools: SoundTools, private impacts: Impacts) {
        this.salvo = new Salvo(tools);
        this.weapons = new WeaponHits(tools, this.salvo);
        this.pieces = new Pieces(tools, impacts);
        this.downpour = new Downpour(tools);
        this.downfalls = new Downfalls(tools);
    }
    /** @param seconds Match time */
    update(seconds: number): void {
        this.preload(seconds);
        this.salvo.update(seconds);
        this.weapons.update(seconds);
        this.downfalls.update(seconds);
    }
    /** Forgets what waits, after a time in which nobody listened. */
    clear(): void {
        this.weapons.clear();
        this.downfalls.clear();
    }
    /** @returns False for what is not known here */
    strike(strike: Strike): boolean {
        return this.weapons.strike(strike);
    }
    shot(shot: Shot): void {
        this.weapons.shot(shot);
    }
    blast(blast: Blast): void {
        this.weapons.blast(blast);
        this.downpour.blast(blast);
    }
    /** @returns False for what is not known here */
    clatter(clatter: Clatter): boolean {
        return this.downfalls.clatter(clatter) || this.pieces.clatter(clatter);
    }
    splash({ x, y, z, size, isBody }: Place & { size: number; isBody?: boolean }): void {
        if (isBody) {
            this.tools.voices.play("bodySplash", { x, y, z }, Math.min(1.3, 0.55 + 0.3 * size), { pitch: 1.15 - 0.1 * size });
        }
        else {
            this.impacts.splash(x, y, z, size);
        }
    }
    mend({ x, y, z, material }: Place & { material: Material }): void {
        const { voices, ctx: { random } } = this.tools, work = MENDING[material];
        if (work) {
            const [name, loudness, pitch] = random.pick(work);
            voices.play(name, { x, y, z }, loudness, { pitch });
        }
    }
    private preload(seconds: number): void {
        const { desk: { context }, bank, ctx: { quality: { tier } } } = this.tools;
        if (this.preloadDelay > 0 && (this.preloadDelay -= seconds) <= 0 && context) {
            bank.preload([...FILES, ...(tier > EffectsQuality.Low ? MORE_FILES : []), ...(tier > EffectsQuality.Medium ? VARIETY : [])], context);
        }
    }
}
