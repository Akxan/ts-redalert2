import { LoadInfoParser } from '@/network/gameopt/LoadInfoParser';
import type { MatchSession } from '@/network/online/MatchSession';
import type { LoadingScreenProps } from './LoadingScreen';
import { LoadingScreenApi } from './LoadingScreenApi';
import { LoadingScreenHost, type LoadingJsxRenderer, type LoadingRules, type LoadingUiScene } from './LoadingScreenHost';
import { MpLoadingScreenApi, type GservCon } from './MpLoadingScreenApi';
import { NetworkLoadingScreenApi } from './NetworkLoadingScreenApi';
import { ReplayLoadingScreenApi } from './ReplayLoadingScreenApi';
import { SpLoadingScreenApi } from './SpLoadingScreenApi';
export enum LoadingScreenType {
    SinglePlayer = 0,
    MultiPlayer = 1,
    Replay = 2,
    Network = 3
}
export class LoadingScreenApiFactory {
    constructor(private rules: LoadingRules, private strings: LoadingScreenProps['strings'], private uiScene: LoadingUiScene, private jsxRenderer: LoadingJsxRenderer, private gservCon: GservCon | undefined) { }
    /** @param onLeave Without it there is no way out before the battle */
    create(type: LoadingScreenType, matchSession?: MatchSession, onLeave?: () => void): LoadingScreenApi {
        const screen = new LoadingScreenHost(this.rules, this.strings, this.uiScene, this.jsxRenderer, onLeave);
        switch (type) {
            case LoadingScreenType.SinglePlayer:
                return new SpLoadingScreenApi(screen);
            case LoadingScreenType.MultiPlayer:
                return new MpLoadingScreenApi(screen, this.gservCon, new LoadInfoParser());
            case LoadingScreenType.Replay:
                return new ReplayLoadingScreenApi(screen);
            case LoadingScreenType.Network:
                if (!matchSession) {
                    throw new Error('The loading screen of a network match needs its session.');
                }
                return new NetworkLoadingScreenApi(screen, matchSession, this.strings);
            default:
                throw new Error(`Unsupported loading screen type "${type}"`);
        }
    }
}
