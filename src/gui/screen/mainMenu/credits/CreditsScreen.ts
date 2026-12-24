import { Screen } from '../../Controller';
import { MainMenuController } from '../MainMenuController';
import { Strings } from '../../../../data/Strings';
import { JsxRenderer } from '../../../jsx/JsxRenderer';
import { Engine } from '../../../../engine/Engine';
import { Credits } from './Credits';
import { jsx } from '../../../jsx/jsx';
import { HtmlView } from '../../../jsx/HtmlView';
export class CreditsScreen implements Screen {
    private strings: Strings;
    private jsxRenderer: JsxRenderer;
    private controller?: MainMenuController;
    public title: string;
    constructor(strings: Strings, jsxRenderer: JsxRenderer) {
        this.strings = strings;
        this.jsxRenderer = jsxRenderer;
        this.title = this.strings.get("TS:CreditsTitle");
    }
    setController(controller: MainMenuController): void {
        this.controller = controller;
    }
    onEnter(): void {
        console.log('[CreditsScreen] Entering credits screen');
        this.controller?.setSidebarButtons([
            {
                label: this.strings.get("GUI:Back") || "Back",
                isBottom: true,
                onClick: () => {
                    console.log('[CreditsScreen] Back clicked');
                    this.controller?.leaveCurrentScreen();
                }
            }
        ]);
        this.controller?.showSidebarButtons();
        this.controller?.toggleMainVideo(false);
        let creditscdContent = "";
        let creditsContent = "";
        try {
            if (Engine.vfs) {
                try {
                    creditscdContent = Engine.vfs.openFile("creditscd.txt").readAsString("utf-8") || "";
                }
                catch (e) {
                    console.warn('[CreditsScreen] creditscd.txt not found, using empty content');
                    creditscdContent = "";
                }
                try {
                    creditsContent = Engine.vfs.openFile("credits.txt").readAsString() || "";
                }
                catch (e) {
                    console.warn('[CreditsScreen] credits.txt not found, using fallback content');
                    creditsContent = this.getFallbackCreditsContent();
                }
            }
            else {
                console.warn('[CreditsScreen] VFS not available, using fallback content');
                creditsContent = this.getFallbackCreditsContent();
            }
        }
        catch (error) {
            console.error('[CreditsScreen] Error reading credits files:', error);
            creditsContent = this.getFallbackCreditsContent();
        }
        const finalContent = creditsContent.replace(/\s+\{CRD:CREDITS\}\s+/, creditscdContent);
        try {
            const [renderedElement] = this.jsxRenderer.render(jsx(HtmlView, {
                width: "100%",
                height: "100%",
                component: Credits,
                props: {
                    contentTpl: finalContent,
                    strings: this.strings
                }
            }));
            this.controller?.setMainComponent(renderedElement);
        }
        catch (error) {
            console.error('[CreditsScreen] Error rendering credits:', error);
        }
    }
    async onLeave(): Promise<void> {
        console.log('[CreditsScreen] Leaving credits screen');
        if (this.controller) {
            await this.controller.hideSidebarButtons();
        }
    }
    async onStack(): Promise<void> {
        await this.onLeave();
    }
    onUnstack(): void {
        this.onEnter();
    }
    private getFallbackCreditsContent(): string {
        return `{TS:CreditsTeam}\t\n\n` +
            `{TS:CreditsOriginal}\tChronodivide\n` +
            `{TS:CreditsPort}\t{TS:CreditsTeam}\n` +
            `{TS:CreditsSupport}\t{TS:CreditsSupportName}\n\n` +
            `{TS:Disclaimer}\n\n` +
            `{TXT_Copyright}`;
    }
}
