import { Engine } from '@/engine/Engine';
import { ResourceType } from '@/engine/resourceConfigs';
import { TheaterType } from '@/engine/TheaterType';
import { SideType } from '@/game/SideType';
import type { PanelSide } from '@/tools/panel/PanelMatch';
import { PanelPage } from '@/tools/panel/PanelPage';
import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
/** Pictures of the panel, those of the game and our own. Both sides use the same names inside. */
const SIDE_ARCHIVES: Record<PanelSide, readonly [resource: ResourceType, name: string, own: string]> = {
    [SideType.GDI]: [ResourceType.UiAlly, 'sidec01.mix', 'sidec01cd.mix'],
    [SideType.Nod]: [ResourceType.UiSov, 'sidec02.mix', 'sidec02cd.mix'],
};
const OWN_CAMEOS = 'cameocd.mix';
/** The small map of the panel shows it. */
const MAP = 'mp03t4.map';
/** The test page of the command panel and its icons. */
export class ShpTester {
    private static disposables = new CompositeDisposable();
    private static page?: PanelPage;
    /** Goes up with every page, so that a slow one notices that the visitor is gone. */
    private static visit = 0;
    static async main(strings: any, context: TestToolRuntimeContext = {}): Promise<void> {
        const visit = ++this.visit, loader = context.cdnResourceLoader, vfs = Engine.vfs!;
        const map = await TestToolSupport.loadMap(context.mapResourceLoader!, MAP);
        await TestToolSupport.ensureTheater(TheaterType.Temperate, loader, [ResourceType.Cameo]);
        if (!vfs.hasArchive(OWN_CAMEOS)) {
            await vfs.addMixFile(OWN_CAMEOS);
        }
        if (visit !== this.visit) {
            return;
        }
        const host = TestToolSupport.fillWindow(context, () => this.page?.resize());
        const bar = TestToolSupport.addToolBar(context, 'TS:TestShp', this.disposables);
        const page = this.page = new PanelPage(host, {
            text: (key) => TestToolSupport.text(key), strings, map,
            mountSide: async (side) => {
                for (const [, name, own] of Object.values(SIDE_ARCHIVES)) {
                    vfs.removeArchive(name);
                    vfs.removeArchive(own);
                }
                Engine.unloadSideMixData();
                const [resource, , own] = SIDE_ARCHIVES[side];
                await TestToolSupport.ensureResourceTypes([resource], loader);
                await vfs.addMixFile(own);
            },
            onChange: (state) => TestToolSupport.setState('shp', state),
        });
        page.head.prepend(bar);
        page.resize();
        await page.open(SideType.GDI);
    }
    static destroy(): void {
        this.visit++;
        this.page?.dispose();
        this.page = undefined;
        this.disposables.dispose();
        TestToolSupport.clearState('shp');
        // Pictures that every page keeps for the next one.
        void import('@/engine/renderable/entity/PipOverlay').then(({ PipOverlay }) => (PipOverlay as any)?.clearCaches?.()).catch(() => { });
        void import('@/engine/gfx/TextureUtils').then(({ TextureUtils }) => {
            const { cache } = TextureUtils as any;
            cache?.forEach((texture: any) => texture.dispose?.());
            cache?.clear();
        }).catch(() => { });
    }
}
