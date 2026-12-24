import { Controller, Screen } from '../Controller';
import { MainMenuScreenType } from '../ScreenType';
import { EventDispatcher } from '../../../util/event';
import { SoundKey } from '../../../engine/sound/SoundKey';
import { ChannelType } from '../../../engine/sound/ChannelType';
import { MusicType } from '../../../engine/sound/Music';
export class MainMenuController extends Controller {
    private mainMenu: any;
    private sound?: any;
    private music?: any;
    private uiSoundSuppressionDepth: number = 0;
    private rerenderQueue: Promise<void> = Promise.resolve();
    /** What each screen was opened with. Map selection and score cannot be drawn again without it. */
    private enterParams = new Map<number, any>();
    constructor(mainMenu: any, sound?: any, music?: any) {
        super();
        this.mainMenu = mainMenu;
        this.sound = sound;
        this.music = music;
        console.log('[MainMenuController] Initialized');
    }
    private async withUiSoundSuppressed(task: () => Promise<void> | void): Promise<void> {
        this.uiSoundSuppressionDepth += 1;
        try {
            await task();
        }
        finally {
            this.uiSoundSuppressionDepth = Math.max(0, this.uiSoundSuppressionDepth - 1);
        }
    }
    private shouldPlayUiSound(): boolean {
        return this.uiSoundSuppressionDepth === 0;
    }
    async goToScreenBlocking(screenType: MainMenuScreenType, params?: any): Promise<void> {
        return super.goToScreenBlocking(screenType, params);
    }
    goToScreen(screenType: MainMenuScreenType, params?: any): void {
        return super.goToScreen(screenType, params);
    }
    async pushScreen(screenType: MainMenuScreenType, params?: any): Promise<void> {
        this.setMainComponent();
        this.setSidebarTitle("");
        this.enterParams.set(screenType, params);
        await super.pushScreen(screenType, params);
        const screen = this.screens.get(screenType);
        if (screen?.title) {
            this.setSidebarTitle(screen.title);
        }
        await this.playMusic((screen as { musicType?: MusicType } | undefined)?.musicType);
    }
    private async playMusic(type: MusicType | undefined): Promise<void> {
        if (type !== undefined && this.music) {
            try {
                await this.music.play(type);
            }
            catch (error) {
                console.error(`[MainMenuController] Failed to play music "${type}":`, error);
            }
        }
    }
    async popScreen(params?: any): Promise<void> {
        this.setMainComponent();
        this.setSidebarTitle("");
        const left = this.getCurrentScreenType();
        await super.popScreen(params);
        if (left !== undefined) {
            this.enterParams.delete(left);
        }
        const currentScreen = this.getCurrentScreen();
        if (currentScreen?.title) {
            this.setSidebarTitle(currentScreen.title);
        }
    }
    setSidebarButtons(buttons: any[], mpSlotEnabled?: boolean): void {
        console.log(`[MainMenuController] Setting ${buttons.length} sidebar buttons`);
        if (this.mainMenu && this.mainMenu.setButtons) {
            this.mainMenu.setButtons(buttons, !!mpSlotEnabled);
        }
    }
    showSidebarButtons(): void {
        console.log('[MainMenuController] Showing sidebar buttons');
        if (this.mainMenu && this.mainMenu.isSidebarCollapsed && this.mainMenu.isSidebarCollapsed()) {
            if (this.sound && this.shouldPlayUiSound()) {
                this.sound.play(SoundKey.GUIMoveInSound, ChannelType.Ui);
            }
            if (this.mainMenu.showButtons) {
                this.mainMenu.showButtons();
            }
        }
    }
    async hideSidebarButtons(): Promise<void> {
        console.log('[MainMenuController] Hiding sidebar buttons');
        if (this.mainMenu && this.mainMenu.isSidebarCollapsed && !this.mainMenu.isSidebarCollapsed()) {
            if (this.sound && this.shouldPlayUiSound()) {
                this.sound.play(SoundKey.GUIMoveOutSound, ChannelType.Ui);
            }
            return new Promise((resolve) => {
                if (this.mainMenu && this.mainMenu.onSidebarToggle) {
                    const handler = () => {
                        this.mainMenu!.onSidebarToggle.unsubscribe(handler);
                        resolve();
                    };
                    this.mainMenu.onSidebarToggle.subscribe(handler);
                    this.mainMenu.hideButtons();
                }
                else {
                    if (this.mainMenu && this.mainMenu.hideButtons) {
                        this.mainMenu.hideButtons();
                    }
                    setTimeout(resolve, 300);
                }
            });
        }
    }
    toggleMainVideo(show: boolean): void {
        console.log(`[MainMenuController] ${show ? 'Showing' : 'Hiding'} main video`);
        if (this.mainMenu && this.mainMenu.toggleVideo) {
            this.mainMenu.toggleVideo(show);
        }
    }
    showVersion(version: string): void {
        console.log(`[MainMenuController] Showing version: ${version}`);
        if (this.mainMenu && this.mainMenu.showVersion) {
            this.mainMenu.showVersion(version);
        }
    }
    hideVersion(): void {
        console.log('[MainMenuController] Hiding version');
        if (this.mainMenu && this.mainMenu.hideVersion) {
            this.mainMenu.hideVersion();
        }
    }
    setSidebarTitle(title: string): void {
        console.log(`[MainMenuController] Setting sidebar title: ${title}`);
        if (this.mainMenu && this.mainMenu.setSidebarTitle) {
            this.mainMenu.setSidebarTitle(title);
        }
    }
    setMainComponent(component?: any): void {
        if (this.mainMenu && this.mainMenu.setContentComponent) {
            this.mainMenu.setContentComponent(component);
        }
    }
    setSidebarMpContent(content: any): void {
        if (this.mainMenu && this.mainMenu.setSidebarMpContent) {
            this.mainMenu.setSidebarMpContent(content);
        }
    }
    toggleSidebarPreview(show: boolean): void {
        console.log(`[MainMenuController] ${show ? 'Showing' : 'Hiding'} sidebar preview`);
        if (this.mainMenu && this.mainMenu.toggleSidebarPreview) {
            this.mainMenu.toggleSidebarPreview(show);
        }
    }
    setSidebarPreview(preview?: any): void {
        if (this.mainMenu && this.mainMenu.setSidebarPreview) {
            this.mainMenu.setSidebarPreview(preview);
        }
    }
    getSidebarPreviewSize(): any {
        return this.mainMenu.getSidebarPreviewSize();
    }
    rerenderCurrentScreen(silent: boolean = false): void {
        console.log('[MainMenuController] Rerendering current screen', { silent });
        const currentScreen = this.getCurrentScreen();
        const currentScreenType = this.getCurrentScreenType();
        if (currentScreen && currentScreenType !== undefined) {
            this.rerenderQueue = this.rerenderQueue
                .catch(() => undefined)
                .then(async () => {
                if (this.getCurrentScreen() !== currentScreen || this.getCurrentScreenType() !== currentScreenType) {
                    return;
                }
                const rerender = async () => {
                    await currentScreen.onLeave();
                    await currentScreen.onEnter(this.enterParams.get(currentScreenType));
                };
                if (silent) {
                    await this.withUiSoundSuppressed(rerender);
                    return;
                }
                await rerender();
            })
                .catch((error) => {
                console.error('[MainMenuController] Failed to rerender current screen', error);
            });
        }
    }
    destroy(): void {
        console.log('[MainMenuController] Destroying');
        super.destroy();
    }
}
