import { ChannelType } from "@/engine/sound/ChannelType";
/** The part of the audio system of the game that the effects use. */
export interface AudioOutput {
    /** Where sounds enter a channel. Undefined while there is no audio. */
    getInput(channel: ChannelType): AudioNode | undefined;
}
/** The surroundings follow the volume of ambient sounds, whatever units and pieces do that of the effects. */
export type Bus = ChannelType.Ambient | ChannelType.Effect;
const BUSES: readonly Bus[] = [ChannelType.Ambient, ChannelType.Effect];
/** Time constants in seconds. */
const FADE_IN = 0.35;
const FADE_OUT = 0.07;
const DUCK = 0.06;
const RECOVER = 0.9;
/** Guns, explosions and voices make room for themselves: how loud they are in dB when the surroundings begin to step back, and how far these do. */
const LOUD = -30;
const DUCK_SHARE = 0.35;
const DEEPEST = 6;
const LISTEN_SECONDS = 0.05;
/** Whoever speaks has to be understood: loudness of a voice in dB that counts as speech, and the share that is left of hits and steps meanwhile. */
const SPEECH = -38;
const BELOW_SPEECH = 0.66;
/** Time constants in seconds with which they step back and come again. */
const GIVE_WAY = 0.05;
const RETURN = 0.5;
/** Milliseconds until everything has faded out. */
const LAST_SOUNDS = 400;
/** Hertz that are left of the surroundings for ears that a blast has just hit, and seconds until these close. */
const DEAF = 420;
const CLOSING = 0.03;
/** Changes of a volume below this cannot be heard. */
const STEP = 0.01;
/**
 * The way of all sounds of the effects into the channels of the game. Only listens to the sounds of the game
 * and never touches them.
 */
export class SoundDesk {
    private inputs = new Map<Bus, GainNode>();
    private levels = new Map<Bus, number>();
    private wired?: BaseAudioContext;
    /** Channels of the game and what listens to them. */
    private ears = new Map<AudioNode, AnalyserNode>();
    private samples = new Float32Array(1024);
    private clock = 0;
    private duck = 1;
    private isSpoken = false;
    /** Between the surroundings and their channel while the ears recover, and for how many seconds it is still needed. */
    private numbness?: BiquadFilterNode;
    private numb = 0;
    constructor(private audio?: AudioOutput) { }
    /** Uses the audio of the match unless there is one already. */
    connect(audio: AudioOutput | undefined): void {
        this.audio ??= audio;
    }
    /** Undefined while nothing can be heard: there is no audio, or the browser waits for a click. */
    get context(): BaseAudioContext | undefined {
        const context = this.audio?.getInput?.(ChannelType.Ambient)?.context;
        return context?.state === "running" ? context : undefined;
    }
    /** Only while there is a `context`. */
    getInput(bus: Bus): AudioNode {
        return this.inputs.get(bus)!;
    }
    /** @param isAudible False fades everything out, for a paused match */
    update(seconds: number, isAudible: boolean): void {
        const { context } = this;
        if (!context) {
            return;
        }
        if (context !== this.wired) {
            this.wire(context);
        }
        this.clock += seconds;
        if (this.clock >= LISTEN_SECONDS) {
            this.clock = 0;
            this.duck = Math.pow(10, -Math.min(DEEPEST, Math.max(0, this.measure() - LOUD) * DUCK_SHARE) / 20);
        }
        const isStarting = !this.levels.get(ChannelType.Effect);
        this.fade(ChannelType.Effect, !isAudible ? 0 : this.isSpoken ? BELOW_SPEECH : 1, !isAudible ? FADE_OUT : isStarting ? FADE_IN : this.isSpoken ? GIVE_WAY : RETURN);
        if (this.numbness && (this.numb -= seconds) <= 0) {
            this.recover();
        }
        const isRising = this.duck > this.levels.get(ChannelType.Ambient)!;
        this.fade(ChannelType.Ambient, isAudible ? this.duck : 0, !isAudible ? FADE_OUT : isRising ? RECOVER : DUCK);
    }
    /** A heavy blast has hit the ears: all that surrounds one is dull at once and comes back slowly. @param seconds Until everything is as before */
    deafen(seconds: number): void {
        const { wired } = this;
        if (!wired) {
            return;
        }
        if (!this.numbness) {
            const input = this.inputs.get(ChannelType.Ambient)!, channel = this.audio!.getInput(ChannelType.Ambient)!;
            // As long as it lets everything pass nobody hears that it is there.
            this.numbness = new BiquadFilterNode(wired, { frequency: wired.sampleRate / 2, Q: 0 });
            this.numbness.connect(channel);
            input.connect(this.numbness);
            input.disconnect(channel);
        }
        const { frequency } = this.numbness, { currentTime } = wired;
        frequency.cancelScheduledValues(currentTime);
        frequency.setTargetAtTime(DEAF, currentTime, CLOSING);
        frequency.setValueAtTime(DEAF, currentTime + 0.25 * seconds);
        frequency.exponentialRampToValueAtTime(wired.sampleRate / 2, currentTime + seconds);
        this.numb = 1.1 * seconds;
    }
    /** Fades out until the next `update`, which does not come while the tab is in the background. */
    mute(): void {
        if (this.wired) {
            BUSES.forEach((bus) => this.fade(bus, 0, FADE_OUT));
        }
    }
    dispose(): void {
        this.mute();
        const inputs = [...this.inputs.values()];
        setTimeout(() => inputs.forEach((input) => input.disconnect()), LAST_SOUNDS);
        this.unwire();
    }
    private wire(context: BaseAudioContext): void {
        this.unwire();
        this.wired = context;
        for (const bus of BUSES) {
            const input = context.createGain();
            input.gain.value = 0;
            input.connect(this.audio!.getInput(bus)!);
            this.inputs.set(bus, input);
            this.levels.set(bus, 0);
        }
        for (const channel of [ChannelType.Effect, ChannelType.Voice]) {
            const ear = context.createAnalyser();
            const input = this.audio!.getInput(channel)!;
            ear.fftSize = this.samples.length;
            input.connect(ear);
            this.ears.set(input, ear);
        }
    }
    /** The way is short again. */
    private recover(): void {
        const input = this.inputs.get(ChannelType.Ambient)!;
        input.connect(this.audio!.getInput(ChannelType.Ambient)!);
        input.disconnect(this.numbness!);
        this.numbness!.disconnect();
        this.numbness = undefined;
        this.numb = 0;
    }
    private unwire(): void {
        this.numbness = undefined;
        this.ears.forEach((ear, channel) => channel.disconnect(ear));
        this.ears.clear();
        this.inputs.clear();
        this.wired = undefined;
    }
    /** How loud the game is right now, in dB. */
    private measure(): number {
        const { samples } = this;
        const voice = this.audio!.getInput(ChannelType.Voice);
        let sum = 1e-9;
        this.isSpoken = false;
        this.ears.forEach((ear, channel) => {
            let power = 0;
            ear.getFloatTimeDomainData(samples);
            for (let i = 0; i < samples.length; i++) {
                power += (samples[i] * samples[i]) / samples.length;
            }
            sum += power;
            this.isSpoken ||= channel === voice && 10 * Math.log10(power + 1e-9) > SPEECH;
        });
        return 10 * Math.log10(sum);
    }
    private fade(bus: Bus, level: number, seconds: number): void {
        const last = this.levels.get(bus)!;
        if (level !== last && (Math.abs(level - last) > STEP || level === 0)) {
            this.levels.set(bus, level);
            this.inputs.get(bus)!.gain.setTargetAtTime(level, this.wired!.currentTime, seconds);
        }
    }
}
