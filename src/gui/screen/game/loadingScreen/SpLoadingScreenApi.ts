import type { LoadingScreenApi } from './LoadingScreenApi';
import type { LoadingPlayer, LoadingScreenHost } from './LoadingScreenHost';
export class SpLoadingScreenApi implements LoadingScreenApi {
    private player?: LoadingPlayer;
    private mapName = '';
    private percent = 0;
    constructor(private screen: LoadingScreenHost) { }
    start(players: LoadingPlayer[], mapName: string, localPlayerName: string): Promise<void> {
        this.player = players.find(({ name }) => name === localPlayerName)!;
        this.mapName = mapName;
        this.update();
        return this.screen.waitForPicture();
    }
    onLoadProgress(percent: number): void {
        const rounded = Math.floor(percent);
        if (this.player && rounded > this.percent) {
            this.percent = rounded;
            this.update();
        }
    }
    private update(): void {
        this.screen.show([this.screen.describe(this.player!, this.percent)], this.mapName, this.player!.name);
    }
    dispose(): void {
        this.screen.dispose();
    }
    onNote(note?: string): void {
        this.screen.tell(note);
    }
    updateViewport(): void {
        this.screen.updateViewport();
    }
}
