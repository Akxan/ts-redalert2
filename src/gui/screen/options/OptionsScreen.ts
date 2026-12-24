import { jsx } from "@/gui/jsx/jsx";
import { MainMenuController } from "@/gui/screen/mainMenu/MainMenuController";
import { GameMenuController } from "@/gui/screen/game/gameMenu/GameMenuController";
import { ScreenType as GameScreenType } from "@/gui/screen/game/gameMenu/ScreenType";
import { MainMenuScreenType } from "@/gui/screen/ScreenType";
import { StorageKey } from "@/LocalPrefs";
import { HtmlView } from "@/gui/jsx/HtmlView";
import { GeneralOpts } from "@/gui/screen/options/component/GeneralOpts";
import { GeneralOptions } from "@/gui/screen/options/GeneralOptions";
import { whenPageIsLeft } from "@/gui/pageLeaving";
import { switchLanguage, type Locale } from "@/language/languages";
interface ScreenController {
    setSidebarButtons(buttons: SidebarButton[]): void;
    showSidebarButtons(): void;
    hideSidebarButtons(): Promise<void>;
    setMainComponent(component: any): void;
    leaveCurrentScreen?(): void;
    pushScreen(screenType: any, params?: any): void;
    toggleMainVideo?(enabled: boolean): void;
}
interface SidebarButton {
    label: string;
    isBottom?: boolean;
    isWayBack?: boolean;
    onClick: () => void;
}
interface Strings {
    locale: string;
    get(key: string): string;
}
interface LocalPrefs {
    setItem(key: StorageKey | string, value: string): boolean;
    getItem?(key: StorageKey | string): string | undefined;
}
interface FullScreen {
    isAvailable?(): boolean;
    isFullScreen?(): boolean;
    toggle?(): void;
    onChange?: {
        subscribe: (listener: (value: boolean) => void) => void;
        unsubscribe: (listener: (value: boolean) => void) => void;
    };
}
interface JsxRenderer {
    render(element: any): [
        any
    ];
}
/** @property isWeatherGiven The player cannot choose the weather of this match */
interface OptionsScreenParams {
    isWeatherGiven?: boolean;
}
export class OptionsScreen {
    private controller!: ScreenController;
    private savedOptionsStr: string = "";
    private stopWatching?: () => void;
    private params?: OptionsScreenParams;
    public title: string;
    constructor(private strings: Strings, private jsxRenderer: JsxRenderer, private options: GeneralOptions, private localPrefs: LocalPrefs, private fullScreen: FullScreen, private inGame: boolean, private storageOptsEnabled: boolean) {
        this.title = this.strings.get("GUI:Options");
    }
    setController(controller: ScreenController): void {
        this.controller = controller;
    }
    onEnter(params?: OptionsScreenParams): void {
        this.params = params;
        this.savedOptionsStr = this.options.serialize();
        this.stopWatching = whenPageIsLeft(window, this.save);
        if (this.controller instanceof MainMenuController) {
            this.controller.toggleMainVideo?.(false);
        }
        const buttons: SidebarButton[] = [
            {
                label: this.strings.get("GUI:Sound"),
                onClick: () => {
                    if (this.controller instanceof GameMenuController) {
                        this.controller.pushScreen(GameScreenType.OptionsSound);
                    }
                    else {
                        this.controller?.pushScreen(MainMenuScreenType.OptionsSound);
                    }
                },
            },
            {
                label: this.strings.get("GUI:Keyboard"),
                onClick: () => {
                    if (this.controller instanceof GameMenuController) {
                        this.controller.pushScreen(GameScreenType.OptionsKeyboard);
                    }
                    else {
                        this.controller?.pushScreen(MainMenuScreenType.OptionsKeyboard);
                    }
                },
            },
        ];
        if (this.controller instanceof MainMenuController && this.storageOptsEnabled) {
            buttons.push({
                label: this.strings.get("GUI:Storage"),
                onClick: () => {
                    (this.controller as MainMenuController).pushScreen(MainMenuScreenType.OptionsStorage, {});
                },
            });
        }
        buttons.push({
            label: this.strings.get("GUI:Back"),
            isBottom: true,
            isWayBack: true,
            onClick: () => {
                this.controller?.leaveCurrentScreen();
            },
        });
        this.controller.setSidebarButtons(buttons);
        this.controller.showSidebarButtons();
        const [component] = this.jsxRenderer.render(jsx(HtmlView, {
            width: "100%",
            height: "100%",
            component: GeneralOpts,
            props: {
                options: this.options,
                fullScreen: this.fullScreen,
                strings: this.strings,
                inGame: this.inGame,
                isWeatherGiven: params?.isWeatherGiven,
                localPrefs: this.localPrefs,
                onLanguage: (locale: Locale) => {
                    this.save();
                    switchLanguage(this.localPrefs, locale);
                },
            },
        }));
        this.controller.setMainComponent(component);
    }
    private readonly save = (): void => {
        const optionsStr = this.options.serialize();
        if (optionsStr !== this.savedOptionsStr) {
            this.savedOptionsStr = optionsStr;
            this.localPrefs.setItem(StorageKey.Options, optionsStr);
        }
    };
    async onLeave(): Promise<void> {
        this.stopWatching?.();
        this.save();
        await this.controller.hideSidebarButtons();
    }
    async onStack(): Promise<void> {
        await this.onLeave();
    }
    onUnstack(): void {
        this.onEnter(this.params);
    }
}
