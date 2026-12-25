import type { ReactNode } from 'react';
import type { FullScreen } from '@/gui/FullScreen';
import type { AudioSystem } from '@/engine/sound/AudioSystem';
import type { Mixer } from '@/engine/sound/Mixer';
import type { Sound } from '@/engine/sound/Sound';
import type { LocalPrefs } from '@/LocalPrefs';
import type { WorldMap } from './world';
/** What the frame needs from the rest of the game. */
export interface ShellOptions {
    strings: { get(key: string, ...args: any[]): string };
    fullScreen?: FullScreen;
    sound?: Sound;
    mixer?: Mixer;
    prefs?: Pick<LocalPrefs, 'setItem'>;
    audio?: Pick<AudioSystem, 'isAwake'>;
    /** Stands behind the pages. Without it the living map of the world is made. */
    world?: WorldMap;
    /** Takes the place of the degrees at the edge of the foot. */
    ruler?: ReactNode;
    /** Class of the frame, for another ground. */
    className?: string;
}
