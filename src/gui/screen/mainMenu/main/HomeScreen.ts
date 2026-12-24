import { Screen } from '../../Controller';
import { MainMenuScreenType } from '../../ScreenType';
import { MainMenuController } from '../MainMenuController';
import { Strings } from '../../../../data/Strings';
import { MusicType } from '../../../../engine/sound/Music';
import { MessageBoxApi } from '../../../component/MessageBoxApi';
import { FullScreen } from '../../../FullScreen';
import { getHumanReadableKey } from '@/gui/screen/options/component/getHumanReadableKey';
import type { OnlineLobby } from '@/gui/screen/mainMenu/online/OnlineLobby';
interface SidebarButton {
    label: string;
    tooltip?: string;
    disabled?: boolean;
    isBottom?: boolean;
    onClick: () => void | Promise<void>;
}
export class HomeScreen implements Screen {
    private strings: Strings;
    private messageBoxApi: MessageBoxApi;
    private appVersion: string;
    private storageEnabled: boolean;
    private quickMatchEnabled: boolean;
    private fullScreen?: FullScreen;
    private onlineLobby?: OnlineLobby;
    private controller?: MainMenuController;
    private showsOnline = false;
    public title: string;
    public musicType: MusicType;
    constructor(strings: Strings, messageBoxApi: MessageBoxApi, appVersion: string, storageEnabled: boolean = false, quickMatchEnabled: boolean = false, fullScreen?: FullScreen, onlineLobby?: OnlineLobby) {
        this.strings = strings;
        this.messageBoxApi = messageBoxApi;
        this.appVersion = appVersion;
        this.storageEnabled = storageEnabled;
        this.quickMatchEnabled = quickMatchEnabled;
        this.fullScreen = fullScreen;
        this.onlineLobby = onlineLobby;
        this.title = this.strings.get("GUI:MainMenu") || "Main Menu";
        this.musicType = MusicType.Intro;
    }
    setController(controller: MainMenuController): void {
        this.controller = controller;
    }
    onEnter(): void {
        console.log('[HomeScreen] Entering home screen');
        this.showButtons();
        if (this.controller) {
            this.controller.showSidebarButtons();
            this.controller.toggleMainVideo(true);
            this.controller.showVersion(this.appVersion);
        }
        this.onlineLobby?.onChange.subscribe(this.handleOnlineChange);
        void this.onlineLobby?.checkServer();
    }
    /** A server that was not there, or did not answer yet when the menu opened. */
    private readonly handleOnlineChange = (): void => {
        if (this.onlineLobby!.isReachable !== this.showsOnline) {
            this.showButtons();
        }
    };
    private showButtons(): void {
        this.showsOnline = this.onlineLobby?.isReachable ?? false;
        const buttons: SidebarButton[] = [
            {
                label: this.strings.get('TS:HomeSkirmish'),
                tooltip: this.strings.get('TS:HomeSkirmishDesc'),
                onClick: async () => {
                    console.log('[HomeScreen] Skirmish clicked');
                    try {
                        if (this.controller) {
                            this.controller.goToScreen(MainMenuScreenType.Skirmish);
                        }
                    }
                    catch (error) {
                        console.error('[HomeScreen] Failed to navigate to Skirmish:', error);
                        await this.messageBoxApi.alert(this.strings.get('TS:ScreenFailed'), this.strings.get('GUI:OK') || 'OK');
                    }
                }
            },
            ...(this.showsOnline ? [{
                label: this.strings.get('TS:HomeOnline'),
                tooltip: this.strings.get('TS:HomeOnlineDesc'),
                onClick: () => this.controller?.goToScreen(MainMenuScreenType.Online),
            }] : []),
            {
                label: this.strings.get('TS:HomeLive'),
                tooltip: this.strings.get('TS:HomeLiveDesc'),
                onClick: () => {
                    console.log('[HomeScreen] Live Interaction clicked');
                    window.location.hash = '/liveinteraction';
                }
            },
            {
                label: this.strings.get('TS:HomeReplays'),
                tooltip: this.strings.get('TS:HomeReplaysDesc'),
                onClick: () => {
                    console.log('[HomeScreen] Replays clicked');
                    if (this.controller) {
                        this.controller.pushScreen(MainMenuScreenType.ReplaySelection);
                    }
                }
            },
            {
                label: this.strings.get('TS:HomeLan'),
                tooltip: this.strings.get('TS:HomeLanDesc'),
                onClick: () => {
                    console.log('[HomeScreen] LAN Setup clicked');
                    if (this.controller) {
                        this.controller.pushScreen(MainMenuScreenType.LanSetup);
                    }
                }
            },
        ];
        if (this.storageEnabled) {
            buttons.push({
                label: this.strings.get('GUI:Mods') || 'Mods',
                tooltip: this.strings.get('STT:Mods') || 'Manage and play modified versions of the base game',
                onClick: async () => {
                    console.log('[HomeScreen] Mods clicked');
                    await this.messageBoxApi.alert(this.strings.get('TS:ModsUnfinished'), this.strings.get('GUI:OK') || 'OK');
                }
            });
        }
        buttons.push({
            label: this.strings.get('GUI:Options') || 'Options',
            tooltip: this.strings.get('STT:MainButtonOptions') || 'Game options and settings',
            onClick: () => {
                console.log('[HomeScreen] Options clicked');
                if (this.controller) {
                    this.controller.pushScreen(MainMenuScreenType.Options);
                }
            }
        }, {
            label: this.strings.get('TS:TestTools'),
            tooltip: this.strings.get('TS:TestToolsDesc'),
            onClick: () => {
                console.log('[HomeScreen] Test Entry clicked');
                if (this.controller) {
                    this.controller.pushScreen(MainMenuScreenType.TestEntry);
                }
            }
        }, {
            label: this.strings.get('GUI:Fullscreen', getHumanReadableKey(FullScreen.hotKey, this.strings)) || 'Fullscreen',
            tooltip: this.strings.get('STT:Fullscreen') || 'Toggle full screen mode',
            isBottom: true,
            disabled: this.fullScreen ? !this.fullScreen.isAvailable() : false,
            onClick: () => {
                console.log('[HomeScreen] Fullscreen clicked');
                this.toggleFullscreen();
            }
        });
        this.controller?.setSidebarButtons(buttons);
    }
    async onLeave(): Promise<void> {
        console.log('[HomeScreen] Leaving home screen');
        this.onlineLobby?.onChange.unsubscribe(this.handleOnlineChange);
        if (this.controller) {
            this.controller.hideVersion();
            await this.controller.hideSidebarButtons();
        }
    }
    async onStack(): Promise<void> {
        await this.onLeave();
    }
    onUnstack(): void {
        this.onEnter();
    }
    update(deltaTime: number): void {
    }
    destroy(): void {
    }
    private async toggleFullscreen(): Promise<void> {
        try {
            if (this.fullScreen?.isAvailable()) {
                await this.fullScreen.toggleAsync();
            }
            else if (document.fullscreenElement) {
                await document.exitFullscreen();
            }
            else {
                await document.documentElement.requestFullscreen();
            }
        }
        catch (err) {
            console.error('Error toggling fullscreen:', err);
            await this.messageBoxApi.alert(this.strings.get(document.fullscreenElement
                ? 'TS:FullscreenLeaveFailed'
                : 'TS:FullscreenEnterFailed'), this.strings.get('GUI:OK') || 'OK');
        }
    }
}
