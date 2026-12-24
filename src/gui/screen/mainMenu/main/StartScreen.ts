import { createElement } from 'react';
import type { AudioSystem } from '@/engine/sound/AudioSystem';
import { ChannelType } from '@/engine/sound/ChannelType';
import type { Sound } from '@/engine/sound/Sound';
import { SoundKey } from '@/engine/sound/SoundKey';
import type { FullScreen } from '@/gui/FullScreen';
import { StartPage } from '@/gui/shell/StartPage';
import { mapViews } from '@/gui/shell/world';
import { switchLanguage } from '@/language/languages';
import { StorageKey, type LocalPrefs } from '@/LocalPrefs';
import type { Screen } from '../../Controller';
import { MainMenuScreenType } from '../../ScreenType';
import type { MainMenuController } from '../MainMenuController';
import type { HomeParams } from './HomeScreen';
interface Strings {
    locale: string;
    get(key: string, ...args: any[]): string;
}
/** Keys that are for the browser or lead on through the page. Escape does not count as an action of the player, and nothing can start with it. */
const OTHER_KEYS = /^(F\d+|Tab|Escape|Shift|Control|Alt|Meta|CapsLock|Dead|Process|Unidentified)$/;
/** They change what one can choose on the page. */
const WISH_KEYS = /^(Arrow.*|Home|End)$/;
/** Without a click or a key no browser plays a sound or fills the screen. So the game waits for one before it shows the menu, once per visit of the page. */
export class StartScreen implements Screen {
    private controller?: MainMenuController;
    private hasStarted = false;
    constructor(
        private readonly strings: Strings, private readonly prefs: Pick<LocalPrefs, 'getBool' | 'setItem'>, private readonly fullScreen?: Pick<FullScreen, 'isAvailable' | 'isFullScreen' | 'enter'>,
        private readonly sound?: Pick<Sound, 'play' | 'uiSounds'>, private readonly audio?: Pick<AudioSystem, 'isAwake'>,
    ) { }
    setController(controller: MainMenuController): void {
        this.controller = controller;
    }
    onEnter(): void {
        this.hasStarted = false;
        this.show();
        // Before the arrows move the focus.
        document.addEventListener('keydown', this.handleKey, true);
    }
    onLeave(): void {
        document.removeEventListener('keydown', this.handleKey, true);
    }
    private get fillsScreen(): boolean {
        return this.prefs.getBool(StorageKey.StartFullScreen, true);
    }
    private show(): void {
        const { strings } = this, name = strings.get('TS:ShellName');
        this.controller?.setPage({
            title: name,
            whole: createElement(StartPage, {
                name,
                call: strings.get('TS:ShellStart'),
                onStart: this.start,
                fullScreen: this.fullScreen?.isAvailable() ? {
                    label: strings.get('TS:ShellStartFull'),
                    hint: strings.get('TS:ShellStartFullDesc'),
                    isOn: this.fillsScreen,
                    onChange: (isOn: boolean) => {
                        this.prefs.setItem(StorageKey.StartFullScreen, String(isOn));
                        this.show();
                    },
                } : undefined,
                language: { value: strings.locale, hint: strings.get('STT:Language'), onChange: (locale) => switchLanguage(this.prefs, locale) },
            }),
            view: mapViews.start(),
            mark: null,
            tip: strings.get('TS:ShellStartTip'),
        });
    }
    private readonly handleKey = (event: KeyboardEvent): void => {
        const { key } = event, target = event.target instanceof HTMLElement ? event.target : document.body;
        // A button that has the focus gets a click of its own, a list and a message that lie over the page all keys.
        const isForOthers = target instanceof HTMLButtonElement && (key === ' ' || key === 'Enter') || target !== document.body && !target.closest('.shell-root') || !!target.closest('.th-options') || WISH_KEYS.test(key) && !!target.closest('.home-wishes');
        if (!event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.altKey && !event.repeat && !isForOthers && !OTHER_KEYS.test(key)) {
            event.preventDefault();
            this.start();
        }
    };
    private readonly start = (): void => {
        if (this.hasStarted) {
            return;
        }
        this.hasStarted = true;
        if (this.fillsScreen && this.fullScreen?.isAvailable() && !this.fullScreen.isFullScreen()) {
            // If the browser does not want to, the menu fills the window.
            this.fullScreen.enter().catch((error) => console.warn('The browser refuses the full screen', error));
        }
        this.playBegin();
        this.controller?.goToScreen(MainMenuScreenType.Home, { isMorning: true } satisfies HomeParams);
    };
    /** The same click wakes the sound, that takes a moment. Until then the button could not be heard either. */
    private playBegin(): void {
        const { sound, audio } = this;
        if (!audio || audio.isAwake.value) {
            sound?.uiSounds?.play('sweep');
            return;
        }
        audio.isAwake.onChange.subscribeOnce(() => {
            sound?.play(SoundKey.GUIMainButtonSound, ChannelType.Ui);
            sound?.uiSounds?.play('sweep');
        });
    }
}
