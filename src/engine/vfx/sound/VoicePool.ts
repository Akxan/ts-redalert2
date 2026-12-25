import type { VfxRandom } from "../core/VfxRandom";
import { toFactor, type SoundBook } from "./levels";
import { Playback } from "./Playback";
import type { SoundBank } from "./SoundBank";
import type { SoundDesk } from "./SoundDesk";
/** Seconds a sound may come late, because another one of its kind was just heard or its file has to be loaded first. */
const PATIENCE = 0.12;
const PATIENCE_MAJOR = 2.5;
/** Quieter than this nobody hears it. */
const SILENCE = 0.04;
/** How much softer a small sound gets for every other one at that moment, so that a big fight does not turn into noise. */
const CROWDING = 0.06;
/** Seconds in which a recording comes up that does not start at its beginning. */
const RISE = 0.05;
/** A decoder may add this many seconds of silence in front of a file. */
const DECODER_DELAY = 0.05;
export interface VoiceOptions {
    pitch?: number;
    /** Seconds until it starts. */
    delay?: number;
    /** Hertz above which it gets dull. */
    tone?: number;
    /** Where it wanders to while it is heard, and how many seconds that takes. */
    panTo?: number;
    panSeconds?: number;
    /** Which recording of its kind, any if missing. */
    take?: number;
    /** Seconds of the recording that are left out at its beginning. */
    skip?: number;
}
interface Voice {
    playback: Playback;
    isMajor: boolean;
    volume: number;
    seconds: number;
    secondsLeft: number;
}
/** The one sound of a kind that waits to be played. */
interface Slot<Name> extends VoiceOptions {
    name: Name;
    /** 0 = nothing waits */
    loudness: number;
    pan: number;
    /** Seconds it has been waiting. */
    age: number;
    /** Seconds until this kind may be heard again. */
    gap: number;
    /** Recording that was heard last. */
    last?: number;
    /** Recording that comes next. */
    next: number;
}
/** Plays single sounds, few at a time and no kind too often. Of several of a kind at once the loudest is taken. */
export class VoicePool<Name extends string> {
    limit = 12;
    /** How many recordings of a kind are used. */
    variety = Infinity;
    /** When all voices are taken, a sound has to be louder than another one by this factor to end it. */
    dominance = 1;
    private voices: Voice[] = [];
    private slots = new Map<Name, Slot<Name>>();
    constructor(private desk: SoundDesk, private bank: SoundBank, private random: VfxRandom, private book: Pick<SoundBook<Name, string>, "singles" | "singleSpecs">) { }
    /** @param loudness 1 = as in the book */
    request(name: Name, loudness: number, pan: number, { pitch, delay, tone, panTo, panSeconds, take, skip }: VoiceOptions = {}): void {
        const slot = this.getSlot(name);
        if (loudness > Math.max(SILENCE, slot.loudness)) {
            Object.assign(slot, { loudness, pan, panTo, panSeconds, pitch, delay, tone, take, skip, age: 0 });
        }
    }
    /** Loads the recording that comes next, for something that will soon be heard. */
    prepare(name: Name): void {
        const { context } = this.desk;
        if (context) {
            this.bank.preload([this.book.singles[name][this.getSlot(name).next][0]], context);
        }
    }
    /** @param seconds Real seconds */
    update(seconds: number): void {
        for (const voice of this.voices) {
            voice.secondsLeft -= seconds;
        }
        this.voices = this.voices.filter(({ secondsLeft, playback }) => secondsLeft > 0 && !playback.isOver);
        for (const slot of this.slots.values()) {
            slot.gap -= seconds;
            if (slot.loudness > 0 && !(slot.gap <= 0 && this.start(slot))) {
                slot.age += seconds;
                if (slot.age > (slot.delay ?? 0) + this.getPatience(slot.name)) {
                    slot.loudness = 0;
                }
            }
        }
    }
    /** Forgets what waits. */
    clear(): void {
        this.slots.forEach((slot) => slot.loudness = 0);
    }
    stop(): void {
        this.clear();
        this.voices.splice(0).forEach(({ playback }) => playback.stop());
    }
    /** Returns whether the matter is settled. */
    private start(slot: Slot<Name>): boolean {
        const { desk: { context }, random, voices, book } = this;
        const { bus, level, spread, gap, major } = book.singleSpecs[slot.name];
        const takes = book.singles[slot.name];
        let chosen = slot.take ?? slot.next;
        let buffer = context && this.bank.get(takes[chosen][0], context);
        if (!buffer && context && slot.take === undefined) {
            // Another one is better than silence while that one is on its way.
            const isLoaded = (i: number) => i < this.variety && this.bank.has(takes[i][0]);
            let other = takes.findIndex((_, i) => i !== slot.last && isLoaded(i));
            // A great sound can wait, nobody should hear the same thunder twice in a row.
            if (other < 0 && !major && slot.last !== undefined && isLoaded(slot.last)) {
                other = slot.last;
            }
            if (other >= 0) {
                chosen = other;
                buffer = this.bank.get(takes[other][0], context);
            }
        }
        if (!buffer) {
            return false;
        }
        const { skip = 0 } = slot;
        const [, first, most, loudness] = takes[chosen];
        const start = first + skip;
        const seconds = Math.min(most - skip, buffer.duration - start);
        const room = major ? 1 : 1 / (1 + CROWDING * voices.length);
        const volume = slot.loudness * toFactor(level) * room * random.range(0.85, 1.15);
        slot.loudness = 0;
        if (voices.length >= this.limit && !this.makeRoom(major ? Infinity : volume)) {
            return true;
        }
        const { pitch = 1, delay = 0, pan, panTo, panSeconds, tone, age } = slot;
        const rate = pitch * (1 + random.spread(spread));
        const wait = Math.max(0, delay - age);
        const playback = new Playback(this.desk.getInput(bus), {
            buffer, offset: start, seconds: seconds + DECODER_DELAY, volume: volume / toFactor(loudness), pan, rate, delay: wait, panTo, panSeconds, tone,
            rise: skip && RISE,
        });
        const length = wait + seconds / rate;
        voices.push({ playback, isMajor: major, volume, seconds: length, secondsLeft: length });
        // Uneven like chance itself: with the same pause every time a crowd would sound like a motor.
        slot.gap = major ? gap : gap * Math.min(3, Math.max(0.2, -Math.log(1 - random.next())));
        slot.last = chosen;
        slot.next = this.pickTake(takes.length, chosen);
        return true;
    }
    private getPatience(name: Name): number {
        const { patience, major } = this.book.singleSpecs[name];
        return patience ?? (major ? PATIENCE_MAJOR : PATIENCE);
    }
    /** Ends the quietest sound if it is quieter than a new one. */
    private makeRoom(volume: number): boolean {
        let quietest = -1;
        let least = volume / this.dominance;
        this.voices.forEach((voice, i) => {
            // They all fade away.
            const now = (voice.volume * voice.secondsLeft) / voice.seconds;
            if (!voice.isMajor && now < least) {
                least = now;
                quietest = i;
            }
        });
        if (quietest < 0) {
            return false;
        }
        this.voices.splice(quietest, 1)[0].playback.stop();
        return true;
    }
    private getSlot(name: Name): Slot<Name> {
        let slot = this.slots.get(name);
        if (!slot) {
            slot = { name, loudness: 0, pan: 0, age: 0, gap: 0, next: this.pickTake(this.book.singles[name].length, -1) };
            this.slots.set(name, slot);
        }
        return slot;
    }
    /** Another one than the last, as long as there is a choice. */
    private pickTake(count: number, last: number): number {
        const { random } = this;
        const usable = Math.min(count, this.variety);
        if (last < 0 || last >= usable || usable < 2) {
            return random.int(0, usable - 1);
        }
        const take = random.int(0, usable - 2);
        return take < last ? take : take + 1;
    }
}
