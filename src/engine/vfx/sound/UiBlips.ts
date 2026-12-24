import { ChannelType } from "@/engine/sound/ChannelType";
import type { AudioOutput } from "./AudioGate";
import { SynthFile } from "./SoundBank";
import { backBlip, errorBlip, hoverBlip, pressBlip } from "./synth/blips";
const VOLUME = 0.35;
/** Milliseconds. A mouse that crosses a list would rattle otherwise. */
const HOVER_GAP = 70;
/** Short 8-bit answers for buttons and menus. Without audio they do nothing. */
export class UiBlips {
    private hoverFile = new SynthFile(hoverBlip, "hover");
    private pressFile = new SynthFile(pressBlip, "press");
    private backFile = new SynthFile(backBlip, "back");
    private errorFile = new SynthFile(errorBlip, "error");
    private lastHover = -Infinity;
    constructor(private audio: AudioOutput) { }
    hover(): void {
        const now = performance.now();
        // Only a click can wake up blocked audio, sounds from before would all come at that moment.
        if (now - this.lastHover >= HOVER_GAP && !this.audio.isSuspended?.()) {
            this.lastHover = now;
            this.play(this.hoverFile, VOLUME * 0.6);
        }
    }
    press(): void {
        this.play(this.pressFile, VOLUME);
    }
    back(): void {
        this.play(this.backFile, VOLUME);
    }
    error(): void {
        this.play(this.errorFile, VOLUME);
    }
    private play(file: SynthFile, volume: number): void {
        try {
            this.audio.playWavFile(file, ChannelType.Ui, volume, 0, 0, 1, false);
        }
        catch {
            // The audio system is not initialized, a button works without it.
        }
    }
}
