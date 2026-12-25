import type { Mixer } from '@/engine/sound/Mixer';
import type { Music } from '@/engine/sound/Music';
import type { MessageBoxApi } from '@/gui/component/MessageBoxApi';
import type { FullScreen } from '@/gui/FullScreen';
import type { KeyBinds } from '@/gui/screen/game/worldInteraction/keyboard/KeyBinds';
import type { LocalPrefs } from '@/LocalPrefs';
import type { GeneralOptions } from './GeneralOptions';
export interface Words {
    readonly locale: string;
    get(key: string, ...args: any[]): string;
}
/** What the pages of the options work on. */
export interface OptionsNeeds {
    strings: Words;
    options: GeneralOptions;
    prefs: Pick<LocalPrefs, 'getItem' | 'setItem' | 'getBool'>;
    fullScreen: FullScreen;
    mixer: Mixer;
    /** Missing when there is nothing to play. */
    music?: Music;
    keyBinds: KeyBinds;
    messageBoxApi: MessageBoxApi;
    /** Some things cannot be changed while a match goes on, and the files stay as they are. */
    isInMatch: boolean;
}
/** The parts of the page, in the order of the column at its left. */
export const optionsTabs = ['game', 'picture', 'sound', 'keys', 'report', 'storage'] as const;
export type OptionsTab = (typeof optionsTabs)[number];
