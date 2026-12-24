import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { GameMenuController } from '@/gui/screen/game/gameMenu/GameMenuController';
import { ScreenType } from '@/gui/screen/game/gameMenu/ScreenType';
import { EventDispatcher } from '@/util/event';
import type { MatchSession } from '@/network/online/MatchSession';
export class GameMenu {
    private _onOpen = new EventDispatcher<GameMenu, void>();
    private _onQuit = new EventDispatcher<GameMenu, void>();
    private _onObserve = new EventDispatcher<GameMenu, void>();
    private _onCancel = new EventDispatcher<GameMenu, void>();
    private _onToggleAlliance = new EventDispatcher<GameMenu, any>();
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
    get onCancel() {
        return this._onCancel.asEvent();
    }
    get onToggleAlliance() {
        return this._onToggleAlliance.asEvent();
    }
    get onSendMessage() {
        return this._onSendMessage.asEvent();
    }
    constructor(private screens: Map<number, any>, private game: any, private localPlayer: any, private chatHistory: any, private gservCon?: any, private isSinglePlayer: boolean = false, private isTournament: boolean = false, private matchSession?: MatchSession) { }
    init(hud: any): void {
        const controller = this.controller = new GameMenuController(hud);
        for (const [screenType, screen] of this.screens) {
            screen.setController?.(controller);
            controller.addScreen(screenType, screen);
        }
        this.disposables.add(controller, () => (this.controller = undefined));
        this.bindHudEvents(hud);
        document.addEventListener('keydown', this.handleKeyDown);
        this.disposables.add(() => document.removeEventListener('keydown', this.handleKeyDown));
    }
    /** Esc opens the menu and leads out of it again, Tab closes the page it has opened. Text fields use both keys for themselves. */
    private readonly handleKeyDown = (event: KeyboardEvent): void => {
        const isWayBack = event.key === 'Escape' || event.key === 'Tab' && this.controller?.getCurrentScreenType() === ScreenType.Diplo;
        const isForMenu = isWayBack && !event.repeat && !event.defaultPrevented &&
            !document.activeElement?.matches('input[type=text], textarea');
        if (isForMenu && this.controller?.getCurrentScreen()) {
            event.preventDefault();
            this.controller.goBack();
        }
    };
    open(): void {
        if (!this.controller)
            return;
        this._onOpen.dispatch(this);
        this.controller.goToScreen(ScreenType.Home, {
            observeAllowed: !(this.isTournament ||
                this.isSinglePlayer ||
                this.localPlayer === undefined ||
                this.localPlayer.isObserver ||
                this.localPlayer.defeated),
            // Recordings and matches with others keep the weather they have.
            isWeatherGiven: !!this.game.weather && !(this.isSinglePlayer && this.localPlayer),
            onQuit: async () => {
                this.controller!.close();
                this._onQuit.dispatch(this);
            },
            onObserve: () => {
                this.controller!.close();
                this._onObserve.dispatch(this);
            },
            onCancel: () => {
                this.controller!.close();
                this._onCancel.dispatch(this);
            }
        });
    }
    close(): void {
        if (!this.controller)
            return;
        if (this.controller.getCurrentScreen()) {
            this.controller.close();
            this._onCancel.dispatch(this);
        }
    }
    openDiplo(): void {
        if (!this.controller)
            return;
        this._onOpen.dispatch(this);
        this.controller.goToScreen(ScreenType.Diplo, {
            game: this.game,
            localPlayer: this.localPlayer,
            isSinglePlayer: this.isSinglePlayer,
            chatHistory: this.chatHistory,
            gservCon: this.gservCon,
            matchSession: this.matchSession,
            onToggleAlliance: (player: any, enabled: boolean) => {
                this._onToggleAlliance.dispatch(player, enabled);
            },
            onSendMessage: (message: any) => this._onSendMessage.dispatch(this, message),
            onCancel: () => {
                this.controller!.close();
                this._onCancel.dispatch(this);
            }
        });
    }
    openConnectionInfo(combatants: any, gservCon: any, chatNetHandler: any): void {
        if (!this.controller)
            return;
        this._onOpen.dispatch(this);
        this.controller.goToScreen(ScreenType.ConnectionInfo, {
            players: combatants,
            localPlayer: this.localPlayer,
            chatHistory: this.chatHistory,
            chatNetHandler: chatNetHandler,
            gservCon: gservCon,
            onQuit: async () => {
                this.controller!.close();
                this._onQuit.dispatch(this);
            }
        });
    }
    handleHudChange(hud: any): void {
        if (!this.controller)
            return;
        this.controller.setHud(hud);
        this.bindHudEvents(hud);
        this.controller.rerenderCurrentScreen();
    }
    getCurrentScreen(): any {
        return this.controller?.getCurrentScreen();
    }
    dispose(): void {
        this.disposables.dispose();
    }
    private bindHudEvents(hud: any): void {
        hud.onOptButtonClick.subscribe(() => this.open());
        hud.onDiploButtonClick.subscribe(() => this.openDiplo());
    }
}
