/** A sound, or the part of a file that holds it. */
export interface Playable {
    /** Names the file: several parts may lie in the same one. */
    readonly file: string;
    load(): Promise<ArrayBuffer>;
    /** Seconds. Without them the whole file is meant. */
    readonly start?: number;
    readonly seconds?: number;
    /** In dB. Never so much that it is distorted. */
    readonly gain?: number;
}
/** What is heard of a decoded file, in seconds. */
export interface Part {
    readonly buffer: AudioBuffer;
    readonly start: number;
    readonly seconds: number;
}
interface Voice {
    readonly part: Part;
    readonly source: AudioBufferSourceNode;
    readonly gain: GainNode;
    /** Time of the context at which the part would have begun from its start. */
    readonly began: number;
}
/** Decoded files are kept up to so many seconds, for whoever wants to hear one again. */
const KEPT_SECONDS = 240;
/** Seconds. A sound that is cut off at once clicks. */
const FADE = 0.012;
/** Plays one sound at a time, all of them through the same context. */
export class SoundPlayer {
    /** A sound has begun, ended or been stopped. */
    onChange: () => void = () => { };
    /** Made with the first click: before that no browser lets a page be heard. */
    private context?: AudioContext;
    private output?: GainNode;
    private voice?: Voice;
    /** Goes up with every wish, so that a slow file does not drown the next one. */
    private wish = 0;
    private readonly kept = new Map<string, AudioBuffer>();
    constructor(private volume: number, private readonly createContext: () => AudioContext = () => new AudioContext()) { }
    get isPlaying(): boolean {
        return !!this.voice;
    }
    /** How much of the sound has been heard, 0..1. */
    get share(): number {
        const { voice, context } = this;
        return voice && context ? Math.min(1, Math.max(0, (context.currentTime - voice.began) / voice.part.seconds)) : 0;
    }
    /** @param volume 0..1 */
    setVolume(volume: number): void {
        this.volume = volume;
        this.output?.gain.setTargetAtTime(toGain(volume), this.context!.currentTime, 0.01);
    }
    /**
     * Stops what is heard and plays this one.
     * @param from Share of it that is left out, 0..1
     * @returns What is heard, or undefined if something else has been asked for in the meantime
     * @throws If the file cannot be loaded or decoded
     */
    async play(sound: Playable, from: number = 0): Promise<Part | undefined> {
        this.stop();
        const wish = ++this.wish, context = this.context ??= this.open();
        if (context.state === 'suspended') {
            void context.resume();
        }
        const buffer = await this.decode(sound, context);
        if (wish !== this.wish) {
            return undefined;
        }
        const start = Math.min(sound.start ?? 0, buffer.duration), seconds = Math.min(sound.seconds ?? Infinity, buffer.duration - start), part = { buffer, start, seconds };
        const source = context.createBufferSource(), gain = context.createGain(), offset = seconds * from;
        source.buffer = buffer;
        gain.gain.value = findGain(sound.gain ?? 0, part);
        source.connect(gain).connect(this.output!);
        source.start(0, start + offset, seconds - offset);
        const voice = this.voice = { part, source, gain, began: context.currentTime - offset };
        source.onended = () => {
            if (this.voice === voice) {
                this.voice = undefined;
                this.onChange();
            }
        };
        this.onChange();
        return part;
    }
    stop(): void {
        this.wish++;
        const { voice, context } = this;
        if (voice && context) {
            this.voice = undefined;
            voice.gain.gain.setTargetAtTime(0, context.currentTime, FADE / 3);
            voice.source.stop(context.currentTime + FADE * 2);
            this.onChange();
        }
    }
    dispose(): void {
        this.onChange = () => { };
        this.stop();
        this.kept.clear();
        void this.context?.close();
        this.context = this.output = undefined;
    }
    private open(): AudioContext {
        const context = this.createContext();
        this.output = context.createGain();
        this.output.gain.value = toGain(this.volume);
        this.output.connect(context.destination);
        return context;
    }
    private async decode({ file, load }: Playable, context: AudioContext): Promise<AudioBuffer> {
        const { kept } = this, buffer = kept.get(file) ?? await context.decodeAudioData(await load());
        // The latest one to the end of the line. Those at its head go first.
        kept.delete(file);
        kept.set(file, buffer);
        let seconds = 0;
        for (const [name, { duration }] of [...kept].reverse()) {
            seconds += duration;
            if (seconds > KEPT_SECONDS && name !== file) {
                kept.delete(name);
            }
        }
        return buffer;
    }
}
/** The ear hears half of the way as half as loud. */
function toGain(volume: number): number {
    return volume * volume;
}
function findGain(decibels: number, { buffer, start, seconds }: Part): number {
    const wanted = Math.pow(10, decibels / 20);
    if (wanted <= 1) {
        return wanted;
    }
    let peak = 0;
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const samples = buffer.getChannelData(channel), end = Math.min(samples.length, Math.floor((start + seconds) * buffer.sampleRate));
        for (let i = Math.floor(start * buffer.sampleRate); i < end; i++) {
            peak = Math.max(peak, Math.abs(samples[i]));
        }
    }
    return Math.max(1, Math.min(wanted, 0.95 / Math.max(peak, 0.001)));
}
