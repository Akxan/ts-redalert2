import { PlayerConnectionStatus } from '@/network/gamestate/PlayerConnectionStatus';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import type { LoadingScreenApi } from './LoadingScreenApi';
import { arrangeByTeam, type LoadingPlayer, type LoadingScreenHost } from './LoadingScreenHost';
interface LoadInfo {
    name: string;
    status: any;
    loadPercent: number;
}
interface LoadInfoParser {
    parse(data: any): LoadInfo[];
}
export interface GservCon {
    isOpen(): boolean;
    onLoadInfo: {
        subscribe(handler: (info: any) => void): void;
        unsubscribe(handler: (info: any) => void): void;
    };
    requestLoadInfo(): void;
    sendLoadedPercent(percent: number): void;
}
const ASK_AGAIN = 10000;
export class MpLoadingScreenApi implements LoadingScreenApi {
    private readonly disposables = new CompositeDisposable();
    private players: LoadingPlayer[] = [];
    private localPlayerName?: string;
    private mapName = '';
    private percent = 0;
    constructor(private screen: LoadingScreenHost, private gservCon: GservCon | undefined, private loadInfoParser: LoadInfoParser) { }
    async start(players: LoadingPlayer[], mapName: string, localPlayerName: string): Promise<void> {
        this.players = players;
        this.localPlayerName = localPlayerName;
        this.mapName = mapName;
        const { gservCon } = this;
        if (!gservCon?.isOpen()) {
            this.update(this.describeWithoutServer());
            return this.screen.waitForPicture();
        }
        // The screen appears with the first answer of the server.
        gservCon.onLoadInfo.subscribe(this.handleLoadInfo);
        this.disposables.add(() => gservCon.onLoadInfo.unsubscribe(this.handleLoadInfo));
        gservCon.requestLoadInfo();
        const timer = setInterval(() => {
            if (gservCon.isOpen()) {
                gservCon.requestLoadInfo();
            }
            else {
                this.dispose();
            }
        }, ASK_AGAIN);
        this.disposables.add(() => clearInterval(timer));
    }
    onLoadProgress(percent: number): void {
        const rounded = Math.floor(percent);
        if (rounded <= this.percent) {
            return;
        }
        this.percent = rounded;
        if (this.gservCon?.isOpen()) {
            this.gservCon.sendLoadedPercent(rounded);
        }
        else if (this.players.length) {
            this.update(this.describeWithoutServer());
        }
    }
    private readonly handleLoadInfo = (data: any): void => this.update(this.loadInfoParser.parse(data));
    private describeWithoutServer(): LoadInfo[] {
        return this.players.map(({ name }) => ({ name, status: PlayerConnectionStatus.Connected, loadPercent: name === this.localPlayerName ? this.percent : 0 }));
    }
    private update(loadInfos: LoadInfo[]): void {
        const infos = loadInfos.flatMap(({ name, status, loadPercent }) => {
            const player = this.players.find((player) => player.name === name);
            return player ? this.screen.describe(player, loadPercent, status) : [];
        });
        this.screen.show(arrangeByTeam(infos, this.players), this.mapName, this.localPlayerName);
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
