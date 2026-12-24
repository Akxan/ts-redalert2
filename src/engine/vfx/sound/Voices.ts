import type { VfxRandom } from "../core/VfxRandom";
import { MATCH_BOOK, type SingleName } from "./levels";
import type { Listener } from "./Listener";
import type { SoundBank } from "./SoundBank";
import type { SoundDesk } from "./SoundDesk";
import { VoicePool, type VoiceOptions } from "./VoicePool";
/** Hertz that are left of a sound at the edge of what can be heard in the thickest snow, and how much more of one in the middle of the view. */
const MUFFLED = 1000;
const CLEARER = 9;
interface Place {
    x: number;
    y: number;
    z: number;
}
/** The single sounds of a match, most of them at a place of the battlefield. */
export class Voices extends VoicePool<SingleName> {
    /** 0 = clear air, 1 = so much snow falls that things sound dull, the farther away the duller. */
    haze = 0;
    constructor(desk: SoundDesk, bank: SoundBank, private listener: Listener, random: VfxRandom) {
        super(desk, bank, random, MATCH_BOOK);
    }
    /** @param loudness 1 = as in `levels` */
    play(name: SingleName, { x, y, z }: Place, loudness: number = 1, options?: VoiceOptions): void {
        const nearness = this.listener.getNearness(x, y, z, MATCH_BOOK.singleSpecs[name].reach);
        if (nearness > 0) {
            this.request(name, loudness * nearness, this.listener.getPan(x, z), this.haze > 0 ? { ...options, tone: this.muffle(nearness, options?.tone) } : options);
        }
    }
    private muffle(nearness: number, tone: number = Infinity): number {
        return Math.min(tone, (MUFFLED * Math.pow(CLEARER, nearness)) / this.haze);
    }
}
