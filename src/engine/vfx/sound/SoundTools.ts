import type { VfxContext } from "../core/VfxContext";
import type { Listener } from "./Listener";
import type { SoundBank } from "./SoundBank";
import type { SoundDesk } from "./SoundDesk";
import type { Surroundings } from "./Surroundings";
import type { Voices } from "./Voices";
/** What the different kinds of sounds are played with. */
export interface SoundTools {
    readonly ctx: VfxContext;
    readonly desk: SoundDesk;
    readonly bank: SoundBank;
    readonly voices: Voices;
    readonly listener: Listener;
    readonly surroundings: Surroundings;
}
