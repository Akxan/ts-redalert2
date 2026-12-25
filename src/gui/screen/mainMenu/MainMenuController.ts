import { Controller } from '../Controller';
import { MainMenuScreenType } from '../ScreenType';
import { MusicType } from '../../../engine/sound/Music';
import type { MenuPage } from '../../shell/MenuPage';
import type { Way } from '../../shell/ShellModel';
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
    }
    /** The map behind all pages. */
    get world(): WorldMap {
        return this.mainMenu.world;
    }
    /** Shows a page that is made for the frame of the menus. To be called again whenever something in it has changed. */
    setPage(page: MenuPage): void {
        this.mainMenu.showPage(page);
    }
    /** Another page of the same screen takes the place of the present one, with the same passage as between two screens. To be called before `setPage`. */
    turnPage(way: Way): void {
        this.mainMenu.beginVisit?.(way);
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
    /** For good. The pages below the last one listen to things that last longer than the menu, so each of them is left as well. */
    async leaveAllScreens(): Promise<void> {
        this.mainMenu.passPages?.(true);
        this.isClearing = true;
        while (this.currentScreen || this.hasPreviousScreen) {
            await this.leaveCurrentScreen();
        }
    }
    goToScreen(screenType: MainMenuScreenType, params?: any): void {
        return super.goToScreen(screenType, params);
    }
    async pushScreen(screenType: MainMenuScreenType, params?: any): Promise<void> {
        this.isClearing = false;
        this.mainMenu.passPages?.(false);
        this.mainMenu.beginVisit?.('in');
        this.enterParams.set(screenType, params);
        await super.pushScreen(screenType, params);
        await this.playMusic(this.screens.get(screenType)?.musicType);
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
        const left = this.getCurrentScreenType();
        await super.popScreen(params);
        if (left !== undefined) {
            this.enterParams.delete(left);
        }
    }
    rerenderCurrentScreen(): void {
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
        super.destroy();
    }
}
