import { ChannelType } from "@/engine/sound/ChannelType";
import { MATCH_BOOK, toFactor, type LoopName } from "./levels";
import { LoopPlayer } from "./LoopPlayer";
import type { SoundTools } from "./SoundTools";
/** A loop of a match. Those of the surroundings are not played while they would drown in the others. */
export class SoundLoop extends LoopPlayer<LoopName> {
    constructor(private loop: LoopName, private match: SoundTools) {
        const { desk, bank, ctx: { random } } = match;
        super(loop, { desk, bank, random }, MATCH_BOOK);
    }
    update(seconds: number, target: number, fade: number, pan?: number, rate?: number): void {
        super.update(seconds, target > 0 && this.isHeard(target) ? target : 0, fade, pan, rate);
        if (this.isPlaying) {
            this.match.bank.touch(MATCH_BOOK.loops[this.loop][0]);
        }
    }
    private isHeard(target: number): boolean {
        const { bus, level } = MATCH_BOOK.loopSpecs[this.loop];
        return bus !== ChannelType.Ambient || this.match.masking.isHeard(target * toFactor(level), this.isPlaying);
    }
}
