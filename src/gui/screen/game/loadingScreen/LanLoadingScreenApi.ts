import { PlayerConnectionStatus } from '@/network/gamestate/PlayerConnectionStatus';
import { LanMatchSession } from '@/network/lan/LanMatchSession';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import type { PlayerInfo } from './LoadingScreen';
import type { LoadingScreenApi } from './LoadingScreenApi';
import { arrangeByTeam, type LoadingPlayer, type LoadingScreenHost } from './LoadingScreenHost';

export class LanLoadingScreenApi implements LoadingScreenApi {
    private readonly disposables = new CompositeDisposable();
    private players: LoadingPlayer[] = [];
    private localPlayerName?: string;
    private mapName = '';
    private percent = 0;

    constructor(private readonly screen: LoadingScreenHost, private readonly lanMatchSession: LanMatchSession) { }

    start(players: LoadingPlayer[], mapName: string, localPlayerName: string): Promise<void> {
        this.players = players;
        this.localPlayerName = localPlayerName;
        this.mapName = mapName;
        this.lanMatchSession.onSnapshotChange.subscribe(this.update);
        this.disposables.add(() => this.lanMatchSession.onSnapshotChange.unsubscribe(this.update));
        this.update();
        return this.screen.waitForPicture();
    }

    onLoadProgress(percent: number): void {
        const rounded = Math.floor(percent);
        if (rounded > this.percent) {
            this.percent = rounded;
            this.lanMatchSession.reportLoadProgress(rounded);
            this.update();
        }
    }

    private readonly update = (): void => {
        this.screen.show(this.describePlayers(), this.mapName, this.localPlayerName);
    };

    private describePlayers(): PlayerInfo[] {
        const { transportMembers, loadPercentByPeerId } = this.lanMatchSession.getSnapshot();
        const peerIds = new Map(this.lanMatchSession.getLaunchDescriptor().humanAssignments.map(({ name, peerId }) => [name, peerId] as const));
        const infos = this.players.map((player) => {
            const peerId = peerIds.get(player.name), member = transportMembers.find(({ id }) => id === peerId);
            const status = !member
                ? PlayerConnectionStatus.Disconnected
                : member.isSelf || member.status === 'connected'
                    ? PlayerConnectionStatus.Connected
                    : PlayerConnectionStatus.Lagging;
            return this.screen.describe(player, peerId ? loadPercentByPeerId[peerId] ?? 0 : 0, status);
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
