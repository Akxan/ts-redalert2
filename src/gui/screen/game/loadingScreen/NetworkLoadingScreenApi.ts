import { PlayerConnectionStatus } from '@/network/gamestate/PlayerConnectionStatus';
import { isGone, PlayerState } from '@/network/online/matchMessages';
import type { MatchSession } from '@/network/online/MatchSession';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import type { PlayerInfo } from './LoadingScreen';
import type { LoadingScreenApi } from './LoadingScreenApi';
import { arrangeByTeam, type LoadingPlayer, type LoadingScreenHost } from './LoadingScreenHost';

/** Loading screen of a network match: how far every computer is, and whose line is broken. */
export class NetworkLoadingScreenApi implements LoadingScreenApi {
    private readonly disposables = new CompositeDisposable();
    private players: LoadingPlayer[] = [];
    private localPlayerName = '';
    private mapName = '';
    private percent = 0;

    constructor(private readonly screen: LoadingScreenHost, private readonly matchSession: MatchSession) { }

    /** The players come in the order of their seats. */
    start(players: LoadingPlayer[], mapName: string, localPlayerName: string): Promise<void> {
        this.players = players;
        this.localPlayerName = localPlayerName;
        this.mapName = mapName;
        for (const change of [this.matchSession.onPlayersChange, this.matchSession.onLineChange]) {
            change.subscribe(this.update);
            this.disposables.add(() => change.unsubscribe(this.update));
        }
        this.update();
        return this.screen.waitForPicture();
    }

    onLoadProgress(percent: number): void {
        const rounded = Math.floor(percent);
        if (rounded > this.percent) {
            this.percent = rounded;
            this.matchSession.reportProgress(rounded);
            this.update();
        }
    }

    private readonly update = (): void => {
        this.screen.show(this.describePlayers(), this.mapName, this.localPlayerName);
    };

    private describePlayers(): PlayerInfo[] {
        const { players, localSlot, isOnline } = this.matchSession;
        const infos = this.players.map((player, slot) => {
            const { state, loadPercent } = players[slot], isLocal = slot === localSlot;
            const isAway = isLocal ? !isOnline : state === PlayerState.Away;
            const status = isGone(state)
                ? PlayerConnectionStatus.Disconnected
                : isAway ? PlayerConnectionStatus.Lagging : PlayerConnectionStatus.Connected;
            return this.screen.describe(player, isLocal ? this.percent : loadPercent, status);
        });
        return arrangeByTeam(infos, this.players);
    }

    dispose(): void {
        this.disposables.dispose();
        this.screen.dispose();
    }

    onNote(note?: string): void {
        this.screen.tell(note);
    }

    updateViewport(): void {
        this.screen.updateViewport();
    }
}
