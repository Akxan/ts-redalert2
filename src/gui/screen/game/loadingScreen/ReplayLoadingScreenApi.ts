import { OBS_COUNTRY_ID } from '@/game/gameopts/constants';
import type { LoadingScreenApi } from './LoadingScreenApi';
import { arrangeByTeam, type LoadingPlayer, type LoadingScreenHost } from './LoadingScreenHost';
export class ReplayLoadingScreenApi implements LoadingScreenApi {
    private players: LoadingPlayer[] = [];
    private mapName = '';
    private percent = 0;
    constructor(private screen: LoadingScreenHost) { }
    start(players: LoadingPlayer[], mapName: string): Promise<void> {
        this.players = players;
        this.mapName = mapName;
        this.update();
        return this.screen.waitForPicture();
    }
    onLoadProgress(percent: number): void {
        const rounded = Math.floor(percent);
        if (rounded > this.percent) {
            this.percent = rounded;
            this.update();
        }
    }
    private update(): void {
        const playing = this.players.filter(({ countryId }) => countryId !== OBS_COUNTRY_ID);
        this.screen.show(arrangeByTeam(playing.map((player) => this.screen.describe(player, this.percent)), playing), this.mapName);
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
