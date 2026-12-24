import { Screen } from '../../Controller';
import { MainMenuController } from '../MainMenuController';
import { Strings } from '../../../../data/Strings';
import { MessageBoxApi } from '../../../component/MessageBoxApi';
import { JsxRenderer } from '../../../jsx/JsxRenderer';
import { HtmlView } from '../../../jsx/HtmlView';
import { jsx } from '../../../jsx/jsx';
import { TestEntryItem, TestEntryPanel } from './TestEntryPanel';
import { isTestGroup, TEST_MENU_ROUTE, testGroups, testTools, type TestGroup } from './testTools';
import { MainMenuScreenType } from '../../ScreenType';
interface SidebarButton {
    label: string;
    tooltip?: string;
    disabled?: boolean;
    isBottom?: boolean;
    isWayBack?: boolean;
    onClick: () => void | Promise<void>;
}
interface MenuWithRenderer {
    mainMenu?: {
        jsxRenderer?: JsxRenderer;
    };
}
type TestEntryView = 'home' | TestGroup;
export class TestEntryScreen implements Screen {
    private strings: Strings;
    private messageBoxApi: MessageBoxApi;
    private appVersion: string;
    private controller?: MainMenuController;
    private view: TestEntryView = 'home';
    public title: string;
    constructor(strings: Strings, messageBoxApi: MessageBoxApi, appVersion: string) {
        this.strings = strings;
        this.messageBoxApi = messageBoxApi;
        this.appVersion = appVersion;
        this.title = this.strings.get('TS:TestTools');
    }
    setController(controller: MainMenuController): void {
        this.controller = controller;
    }
    /** @param params `group` is opened at once */
    onEnter(params?: { group?: string }): void {
        console.log('[TestEntryScreen] Entering test entry screen');
        this.setView(isTestGroup(params?.group) ? params.group : 'home');
        if (this.controller) {
            this.controller.toggleMainVideo(false);
            this.controller.showVersion(this.appVersion);
        }
    }
    private setView(view: TestEntryView): void {
        this.view = view;
        this.setAddress(view === 'home' ? TEST_MENU_ROUTE : `${TEST_MENU_ROUTE}/${view}`);
        this.renderView();
    }
    /** The back button of the browser returns to the list a test page was opened from. */
    private setAddress(route: string): void {
        window.history.replaceState(window.history.state, '', `#${route}`);
    }
    private getSidebarTitle(): string {
        const group = testGroups.find(([, , view]) => view === this.view);
        return group ? this.strings.get(group[1]) : this.title;
    }
    private createItem(icon: string, key: string, onClick: () => void): TestEntryItem {
        return {
            icon,
            label: this.strings.get(key),
            tooltip: this.strings.get(key + 'Desc'),
            onClick
        };
    }
    private createItems(): TestEntryItem[] {
        if (this.view === 'home') {
            return testGroups.map(([icon, key, view]) => this.createItem(icon, key, () => this.setView(view)));
        }
        return testTools[this.view].map(([icon, key, route]) => this.createItem(icon, key, () => {
            console.log(`[TestEntryScreen] ${route} clicked`);
            window.location.hash = route;
        }));
    }
    private renderView(): void {
        if (!this.controller) {
            return;
        }
        const items = this.createItems();
        const buttons: SidebarButton[] = items.map(({ label, tooltip, onClick }) => ({ label, tooltip, onClick }));
        if (this.view !== 'home') {
            buttons.push({
                label: this.strings.get('TS:TestGroups'),
                isWayBack: true,
                onClick: () => this.setView('home')
            });
        }
        buttons.push({
            label: this.strings.get('TS:BackToMenu'),
            isBottom: true,
            isWayBack: true,
            onClick: () => {
                console.log('[TestEntryScreen] Back clicked');
                this.setAddress('/');
                if (this.controller?.hasPreviousScreen) {
                    void this.controller.leaveCurrentScreen();
                }
                else {
                    this.controller?.goToScreen(MainMenuScreenType.Home);
                }
            }
        });
        const title = this.getSidebarTitle();
        this.controller.setSidebarTitle(title);
        this.controller.setSidebarButtons(buttons);
        this.controller.showSidebarButtons();
        this.renderPanel(title, items);
    }
    private renderPanel(title: string, items: TestEntryItem[]): void {
        const jsxRenderer = (this.controller as unknown as MenuWithRenderer).mainMenu?.jsxRenderer;
        if (!jsxRenderer) {
            return;
        }
        const [panel] = jsxRenderer.render(jsx(HtmlView, {
            width: "100%",
            height: "100%",
            component: TestEntryPanel,
            props: { title, items }
        }));
        this.controller?.setMainComponent(panel);
    }
    async onLeave(): Promise<void> {
        console.log('[TestEntryScreen] Leaving test entry screen');
        if (this.controller) {
            await this.controller.hideSidebarButtons();
            this.controller.setSidebarTitle('');
            this.controller.hideVersion();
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
}
