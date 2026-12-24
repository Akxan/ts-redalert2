import { ChannelType } from "@/engine/sound/ChannelType";
import type { SoundSpec } from "@/engine/sound/SoundSpec";
/** Quieter than this nobody hears it. */
const SILENCE = 0.02;
/** How far to the side the first and the last one of several recordings are, 1 = only in one ear. */
const SPREAD = 0.6;
interface Handle {
    isPlaying(): boolean;
    setVolume(volume: number): void;
    stop(): void;
}
/** The part of the sound player of the game that is used here. */
export interface GameSound {
    getSoundSpec(name: string): SoundSpec | undefined;
    playWithOptions(spec: SoundSpec, channel: ChannelType, volume: number, pan: number, limit: number, loops: number): Handle | undefined;
}
/** Recordings of the surroundings from the files of the game, played by the game itself: in any order, with its pauses and its volumes. */
export class OriginalLoop {
    private playing: { handle: Handle; volume: number }[] = [];
    private level = 0;
    /** Unknown until somebody wants to hear them. */
    private exists?: boolean;
    /** @param names From left to right. One that comes twice goes its own way each time, for the game shuffles its parts */
    constructor(private names: readonly string[], private sound: GameSound) { }
    /**
     * @param target Wanted loudness, 1 = as loud as a map plays them in the middle of the view
     * @param fade Seconds from silence to 1
     * @returns False if the player has no such files, or files that nobody can read
     */
    update(seconds: number, target: number, fade: number): boolean {
        // Without an end, so it was given up.
        if (this.playing.some(({ handle }) => !handle.isPlaying())) {
            this.stop();
            this.exists = false;
        }
        const wanted = target > SILENCE && this.exists !== false ? target : 0;
        if (wanted > 0 && !this.playing.length) {
            this.start();
        }
        const step = seconds / fade;
        this.level += Math.max(-step, Math.min(step, wanted - this.level));
        if (this.level > 0) {
            this.setLevel(this.level);
        }
        else {
            this.stop();
        }
        return this.exists !== false;
    }
    /** Until the next `update`, which does not come in a paused match. */
    hush(): void {
        this.setLevel(0);
    }
    stop(): void {
        this.playing.splice(0).forEach(({ handle }) => handle.stop());
    }
    private setLevel(level: number): void {
        this.playing.forEach(({ handle, volume }) => handle.setVolume(level * volume));
    }
    private start(): void {
        const { names, sound } = this;
        this.level = 0;
        names.forEach((name, i) => {
            const spec = sound.getSoundSpec(name);
            const pan = names.length > 1 ? SPREAD * ((2 * i) / (names.length - 1) - 1) : 0;
            const handle = spec && sound.playWithOptions(spec, ChannelType.Ambient, 0, pan, 0, Infinity);
            if (handle) {
                this.playing.push({ handle, volume: spec.volume / 100 });
            }
        });
        this.exists = this.playing.length > 0;
    }
}
