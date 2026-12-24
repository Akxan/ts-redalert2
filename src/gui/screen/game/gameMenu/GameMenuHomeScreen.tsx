import { FullScreen } from '@/gui/FullScreen';
import type { ButtonConfig, MessageBoxApi } from '@/gui/component/MessageBoxApi';
import { getHumanReadableKey } from '@/gui/screen/options/component/getHumanReadableKey';
import type { DiploParams } from './DiploScreen';
import type { GameMenuController } from './GameMenuController';
import { MatchMenu, type MatchEntry } from './MatchMenu';
import type { MatchMenuScreen } from './MatchMenuKit';
import { ScreenType } from './ScreenType';
import './matchMenu.css';
export interface MatchHomeParams {
    /** Against the computer, with others over the network, only watching, or a recording. */
    kind: 'alone' | 'others' | 'watch' | 'replay';
    /** Whether the battle waits until the menu is closed. */
    isPaused: boolean;
    mapTitle: string;
    /** The weather of this match is not his to choose. */
    isWeatherGiven: boolean;
    diplomacy: DiploParams;
    onCancel(): void;
    onQuit(): void;
    /** Missing where nobody can stay as an observer. */
    onObserve?(): void;
    /** Missing where the battle belongs to others as well. */
    onRestart?(): void;
}
interface HomeNeeds {
    strings: { get(key: string, ...args: any[]): string };
    fullScreen: Pick<FullScreen, 'isAvailable'>;
    messageBoxApi: Pick<MessageBoxApi, 'show' | 'destroy'>;
}
/** The words of each kind of match: what it is doing now, what one goes back to, how one leaves it, and how one stays. */
const WORDS = {
    alone: { state: 'TS:MatchPaused', resume: 'TS:MatchResumeAlone', leave: 'TS:MatchLeave', leaveHint: 'TS:MatchLeaveHint', ask: 'TS:MatchLeaveAlone', stay: 'TS:MatchStay' },
    others: { state: 'TS:MatchGoingOn', resume: 'TS:MatchResumeOthers', leave: 'TS:MatchLeave', leaveHint: 'TS:MatchLeaveHint', ask: 'TS:MatchLeaveOthers', stay: 'TS:MatchStay' },
    watch: { state: 'TS:MatchWatching', resume: 'TS:MatchResumeWatch', leave: 'TS:MatchLeaveWatch', leaveHint: 'TS:MatchLeaveWatchHint', ask: 'TS:MatchLeaveWatchAsk', stay: 'TS:MatchStayWatch' },
    replay: { state: 'TS:MatchReplay', resume: 'TS:MatchResumeReplay', leave: 'TS:MatchLeaveReplay', leaveHint: 'TS:MatchLeaveReplayHint', ask: 'TS:MatchLeaveReplayAsk', stay: 'TS:MatchStayWatch' },
};
/** First page of the menu in a match. */
export class GameMenuHomeScreen implements MatchMenuScreen {
    private controller?: GameMenuController;
    private params?: MatchHomeParams;
    /** Its question is still open. */
    private isAsking = false;
    constructor(private readonly needs: HomeNeeds) { }
    setController(controller: GameMenuController): void {
        this.controller = controller;
    }
    onEnter(params: MatchHomeParams): void {
        this.params = params;
        this.show();
    }
    onUnstack(): void {
        this.show();
    }
    onLeave(): void {
        if (this.isAsking) {
            this.isAsking = false;
            this.needs.messageBoxApi.destroy();
        }
        this.params = undefined;
    }
    private show(): void {
        const { controller, params, needs: { strings, fullScreen } } = this;
        if (!controller || !params) {
            return;
        }
        const { kind, isPaused, mapTitle, isWeatherGiven, diplomacy, onCancel, onRestart } = params, words = WORDS[kind];
        const entry = (id: string, label: string, about: string, onChoose: () => void): MatchEntry => ({ id, label: strings.get(label), about: strings.get(about), onChoose });
        const entries = [
            entry('resume', 'TS:MatchResume', isPaused ? 'TS:MatchResumeAlone' : words.resume, onCancel),
            entry('options', 'GUI:Options', 'TS:MatchOptionsHint', () => void controller.pushScreen(ScreenType.Options, { isWeatherGiven })),
            entry('diplomacy', 'TS:MatchDiplomacy', kind === 'others' ? 'TS:MatchDiplomacyOthers' : 'TS:MatchDiplomacyHint', () => void controller.pushScreen(ScreenType.Diplo, diplomacy)),
            ...(onRestart ? [entry('restart', 'TS:MatchRestart', 'TS:MatchRestartHint', () => this.ask('TS:MatchRestartAsk', [{ label: strings.get('TS:MatchRestart'), danger: true, onClick: onRestart }], words.stay))] : []),
            entry('leave', words.leave, words.leaveHint, this.askToLeave),
        ];
        controller.setPage({
            title: strings.get(isPaused ? 'TS:MatchPaused' : words.state),
            whole: <MatchMenu state={strings.get(isPaused ? 'TS:MatchPaused' : words.state)} mapTitle={mapTitle} entries={entries}/>,
            keys: [
                { key: '↑ ↓', label: strings.get('TS:ShellChoose') },
                ...(fullScreen.isAvailable() ? [{ key: getHumanReadableKey(FullScreen.hotKey, strings), label: strings.get('TS:ShellFullScreen') }] : []),
                { key: 'Esc', label: strings.get('TS:MatchResume') },
            ],
            back: { onClick: onCancel },
        });
    }
    private readonly askToLeave = (): void => {
        const { params, needs: { strings } } = this;
        if (params) {
            const { kind, onQuit, onObserve } = params, words = WORDS[kind];
            this.ask(words.ask, [
                { label: strings.get(words.leave), danger: true, onClick: onQuit },
                ...(onObserve ? [{ label: strings.get('GUI:Observe'), onClick: onObserve }] : []),
            ], words.stay);
        }
    };
    /** The safe answer leads back into the battle, Esc only back to the menu. */
    private ask(question: string, answers: ButtonConfig[], stay: string): void {
        const { params, needs: { strings, messageBoxApi } } = this, close = (): void => {
            this.isAsking = false;
        };
        this.isAsking = true;
        messageBoxApi.show(strings.get(question), [...answers, { label: strings.get(stay), onClick: params!.onCancel }].map((answer) => ({
            ...answer,
            onClick: () => {
                close();
                answer.onClick?.();
            },
        })), {
            kind: 'question',
            onClose: () => {
                close();
                messageBoxApi.destroy();
            },
        });
    }
}
