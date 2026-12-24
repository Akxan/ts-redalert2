import type { FullScreen } from '@/gui/FullScreen';
import type { AudioSystem } from '@/engine/sound/AudioSystem';
import type { Mixer } from '@/engine/sound/Mixer';
import type { Sound } from '@/engine/sound/Sound';
import type { LocalPrefs } from '@/LocalPrefs';
/** What the frame needs from the rest of the game. */
export interface ShellOptions {
    strings: { get(key: string, ...args: any[]): string };
    fullScreen?: FullScreen;
    sound?: Sound;
    mixer?: Mixer;
    prefs?: Pick<LocalPrefs, 'setItem'>;
    audio?: Pick<AudioSystem, 'isAwake'>;
}
