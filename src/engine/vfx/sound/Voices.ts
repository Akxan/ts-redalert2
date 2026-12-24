import type { VfxRandom } from "../core/VfxRandom";
import { MATCH_BOOK, type SingleName } from "./levels";
import type { Listener } from "./Listener";
import type { SoundBank } from "./SoundBank";
import type { SoundDesk } from "./SoundDesk";
import { VoicePool, type VoiceOptions } from "./VoicePool";
/** Hertz that are left of a sound at the edge of what can be heard in the thickest snow, and how much more of one in the middle of the view. */
const MUFFLED = 1000;
const CLEARER = 9;
/** Air takes the high tones first: hertz that are left close by, pixels after which only a tenth of them is left, and the share of that for a view from high above. */
const CLEAR = 16_000;
const THICK = 500;
const FROM_ABOVE = 0.45;
/** Less of it nobody hears. */
const THIN = 0.03;
/** Seconds that sound needs for a pixel at zoom 1, a third of a second for hundred metres. What one sees is heard in its moment. */
const SLOWNESS = 0.000486;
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
        const { listener } = this;
        const nearness = listener.getNearness(x, y, z, MATCH_BOOK.singleSpecs[name].reach);
        if (nearness <= 0) {
            return;
        }
        const outside = listener.getOutside(x, y, z);
        const air = outside / THICK + listener.height * FROM_ABOVE;
        const isFar = air > THIN;
        const distant = isFar || this.haze > 0 ? { ...options, tone: this.muffle(nearness, isFar ? CLEAR * Math.pow(10, -air) : Infinity, options?.tone) } : options;
        this.request(name, loudness * nearness, listener.getPan(x, z), outside > 0 ? { ...distant, delay: (options?.delay ?? 0) + outside * SLOWNESS } : distant);
    }
    private muffle(nearness: number, far: number, tone: number = Infinity): number {
        return Math.min(tone, far, this.haze > 0 ? (MUFFLED * Math.pow(CLEARER, nearness)) / this.haze : Infinity);
    }
}
