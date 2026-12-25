import { jsx } from '@/gui/jsx/jsx';
import { HtmlContainer } from '@/gui/HtmlContainer';
import { HtmlReactElement } from '@/gui/HtmlReactElement';
import { UiComponent } from '@/gui/jsx/UiComponent';
import { UiObject } from '@/gui/UiObject';
import { HtmlView } from '@/gui/jsx/HtmlView';
import { LoadingScreen, LoadingScreenProps, PlayerInfo, Viewport } from './LoadingScreen';
import { OBS_COUNTRY_NAME, OBS_COUNTRY_UI_NAME } from '@/game/gameopts/constants';
import * as THREE from 'three';
import { SideType } from '@/game/SideType';
export interface LoadingCountry {
    name: string;
    side: SideType;
    uiName: string;
}
interface LoadingScreenWrapperProps {
    playerInfos: PlayerInfo[];
    strings: LoadingScreenProps["strings"];
    rules: {
        getMultiplayerCountries(): LoadingCountry[];
    };
    viewport: Viewport;
    playerName?: string;
    mapName: string;
    onShown?(): void;
    onLeave?(): void;
}
const sideSkins = new Map<SideType, LoadingScreenProps["side"]>()
    .set(SideType.GDI, "allied")
    .set(SideType.Nod, "soviet");
export class LoadingScreenWrapper extends UiComponent<LoadingScreenWrapperProps> {
    private declare htmlEl?: HtmlReactElement<LoadingScreenProps>;
    createUiObject(): UiObject {
        return new UiObject(new THREE.Object3D(), new HtmlContainer());
    }
    defineChildren(): any {
        const { rules, viewport, strings, mapName, playerInfos, playerName, onShown, onLeave } = this.props;
        const countries = rules.getMultiplayerCountries();
        // Observers and replays have no country of their own.
        const countryName = playerName ? playerInfos.find(({ name }) => name === playerName)?.country?.name : undefined;
        const country = countries.find(({ name }) => name === countryName);
        const props: LoadingScreenProps = {
            viewport,
            countryUiNames: new Map([
                [OBS_COUNTRY_NAME, OBS_COUNTRY_UI_NAME],
                ...countries.map(({ name, uiName }) => [name, uiName] as [string, string])
            ]),
            strings,
            countryName: country?.name ?? OBS_COUNTRY_NAME,
            side: country ? sideSkins.get(country.side) : undefined,
            mapName,
            playerInfos,
            playerName,
            onShown,
            onLeave,
        };
        return jsx(HtmlView, {
            innerRef: (el: HtmlReactElement<LoadingScreenProps>) => (this.htmlEl = el),
            component: LoadingScreen,
            props,
        });
    }
    updateViewport(viewport: Viewport): void {
        this.applyOptions(options => (options.viewport = viewport));
    }
    applyOptions(optionsUpdater: (options: LoadingScreenProps) => void): void {
        this.htmlEl?.applyOptions(optionsUpdater);
    }
}
