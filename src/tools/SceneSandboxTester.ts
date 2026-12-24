import { Sandbox } from '@/tools/sandbox/Sandbox';
import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
import { MapPage } from '@/tools/world/MapPage';
/** Smaller windows have no room for the tool box and the map. */
const LEAST = { width: 1024, height: 700 };
/** The test page on which everything can be tried out. */
export class SceneSandboxTester {
    private static page?: MapPage;
    static async main(strings: any, context: TestToolRuntimeContext = {}): Promise<void> {
        // The page knows the language only after this.
        TestToolSupport.useTexts(context);
        const sandbox = new Sandbox(context.strings, context.strings?.locale?.startsWith('zh') ? 'zh' : 'en');
        const page = this.page = new MapPage({
            context, strings, title: 'TS:TestSandbox', hint: 'TS:SandboxHint', least: LEAST, panel: sandbox.panel.element,
            onOpen: (stage) => void sandbox.open(stage), onOrder: (order) => sandbox.obey(order), onError: () => sandbox.fail(),
        });
        await page.open();
        const canvas = page.stage?.canvas;
        if (canvas) {
            canvas.dataset.testid = 'scene-sandbox-canvas';
        }
    }
    static destroy(): void {
        this.page?.dispose();
        this.page = undefined;
        TestToolSupport.clearState('scene-sandbox');
    }
}
