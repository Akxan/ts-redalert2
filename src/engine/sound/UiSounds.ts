import { downloadFrom, SoundBank } from "../vfx/sound/SoundBank";
import { Playback } from "../vfx/sound/Playback";
import { toFactor } from "../vfx/sound/levels";
import { SoundKey } from "./SoundKey";
import { UI_SOUNDS, VERSION } from "./uiRecordings";
export type UiSoundName = keyof typeof UI_SOUNDS;
/** Loudness in dB of each kind. All of them stay behind the music. */
const LEVELS: Readonly<Record<UiSoundName, number>> = {
    hover: -31, press: -21, switch: -23, select: -24, open: -25, close: -25, slideIn: -26, slideOut: -27, sweep: -34, denied: -23,
};
/** Which of them stands in for an original sound that the player does not have. */
const STAND_INS: Partial<Record<SoundKey, UiSoundName>> = {
    [SoundKey.GUIMainButtonSound]: "press",
    [SoundKey.GUIBuildSound]: "press",
    [SoundKey.GUITabSound]: "select",
    [SoundKey.GenericClick]: "select",
    [SoundKey.GUICheckboxSound]: "switch",
    [SoundKey.GUIOpenSound]: "open",
    [SoundKey.GUICloseSound]: "close",
    [SoundKey.GUIComboOpenSound]: "open",
    [SoundKey.GUIComboCloseSound]: "close",
    [SoundKey.GUIMoveInSound]: "slideIn",
    [SoundKey.GUIMoveOutSound]: "slideOut",
    [SoundKey.ShellButtonSlideSound]: "slideIn",
    [SoundKey.ScoldSound]: "denied",
};
const SPREAD = 0.03;
/** Seconds between two of a kind, so that sweeping over a list does not rattle. */
const GAP = 0.05;
/** A decoder may add this many seconds of silence in front of the file. */
const DECODER_DELAY = 0.05;
/** The relays, switches and servos of the menus, for games without the original recordings. */
export class UiSounds {
    private last = new Map<UiSoundName, { take: number; time: number }>();
    /** @param getInput Where the sounds go. Undefined while there is no audio. */
    constructor(private getInput: () => AudioNode | undefined, private bank = new SoundBank(downloadFrom("/res/sound/ui/", VERSION)), private random: () => number = Math.random) { }
    /** Loads them before the first one is wanted. */
    prepare(): void {
        const input = this.getInput();
        if (input) {
            this.bank.preload([UI_SOUNDS.press[0][0]], input.context);
        }
    }
    /** Returns whether there is something to play for that sound of the game. */
    playFor(key: SoundKey | string): boolean {
        const name = STAND_INS[key as SoundKey];
        if (name) {
            this.play(name);
        }
        return !!name;
    }
    play(name: UiSoundName, pan: number = 0): void {
        const output = this.getInput();
        // While the audio sleeps they would pile up and all come out at once.
        if (output?.context.state !== "running") {
            return;
        }
        const takes = UI_SOUNDS[name];
        const now = output.context.currentTime;
        const last = this.last.get(name);
        if (last && now - last.time < GAP) {
            return;
        }
        const take = last ? (last.take + 1 + Math.floor(this.random() * (takes.length - 1))) % takes.length : Math.floor(this.random() * takes.length);
        const [file, offset, seconds, loudness] = takes[take];
        const buffer = this.bank.get(file, output.context);
        if (buffer) {
            this.last.set(name, { take, time: now });
            new Playback(output, {
                buffer, offset, seconds: seconds + DECODER_DELAY, volume: toFactor(LEVELS[name] - loudness), pan, rate: 1 + (this.random() * 2 - 1) * SPREAD,
            });
        }
    }
}
