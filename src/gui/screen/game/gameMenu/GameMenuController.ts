import { Controller } from '@/gui/screen/Controller';
import type { MenuPage } from '@/gui/shell/MenuPage';
import type { MenuShell } from '@/gui/shell/MenuShell';
import type { MatchStage } from './MatchMenuKit';
/** What of the display of a match lies in the way of the menu. */
export interface CoveredHud {
    setCovered(isCovered: boolean): void;
}
/** Leads through the pages of the menu in a match. Their frame is there only as long as one of them is open. */
export class GameMenuController extends Controller {
    private shell?: MenuShell;
    private hud?: CoveredHud;
    private createShell?: () => MenuShell;
    constructor(hud: CoveredHud, private readonly stage: MatchStage, createShell: () => MenuShell) {
        super();
        this.hud = hud;
        this.createShell = createShell;
    }
    get isOpen(): boolean {
        return !!this.currentScreen;
    }
    setPage(page: MenuPage): void {
        this.shell?.showPage(page);
    }
    /** The foot says it for a while. */
    say(text: string): void {
        this.shell?.say(text);
    }
    async pushScreen(screenType: number, params?: any): Promise<void> {
        if (!this.createShell) {
            return;
        }
        this.openFrame(this.createShell);
        this.shell!.beginVisit('in');
        await super.pushScreen(screenType, params);
    }
    async popScreen(params?: any): Promise<void> {
        if (!this.hasPreviousScreen) {
            return this.close();
        }
        this.shell?.beginVisit('back');
        await super.popScreen(params);
    }
    /** Leaves all pages at once, without showing those that lie below. */
    close(): void {
        const left = [this.currentScreen, ...this.screenStack.map(({ screen }) => screen).reverse()];
        this.currentScreen = undefined;
        this.screenStack = [];
        left.forEach((screen) => void screen?.onLeave());
        this.closeFrame();
    }
    /** The display is made anew when the window has got another size. */
    setHud(hud: CoveredHud): void {
        this.hud = hud;
        if (this.shell) {
            hud.setCovered(true);
        }
    }
    rerenderCurrentScreen(): void { }
    destroy(): void {
        // The match may end under an open menu.
        this.close();
        super.destroy();
        // The pages serve all matches and know this controller until the next one begins: the match itself shall not wait for that.
        this.hud = this.createShell = undefined;
    }
    private openFrame(createShell: () => MenuShell): void {
        if (!this.shell) {
            this.shell = createShell();
            this.stage.add(this.shell);
            this.shell.open();
            this.hud?.setCovered(true);
        }
    }
    private closeFrame(): void {
        const { shell } = this;
        if (shell) {
            this.shell = undefined;
            this.stage.remove(shell);
            shell.destroy();
            this.hud?.setCovered(false);
        }
    }
}
