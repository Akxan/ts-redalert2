import { Engine } from '@/engine/Engine';
import { getOutputScale } from '@/engine/gfx/OutputScale';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import type { TabId } from '@/tools/models/exhibits';
import type { Language } from '@/tools/models/modelNames';
import { readLabels } from '@/tools/models/readLabels';
import { addressOf, ShowRoom } from '@/tools/models/ShowRoom';
import { TestToolSupport, type TestToolRuntimeContext } from '@/tools/TestToolSupport';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
interface ClassicPage {
    destroy(): void;
}
interface PagePlan {
    title: string;
    /** What the page shows first. */
    tab: TabId;
    /** Opens the same page with the pictures of the classic view. */
    openClassic(runtimeVars: unknown, context: TestToolRuntimeContext): Promise<ClassicPage>;
}
const PAGES = {
    vehicle: {
        title: 'TS:TestVehicles', tab: 'vehicles',
        openClassic: async (runtimeVars, context) => {
            const { VehicleTester } = await import('./VehicleTester');
            await VehicleTester.main(runtimeVars, context);
            return VehicleTester;
        },
    },
    building: {
        title: 'TS:TestBuildings', tab: 'buildings',
        openClassic: async (_, context) => {
            const { BuildingTester } = await import('./BuildingTester');
            await BuildingTester.main([], context);
            return BuildingTester;
        },
    },
    infantry: {
        title: 'TS:TestInfantry', tab: 'people',
        openClassic: async (runtimeVars, context) => {
            const { InfantryTester } = await import('./InfantryTester');
            await InfantryTester.main(runtimeVars, context);
            return InfantryTester;
        },
    },
    aircraft: {
        title: 'TS:TestAircraft', tab: 'aircraft',
        openClassic: async (runtimeVars, context) => {
            const { AircraftTester } = await import('./AircraftTester');
            await AircraftTester.main(runtimeVars, context);
            return AircraftTester;
        },
    },
    vxl: {
        title: 'TS:TestVxl', tab: 'pieces',
        openClassic: async (runtimeVars, context) => {
            const { VxlTester } = await import('./VxlTester');
            await VxlTester.main(Engine.vfs!, runtimeVars, context);
            return VxlTester;
        },
    },
} satisfies Record<string, PagePlan>;
export type ShowRoomPage = keyof typeof PAGES;
/** The test pages of units, buildings and pieces: a show room with the models, and behind a key the page with the classic pictures. */
export class ShowRoomTester {
    private static page: ShowRoomPage = 'vehicle';
    private static runtimeVars: unknown;
    private static context: TestToolRuntimeContext = {};
    private static room?: ShowRoom;
    private static classic?: ClassicPage;
    private static disposables = new CompositeDisposable();
    /** Goes up with every page, so that a slow one notices that the visitor is gone. */
    private static visit = 0;
    static async main(page: ShowRoomPage, runtimeVars: unknown, context: TestToolRuntimeContext = {}): Promise<void> {
        this.page = page;
        this.runtimeVars = runtimeVars;
        this.context = context;
        await this.openModels();
    }
    static destroy(): void {
        this.visit++;
        this.classic?.destroy();
        this.classic = undefined;
        this.room?.dispose();
        this.room = undefined;
        this.disposables.dispose();
        TestToolSupport.clearState(this.page);
        this.context.rootElement?.replaceChildren();
    }
    private static async openModels(): Promise<void> {
        const { context, page } = this, plan: PagePlan = PAGES[page], visit = ++this.visit;
        const host = TestToolSupport.fillWindow(context, () => this.room?.resize());
        const language: Language = context.strings?.locale?.startsWith('zh') ? 'zh' : 'en';
        const labels = readLabels(context.strings, language), text = (key: string) => TestToolSupport.text(key);
        const bar = TestToolSupport.addToolBar(context, plan.title, this.disposables);
        let room: ShowRoom;
        try {
            room = await ShowRoom.create(host, {
                text, language, getOutputScale, profile: getVisualQuality().profile, findLabel: (id) => labels.get(id),
                onOpen: (pick) => TestToolSupport.setState(page, { view: 'models', tab: pick.tab.id, exhibit: addressOf(pick) }),
            });
        }
        catch (error) {
            // Without the models there are still the pictures.
            console.error('The models cannot be shown', error);
            if (visit === this.visit) {
                await this.openClassic();
            }
            return;
        }
        if (visit !== this.visit) {
            room.dispose();
            return;
        }
        this.room = room;
        room.head.prepend(bar);
        room.head.append(TestToolSupport.createSwitch('TS:ShowClassic', () => void this.switchTo(() => this.openClassic())));
        room.resize();
        // The page counts as open before the first model is there: whoever leaves at once does not have to wait for it.
        void room.openAddress('', plan.tab);
    }
    private static async openClassic(): Promise<void> {
        const { page, runtimeVars, context } = this, plan: PagePlan = PAGES[page], visit = ++this.visit;
        const classic = await plan.openClassic(runtimeVars, context);
        if (visit !== this.visit) {
            classic.destroy();
            return;
        }
        this.classic = classic;
        TestToolSupport.addToBar(TestToolSupport.createSwitch('TS:Show3D', () => void this.switchTo(() => this.openModels())));
    }
    private static async switchTo(open: () => Promise<void>): Promise<void> {
        this.destroy();
        await open();
    }
}
