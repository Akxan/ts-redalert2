import type { MessageRecipient } from './chatLines';
import type { MatchSession } from '@/network/online/MatchSession';
import type { BoxedVar } from '@/util/BoxedVar';
import type { DiploGame, DiploPlayer } from './diploRows';
import type { GameMenuController } from './GameMenuController';
import { MatchChat, type MatchChatHistory } from './MatchChat';
import type { MatchMenuScreen } from './MatchMenuKit';
import { MatchPlayers } from './MatchPlayers';
import { MatchRules } from './MatchRules';
import './matchMenu.css';
export interface DiploParams {
    game: DiploGame;
    /** Nobody in a recording. */
    localPlayer?: DiploPlayer;
    isSinglePlayer: boolean;
    chatHistory?: MatchChatHistory;
    matchSession?: MatchSession;
    onToggleAlliance(player: DiploPlayer, isWanted: boolean): void;
    onSendMessage(message: { value: string; recipient: MessageRecipient }): void;
    onCancel(): void;
}
export interface DiploNeeds {
    strings: { get(key: string, ...args: any[]): string };
    gameModes: { getById(id: any): { readonly label: string } };
    taunts: BoxedVar<boolean>;
    mutedPlayers: Set<string>;
}
/** Everybody in the match, how one stands to them, the rules, and in a match over the network what is said. */
export class DiploScreen implements MatchMenuScreen {
    readonly title: string;
    private controller?: GameMenuController;
    private params?: DiploParams;
    constructor(private readonly needs: DiploNeeds) {
        this.title = needs.strings.get('TS:MatchDiplomacy');
    }
    setController(controller: GameMenuController): void {
        this.controller = controller;
    }
    onEnter(params: DiploParams): void {
        this.params = params;
        this.show();
    }
    onUnstack(): void {
        this.show();
    }
    onLeave(): void {
        this.params = undefined;
    }
    private show(): void {
        const { controller, params, needs } = this, { strings } = needs;
        if (!controller || !params) {
            return;
        }
        const { game, localPlayer, isSinglePlayer, chatHistory, onCancel } = params, isWatching = !localPlayer || localPlayer.isObserver || localPlayer.defeated;
        const isFromMenu = controller.hasPreviousScreen, resume = strings.get(isWatching ? 'TS:MatchStayWatch' : 'TS:MatchStay');
        controller.setPage({
            title: this.title,
            work: (<>
              <MatchPlayers needs={needs} params={params}/>
              <MatchRules strings={strings} gameModes={needs.gameModes} gameOpts={game.gameOpts} weather={game.weather?.mode}/>
            </>),
            side: !isSinglePlayer && localPlayer && chatHistory ? <MatchChat needs={needs} params={params} localPlayer={localPlayer} history={chatHistory} onNotice={(text) => controller.say(text)}/> : undefined,
            primary: { label: resume, onClick: onCancel },
            tip: strings.get(isSinglePlayer ? 'TS:MatchPlayersTip' : 'TS:MatchPlayersTipOthers'),
            keys: [...(isFromMenu ? [] : [{ key: 'Tab', label: strings.get('TS:MatchClose') }]), { key: 'Esc', label: strings.get('TS:ShellBack') }],
            back: isFromMenu
                ? { label: strings.get('TS:ShellBack'), onClick: () => void controller.leaveCurrentScreen() }
                : { label: strings.get('TS:MatchBack'), onClick: onCancel },
        });
    }
}
