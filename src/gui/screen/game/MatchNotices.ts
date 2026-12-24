import { AllianceStatus } from '@/game/Alliances';
import { AllianceEventType, type AllianceChangeEvent } from '@/game/event/AllianceChangeEvent';
import { EventType } from '@/game/event/EventType';
import { Toasts } from '@/gui/component/Toasts';
import { HtmlView } from '@/gui/jsx/HtmlView';
import { jsx } from '@/gui/jsx/jsx';
import type { Hud } from '@/gui/screen/game/component/Hud';
import type { MessageList } from '@/gui/screen/game/component/hud/viewmodel/MessageList';
import { SLOW_LAG_MILLIS } from '@/network/online/MatchAuthority';
import { PlayerState } from '@/network/online/matchMessages';
import type { MatchSession } from '@/network/online/MatchSession';
import type { CatchUpState, NetworkTurnManager } from '@/network/online/NetworkTurnManager';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';

interface MatchNoticesContext {
    strings: { get(key: string, ...args: any[]): string };
    uiScene: { add(object: any): void; remove(object: any): void };
    jsxRenderer: { render(element: any): any[] };
    viewport: { value: any };
    messageList: MessageList;
    audioSystem: { setMuted(muted: boolean): void };
}

/** Tells the player during a match why the battle stands still or runs slower, who is missing and who sides with whom. */
export class MatchNotices {
    private readonly disposables = new CompositeDisposable();
    private view?: any;
    private isWaiting = false;
    private catchUp?: CatchUpState;

    constructor(
        private readonly session: MatchSession, private readonly turnManager: NetworkTurnManager, private readonly game: any,
        private readonly context: MatchNoticesContext,
    ) { }

    init(hud: Hud): void {
        const { uiScene, jsxRenderer, viewport } = this.context;
        const [component] = jsxRenderer.render(jsx(HtmlView, {
            innerRef: (ref: any) => (this.view = ref),
            component: Toasts,
            props: { messages: [], viewport: viewport.value, zIndex: 101 },
        }));
        uiScene.add(component);
        this.disposables.add(component, () => uiScene.remove(component));

        this.watch(this.session.onPlayersChange, this.update);
        this.watch(this.session.onLineChange, this.update);
        this.watch(this.session.onOver, this.update);
        this.watch(this.turnManager.onLagStateChange, (isWaiting: boolean) => {
            this.isWaiting = isWaiting;
            this.update();
        });
        this.watch(this.turnManager.onCatchUp, (state: CatchUpState | undefined) => {
            if (Boolean(state) !== Boolean(this.catchUp)) {
                // Minutes of battle in a few seconds are nothing to listen to.
                this.context.audioSystem.setMuted(state !== undefined);
            }
            this.catchUp = state;
            this.update();
        });
        this.watch(this.game.events, this.handleGameEvent);
        this.handleHudChange(hud);
    }

    handleHudChange(hud: Hud): void {
        hud.showLine(this.session);
        this.update();
    }

    dispose(): void {
        if (this.catchUp) {
            this.context.audioSystem.setMuted(false);
        }
        this.disposables.dispose();
    }

    private watch(event: any, listener: (data: any) => void): void {
        event.subscribe(listener);
        this.disposables.add(() => event.unsubscribe(listener));
    }

    private readonly update = (): void => {
        this.view?.applyOptions((options: any) => {
            options.messages = this.describe();
            options.viewport = this.context.viewport.value;
        });
    };

    private describe(): string[] {
        if (this.session.over !== undefined) {
            return [];
        }
        const { strings } = this.context;
        if (!this.session.isOnline) {
            // How the others are doing is only known from before.
            return [strings.get('TS:NetLineBroken')];
        }
        const lines: string[] = [];
        if (this.catchUp) {
            lines.push(strings.get('TS:NetCatchingUp', Math.floor(this.catchUp.executedTurns / this.catchUp.knownTurns * 100)));
        }
        else if (this.isWaiting) {
            lines.push(strings.get('TS:NetWaiting'));
        }
        this.session.players.forEach(({ state, secondsLeft, lagMillis }, slot) => {
            if (slot === this.session.localSlot) {
                return;
            }
            const { name } = this.session.descriptor.gameOpts.humanPlayers[slot];
            if (state === PlayerState.Away) {
                lines.push(strings.get('TS:NetPlayerAway', name, secondsLeft));
            }
            else if (state === PlayerState.CatchingUp) {
                lines.push(strings.get('TS:NetPlayerCatchingUp', name));
            }
            else if (state === PlayerState.Playing && lagMillis > SLOW_LAG_MILLIS) {
                lines.push(strings.get('TS:NetPlayerSlow', name));
            }
        });
        return lines;
    }

    private readonly handleGameEvent = (event: any): void => {
        if (event.type === EventType.AllianceChange) {
            this.tellAllianceChange(event);
        }
        else if (event.type === EventType.PlayerDropped || event.type === EventType.PlayerResigned) {
            this.tellDeparture(event);
        }
    };

    private tellAllianceChange({ alliance, changeType, from }: AllianceChangeEvent): void {
        const { strings, messageList } = this.context;
        const { first, second } = alliance.players;
        const other = first === from ? second : first;
        const { humanPlayers } = this.session.descriptor.gameOpts;
        if (changeType === AllianceEventType.Formed) {
            messageList.addSystemMessage(strings.get('TXT_HAS_ALLIED', from.name, other.name), from);
        }
        else if (changeType === AllianceEventType.Requested) {
            if (other.name === humanPlayers[this.session.localSlot].name) {
                messageList.addSystemMessage(strings.get('TS:NetAllianceOffer', from.name, strings.get('GUI:Allies')), from);
            }
        }
        else if (alliance.status === AllianceStatus.Formed) {
            // Otherwise only an offer was taken back.
            messageList.addSystemMessage(strings.get('TXT_AT_WAR', from.name, other.name), from);
        }
    }

    private tellDeparture({ type, target, assetsRedistributed }: any): void {
        const { strings, messageList } = this.context;
        const isDropped = type === EventType.PlayerDropped;
        messageList.addSystemMessage(strings.get(isDropped ? 'TXT_CONNECTION_LOST' : 'TXT_LEFT_GAME', target.name), isDropped ? 'grey' : target);
        if (assetsRedistributed) {
            messageList.addSystemMessage(strings.get('TS:PlayerAssetsSplit', target.name), target);
        }
    }
}
