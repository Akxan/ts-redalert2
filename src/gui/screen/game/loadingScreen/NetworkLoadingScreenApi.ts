import { PlayerConnectionStatus } from '@/network/gamestate/PlayerConnectionStatus';
import { isGone, PlayerState } from '@/network/online/matchMessages';
import type { MatchSession } from '@/network/online/MatchSession';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import type { LoadingScreenProps, PlayerInfo } from './LoadingScreen';
import type { LoadingScreenApi } from './LoadingScreenApi';
import { arrangeByTeam, type LoadingPlayer, type LoadingScreenHost } from './LoadingScreenHost';

/** After so long one wants to know whom everybody waits for. */
const UNNOTICED_MILLIS = 3000;

/** Loading screen of a network match: how far every computer is, whose line is broken, and who is still waited for. */
export class NetworkLoadingScreenApi implements LoadingScreenApi {
    private readonly disposables = new CompositeDisposable();
    private players: LoadingPlayer[] = [];
    private localPlayerName = '';
    private mapName = '';
    private percent = 0;
    private note?: string;
    private told?: string;
    private beganAt = 0;
    /** Since when this computer is ready. */
    private readyAt?: number;

    constructor(
        private readonly screen: LoadingScreenHost, private readonly matchSession: MatchSession,
        private readonly strings: LoadingScreenProps['strings'], private readonly now: () => number = () => performance.now(),
    ) { }

    /** The players come in the order of their seats. */
    start(players: LoadingPlayer[], mapName: string, localPlayerName: string): Promise<void> {
        this.players = players;
        this.localPlayerName = localPlayerName;
        this.mapName = mapName;
        this.beganAt = this.now();
        this.told = undefined;
        const clock = setInterval(this.tell, 1000);
        this.disposables.add(() => clearInterval(clock));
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
            this.readyAt = rounded >= 100 ? this.now() : undefined;
            this.matchSession.reportProgress(rounded);
            this.update();
        }
    }

    private readonly update = (): void => {
        this.screen.show(this.describePlayers(), this.mapName, this.localPlayerName);
        this.tell();
    };

    private readonly tell = (): void => {
        const note = this.describeWaiting() ?? this.note;
        if (note !== this.told) {
            this.told = note;
            this.screen.tell(note);
        }
    };

    /** A computer that prepares its pictures may not move for minutes. Without a word one takes it for a fault. */
    private describeWaiting(): string | undefined {
        const now = this.now();
        if (this.readyAt === undefined || now - this.readyAt < UNNOTICED_MILLIS) {
            return undefined;
        }
        const { players, localSlot } = this.matchSession;
        const names = this.players.filter((_, slot) => slot !== localSlot && players[slot].state === PlayerState.Loading).map(({ name }) => name);
        return names.length ? this.strings.get('TS:LoadingWaitFor', names.join(', '), formatTime(now - this.beganAt)) : undefined;
    }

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
        this.note = note;
        this.tell();
    }

    updateViewport(): void {
        this.screen.updateViewport();
    }
}

function formatTime(millis: number): string {
    const seconds = Math.floor(millis / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
