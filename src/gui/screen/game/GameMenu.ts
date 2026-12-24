import { createElement } from 'react';
import { GameSpeed } from '@/game/GameSpeed';
import { GameMenuController, type CoveredHud } from '@/gui/screen/game/gameMenu/GameMenuController';
import type { MatchMenuKit } from '@/gui/screen/game/gameMenu/MatchMenuKit';
import { MatchRuler } from '@/gui/screen/game/gameMenu/MatchRuler';
import { ScreenType } from '@/gui/screen/game/gameMenu/ScreenType';
import type { DiploPlayer } from '@/gui/screen/game/gameMenu/diploRows';
import type { DiploParams } from '@/gui/screen/game/gameMenu/DiploScreen';
import type { MatchHomeParams } from '@/gui/screen/game/gameMenu/GameMenuHomeScreen';
import { getMapTitle } from '@/gui/mapTitle';
import { MenuShell } from '@/gui/shell/MenuShell';
import { isForText } from '@/gui/shell/PageScope';
import { NoWorld } from '@/gui/shell/world';
import type { MatchSession } from '@/network/online/MatchSession';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { EventDispatcher } from '@/util/event';
export interface MenuHud extends CoveredHud {
    onOptButtonClick: { subscribe(listener: () => void): void };
    onDiploButtonClick: { subscribe(listener: () => void): void };
}
/** The match, or the recording, the menu belongs to. */
export interface MenuMatch {
    game: any;
    /** Nobody in a recording. */
    localPlayer?: any;
    chatHistory?: any;
    isSinglePlayer?: boolean;
    isTournament?: boolean;
    /** Of a match over the network. */
    matchSession?: MatchSession;
    replay?: { readonly endTick: number };
}
/** The menu in a match and in a recording. */
export class GameMenu {
    private _onOpen = new EventDispatcher<GameMenu, void>();
    private _onQuit = new EventDispatcher<GameMenu, void>();
    private _onObserve = new EventDispatcher<GameMenu, void>();
    private _onRestart = new EventDispatcher<GameMenu, void>();
    private _onCancel = new EventDispatcher<GameMenu, void>();
    /** Its source is the other player. */
    private _onToggleAlliance = new EventDispatcher<DiploPlayer, boolean>();
    private _onSendMessage = new EventDispatcher<GameMenu, any>();
    private disposables = new CompositeDisposable();
    private controller?: GameMenuController;
    get onOpen() {
        return this._onOpen.asEvent();
    }
    get onQuit() {
        return this._onQuit.asEvent();
    }
    get onObserve() {
        return this._onObserve.asEvent();
    }
    /** The same battle shall begin anew. */
    get onRestart() {
        return this._onRestart.asEvent();
    }
    get onCancel() {
        return this._onCancel.asEvent();
    }
    get onToggleAlliance() {
        return this._onToggleAlliance.asEvent();
    }
    get onSendMessage() {
        return this._onSendMessage.asEvent();
    }
    constructor(private readonly kit: MatchMenuKit, private readonly match: MenuMatch) { }
    init(hud: MenuHud): void {
        const { kit: { screens, frame, stage }, match: { game, replay } } = this;
        const total = replay && Math.floor(replay.endTick / GameSpeed.BASE_TICKS_PER_SECOND);
        const controller = this.controller = new GameMenuController(hud, stage, () => new MenuShell({
            ...frame, world: new NoWorld(), ruler: createElement(MatchRuler, { game, total }), className: 'in-match',
        }));
        for (const [screenType, screen] of screens) {
            screen.setController(controller);
            controller.addScreen(screenType, screen);
        }
        this.disposables.add(controller, () => (this.controller = undefined));
        this.bindHudEvents(hud);
        document.addEventListener('keydown', this.handleKeyDown);
        this.disposables.add(() => document.removeEventListener('keydown', this.handleKeyDown));
        // Whatever is open then, the word about the end of the match shall be seen.
        const closeSilently = (): void => controller.close();
        game.onEnd?.subscribe(closeSilently);
        this.disposables.add(() => game.onEnd?.unsubscribe(closeSilently));
    }
    /** The key that opens the page with the players closes it again. Everything else the frame of the menu hears itself. */
    private readonly handleKeyDown = (event: KeyboardEvent): void => {
        const { controller } = this, isPlain = !event.repeat && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && !event.defaultPrevented;
        if (event.key === 'Tab' && isPlain && controller?.getCurrentScreenType() === ScreenType.Diplo && !controller.hasPreviousScreen && !isForText(document.activeElement)) {
            event.preventDefault();
            this.close();
        }
    };
    open(): void {
        this.openAt(ScreenType.Home, this.homeParams);
    }
    openDiplo(): void {
        this.openAt(ScreenType.Diplo, this.diploParams);
    }
    close(): void {
        if (this.controller?.isOpen) {
            this.leaveBy(this._onCancel);
        }
    }
    handleHudChange(hud: MenuHud): void {
        this.controller?.setHud(hud);
        this.bindHudEvents(hud);
    }
    getCurrentScreen(): any {
        return this.controller?.getCurrentScreen();
    }
    dispose(): void {
        this.disposables.dispose();
    }
    private get homeParams(): MatchHomeParams {
        const { game, localPlayer, isSinglePlayer = false, isTournament } = this.match, isWatching = !localPlayer || localPlayer.isObserver || localPlayer.defeated;
        return {
            kind: !localPlayer ? 'replay' : isWatching ? 'watch' : isSinglePlayer ? 'alone' : 'others',
            isPaused: isSinglePlayer && !!localPlayer,
            mapTitle: game.gameOpts ? getMapTitle(game.gameOpts, this.kit.frame.strings) : '',
            // Recordings and matches with others keep the weather they have.
            isWeatherGiven: !!game.weather && !(isSinglePlayer && !!localPlayer),
            diplomacy: this.diploParams,
            onCancel: () => this.leaveBy(this._onCancel),
            onQuit: () => this.leaveBy(this._onQuit),
            onObserve: !isTournament && !isSinglePlayer && !isWatching ? () => this.leaveBy(this._onObserve) : undefined,
            onRestart: isSinglePlayer && localPlayer ? () => this.leaveBy(this._onRestart) : undefined,
        };
    }
    private get diploParams(): DiploParams {
        const { game, localPlayer, isSinglePlayer = false, chatHistory, matchSession } = this.match;
        return {
            game, localPlayer, isSinglePlayer, chatHistory, matchSession,
            onToggleAlliance: (player, isWanted) => this._onToggleAlliance.dispatch(player, isWanted),
            onSendMessage: (message) => this._onSendMessage.dispatch(this, message),
            onCancel: () => this.leaveBy(this._onCancel),
        };
    }
    private openAt(screen: ScreenType, params: unknown): void {
        // A second time it would take the crawling of the paused match for its speed.
        if (this.controller && !this.controller.isOpen) {
            this._onOpen.dispatch(this);
            this.controller.goToScreen(screen, params);
        }
    }
    private leaveBy(event: EventDispatcher<GameMenu, void>): void {
        this.controller?.close();
        event.dispatch(this);
    }
    private bindHudEvents(hud: MenuHud): void {
        hud.onOptButtonClick.subscribe(() => this.open());
        hud.onDiploButtonClick.subscribe(() => this.openDiplo());
    }
}
