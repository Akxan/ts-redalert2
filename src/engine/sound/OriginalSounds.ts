import type { WavFile } from "@/data/WavFile";
import { SoundControl, type SoundSpecs } from "./SoundSpecs";
interface AudioFiles {
    has(filename: string): boolean;
    get(filename: string): WavFile | undefined;
}
/** The recordings in the player's own files, for sounds that are chosen or mixed elsewhere. */
export class OriginalSounds {
    constructor(private files: AudioFiles, private specs: SoundSpecs) { }
    has(name: string): boolean {
        return this.find(name).length > 0;
    }
    /** Names of the recordings of a sound, without those that only begin or end a loop. */
    find(name: string): string[] {
        const spec = this.specs.getSpec(name);
        if (!spec) {
            return [];
        }
        const { sounds, control, attack, decay } = spec;
        const first = control.has(SoundControl.Attack) ? attack || 1 : 0;
        const last = sounds.length - (control.has(SoundControl.Decay) ? decay || 1 : 0);
        return [...new Set(sounds.slice(first, last))].filter((sound) => this.files.has(sound + ".wav"));
    }
    read(recording: string): WavFile {
        return this.files.get(recording + ".wav")!;
    }
}
