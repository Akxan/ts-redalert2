import type { ChannelType } from "@/engine/sound/ChannelType";
export interface WavFile {
    getData(): ArrayBuffer;
}
export interface Playback {
    isPlaying(): boolean;
    stop(): void;
    setVolume(volume: number): void;
    setPan(pan: number): void;
}
/** What the effects need of the audio system of the game. The lab and the tests bring their own. */
export interface AudioOutput {
    /** Throws while the audio system is not initialized. */
    playWavFile(file: WavFile, channel: ChannelType, volume: number, pan: number, delayMs: number, rate: number, loop: boolean): Playback;
    isInitialized?(): boolean;
    /** Browsers keep the audio back until the player clicks somewhere. */
    isSuspended?(): boolean;
}
/** Seconds without another attempt after the audio turned out to be missing or blocked. */
const REST_SECONDS = 4;
/** Passes sounds on to the audio system and leaves it alone for a while when it does not play. */
export class AudioGate {
    private rest = 0;
    constructor(private audio?: AudioOutput) { }
    get isOpen(): boolean {
        const { audio } = this;
        return !!audio && this.rest <= 0 && audio.isInitialized?.() !== false && !audio.isSuspended?.();
    }
    /** Uses the audio of the match unless there is one already. */
    connect(audio: AudioOutput | undefined): void {
        this.audio ??= audio;
    }
    update(seconds: number): void {
        this.rest = Math.max(0, this.rest - seconds);
    }
    close(): void {
        this.rest = REST_SECONDS;
    }
    play(file: WavFile, channel: ChannelType, volume: number, pan: number, delay = 0, rate = 1, loop = false): Playback | undefined {
        if (!this.isOpen) {
            return undefined;
        }
        try {
            return this.audio!.playWavFile(file, channel, volume, pan, delay * 1000, rate, loop);
        }
        catch {
            this.close();
            return undefined;
        }
    }
}
