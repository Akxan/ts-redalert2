import { Controller } from '../Controller';
import { MainMenuScreenType } from '../ScreenType';
import { MusicType } from '../../../engine/sound/Music';
import type { MenuPage } from '../../shell/MenuPage';
import type { WorldMap } from '../../shell/world';
export class MainMenuController extends Controller {
    private mainMenu: any;
    private music?: any;
    private rerenderQueue: Promise<void> = Promise.resolve();
    /** What each screen was opened with. Map selection and score cannot be drawn again without it. */
    private enterParams = new Map<number, any>();
    /** All pages are being left for another one. */
    private isClearing = false;
    constructor(mainMenu: any, _sound?: any, music?: any) {
        super();
        this.mainMenu = mainMenu;
        this.music = music;
        console.log('[MainMenuController] Initialized');
    }
    /** The map behind all pages. */
    get world(): WorldMap {
        return this.mainMenu.world;
    }
    /** Shows a page that is made for the frame of the menus. To be called again whenever something in it has changed. */
    setPage(page: MenuPage): void {
        this.mainMenu.showPage(page);
    }
    /** The foot says it for five seconds, whatever the pointer rests on: why something was refused, what has just happened. */
    say(text: string): void {
        this.mainMenu.say(text);
    }
    async goToScreenBlocking(screenType: MainMenuScreenType, params?: any): Promise<void> {
        this.mainMenu.passPages?.(true);
        this.isClearing = true;
        try {
            await super.goToScreenBlocking(screenType, params);
        }
        finally {
            this.isClearing = false;
            this.mainMenu.passPages?.(false);
        }
    }
    goToScreen(screenType: MainMenuScreenType, params?: any): void {
        return super.goToScreen(screenType, params);
    }
    async pushScreen(screenType: MainMenuScreenType, params?: any): Promise<void> {
        this.isClearing = false;
        this.mainMenu.passPages?.(false);
        this.mainMenu.beginVisit?.('in');
        this.setMainComponent();
        // The page may need a while to fetch its contents. Its title is known before.
        this.setSidebarTitle(this.screens.get(screenType)?.title ?? '');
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
        if (!this.isClearing && !this.hasPreviousScreen && this.screens.has(MainMenuScreenType.Home)) {
            // The way out of a match has led straight to this page. Without a page below it the window would be empty.
            return this.goToScreenBlocking(MainMenuScreenType.Home);
        }
        this.mainMenu.beginVisit?.('back');
        this.setMainComponent();
        this.setSidebarTitle(this.screenStack[this.screenStack.length - 1]?.screen.title ?? '');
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
            if (this.mainMenu.showButtons) {
                this.mainMenu.showButtons();
            }
        }
    }
    async hideSidebarButtons(): Promise<void> {
        console.log('[MainMenuController] Hiding sidebar buttons');
        if (this.mainMenu && this.mainMenu.isSidebarCollapsed && !this.mainMenu.isSidebarCollapsed()) {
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
    rerenderCurrentScreen(): void {
        console.log('[MainMenuController] Rerendering current screen');
        const currentScreen = this.getCurrentScreen();
        const currentScreenType = this.getCurrentScreenType();
        if (currentScreen && currentScreenType !== undefined) {
            this.rerenderQueue = this.rerenderQueue
                .catch(() => undefined)
                .then(async () => {
                if (this.getCurrentScreen() !== currentScreen || this.getCurrentScreenType() !== currentScreenType) {
                    return;
                }
                await currentScreen.onLeave();
                await currentScreen.onEnter(this.enterParams.get(currentScreenType));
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
