import { jsx } from '@/gui/jsx/jsx';
import { NO_TEAM_ID, OBS_COUNTRY_ID } from '@/game/gameopts/constants';
import { PlayerConnectionStatus } from '@/network/gamestate/PlayerConnectionStatus';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import type { LoadingScreenProps, PlayerInfo, Viewport } from './LoadingScreen';
import { LoadingScreenWrapper } from './LoadingScreenWrapper';
/** Milliseconds for which a match waits for the picture. While it loads, the page has no time left to bring one in. */
const MOST_WAITING = 1500;
export interface LoadingPlayer {
    name: string;
    countryId: number;
    colorId: number;
    teamId: number;
}
export interface LoadingRules {
    getMultiplayerColors(): Map<unknown, { asHexString(): string }>;
    /** LoadingCountry, but the rules keep the side to themselves. */
    getMultiplayerCountries(): any[];
}
export interface LoadingUiScene {
    viewport: Viewport;
    add(object: any): void;
    remove(object: any): void;
}
export interface LoadingJsxRenderer {
    render(element: any): any[];
}
/** Puts the loading screen on the page and keeps it up to date. */
export class LoadingScreenHost {
    private readonly disposables = new CompositeDisposable();
    private screen?: LoadingScreenWrapper;
    private reportShown?: () => void;
    private readonly shown = new Promise<void>((resolve) => (this.reportShown = resolve));
    constructor(private rules: LoadingRules, private strings: LoadingScreenProps['strings'], private uiScene: LoadingUiScene, private jsxRenderer: LoadingJsxRenderer, private onLeave?: () => void) { }
    /** @param playerName Who sits here. Nobody in a replay */
    show(playerInfos: PlayerInfo[], mapName: string, playerName?: string): void {
        if (this.screen) {
            this.screen.applyOptions((options) => {
                options.playerInfos = playerInfos;
            });
            return;
        }
        const [uiObject] = this.jsxRenderer.render(jsx(LoadingScreenWrapper, {
            ref: (ref: LoadingScreenWrapper) => (this.screen = ref),
            strings: this.strings,
            rules: this.rules,
            viewport: this.uiScene.viewport,
            playerName,
            mapName,
            playerInfos,
            onShown: () => this.reportShown?.(),
            onLeave: this.onLeave,
        }));
        this.uiScene.add(uiObject);
        this.disposables.add(uiObject, () => this.uiScene.remove(uiObject), () => (this.screen = undefined));
    }
    tell(note?: string): void {
        this.screen?.applyOptions((options) => (options.note = note));
    }
    /** Resolves when the picture can be seen, or after a while without it. */
    waitForPicture(): Promise<void> {
        return Promise.race([this.shown, new Promise<void>((resolve) => setTimeout(resolve, MOST_WAITING))]);
    }
    updateViewport(): void {
        this.screen?.updateViewport(this.uiScene.viewport);
    }
    dispose(): void {
        this.disposables.dispose();
    }
    describe({ name, countryId, colorId, teamId }: LoadingPlayer, loadPercent: number, status = PlayerConnectionStatus.Connected): PlayerInfo {
        return {
            name,
            status,
            loadPercent,
            country: this.rules.getMultiplayerCountries()[countryId],
            color: countryId === OBS_COUNTRY_ID ? '#fff' : [...this.rules.getMultiplayerColors().values()][colorId].asHexString(),
            team: teamId,
        };
    }
}
/** Teams stand together and observers at the end. Without teams the order stays. */
export function arrangeByTeam(infos: PlayerInfo[], players: readonly LoadingPlayer[]): PlayerInfo[] {
    if (!players.every(({ countryId, teamId }) => countryId === OBS_COUNTRY_ID || teamId !== NO_TEAM_ID)) {
        return infos;
    }
    return infos.sort((a, b) => Number(!a.country) - Number(!b.country) || a.team - b.team);
}
