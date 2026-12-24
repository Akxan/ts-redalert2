import type { VfxRandom } from "../core/VfxRandom";
import { toFactor, type SoundBook } from "./levels";
import { Playback } from "./Playback";
import type { SoundBank } from "./SoundBank";
import type { SoundDesk } from "./SoundDesk";
/** Quieter than this nobody hears it. */
const SILENCE = 0.02;
export interface LoopTools {
    readonly desk: SoundDesk;
    readonly bank: SoundBank;
    readonly random: VfxRandom;
}
/** An endless sound that follows the wanted loudness. It exists only while there is something to hear. */
export class LoopPlayer<Name extends string> {
    private playback?: Playback;
    private level = 0;
    constructor(private name: Name, private tools: LoopTools, private book: Pick<SoundBook<string, Name>, "loops" | "loopSpecs">) { }
    get isPlaying(): boolean {
        return !!this.playback;
    }
    /**
     * @param target Wanted loudness, 1 = as in the book
     * @param fade Seconds from silence to 1
     */
    update(seconds: number, target: number, fade: number, pan: number = 0, rate: number = 1): void {
        const wanted = target > SILENCE ? target : 0;
        if (!this.playback || this.playback.isOver) {
            this.level = 0;
            this.playback = wanted > 0 ? this.start(pan, rate) : undefined;
            return;
        }
        const step = seconds / fade;
        this.level += Math.max(-step, Math.min(step, wanted - this.level));
        if (this.level <= 0) {
            this.stop();
            return;
        }
        this.playback.setVolume(this.getVolume());
        this.playback.setPan(pan);
        this.playback.setRate(rate);
    }
    stop(): void {
        this.playback?.stop();
        this.playback = undefined;
    }
    private getVolume(): number {
        return this.level * toFactor(this.book.loopSpecs[this.name].level - this.book.loops[this.name][3]);
    }
    private start(pan: number, rate: number): Playback | undefined {
        const { desk, bank, random } = this.tools;
        const { context } = desk;
        const [file, start, most] = this.book.loops[this.name];
        const buffer = context && bank.get(file, context);
        if (!buffer) {
            return undefined;
        }
        const seconds = Math.min(most, buffer.duration - start);
        return new Playback(desk.getInput(this.book.loopSpecs[this.name].bus), {
            buffer, loop: [start, start + seconds], offset: start + random.next() * seconds, volume: 0, pan, rate,
        });
    }
}
