import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test';
import { MapFile } from '@/data/MapFile';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { MapSupport } from '@/engine/MapSupport';
import { MainMenuScreenType } from '@/gui/screen/ScreenType';
import { MainMenuController } from '@/gui/screen/mainMenu/MainMenuController';
import { EventDispatcher } from '@/util/event';

// The picture of a map needs a window while it is loaded, although none is drawn here.
const withoutWindow = !('window' in globalThis);
if (withoutWindow) {
    (globalThis as any).window = {};
}
const { MapPreviewRenderer } = await import('@/gui/screen/mainMenu/lobby/MapPreviewRenderer');
const { MapSelScreen } = await import('@/gui/screen/mainMenu/mapSel/MapSelScreen');
if (withoutWindow) {
    delete (globalThis as any).window;
}

const log = console.log;
const spies: { mockRestore(): void }[] = [];
let unsupported: string | undefined;
beforeAll(() => {
    console.log = () => undefined;
    spies.push(
        // Only the name of a file counts here, what is in it does not.
        spyOn(MapFile.prototype, 'fromString').mockImplementation(function (this: any) { return this; }),
        spyOn(MapPreviewRenderer.prototype, 'render').mockImplementation(() => ({}) as any),
        spyOn(MapSupport, 'check').mockImplementation(() => unsupported),
    );
});
afterAll(() => {
    console.log = log;
    spies.forEach(spy => spy.mockRestore());
});

async function settle(done: () => boolean): Promise<void> {
    for (let i = 0; i < 300 && !done(); i++) {
        await new Promise(resolve => setTimeout(resolve, 5));
    }
}

/** Side bar of the menu: buttons need a moment to slide out, as in the real one. */
class FakeMenu {
    collapsed = true;
    buttons: { label: string; onClick: () => void }[] = [];
    readonly onSidebarToggle = new EventDispatcher<FakeMenu, boolean>();
    isSidebarCollapsed(): boolean {
        return this.collapsed;
    }
    setButtons(buttons: { label: string; onClick: () => void }[]): void {
        this.buttons = buttons;
    }
    showButtons(): void {
        this.collapsed = false;
    }
    hideButtons(): void {
        this.collapsed = true;
        setTimeout(() => this.onSidebarToggle.dispatch(this, false), 2);
    }
    getSidebarPreviewSize(): object {
        return { width: 10, height: 10 };
    }
    press(label: string): void {
        this.buttons.find(button => button.label === label)!.onClick();
    }
}

const fileOf = (name: string) => VirtualFile.fromBytes(new TextEncoder().encode('[Map]\n'), name);

function setUp(load: (name: string) => Promise<unknown> = async name => fileOf(name)) {
    unsupported = undefined;
    const menu = new FakeMenu();
    const controller = new MainMenuController(menu, undefined, undefined);
    const drawn: any[] = [];
    let formVisible = true;
    const renderer = {
        render(element: any): object[] {
            const { innerRef, props } = element.props;
            drawn.push(props);
            formVisible = true;
            innerRef({
                applyOptions: (change: (options: any) => void) => change(props),
                hide: () => void (formVisible = false),
                show: () => void (formVisible = true),
            });
            return [{}];
        },
    };
    const mode = { id: 1, label: 'battle', type: 0 };
    const map = (fileName: string) => ({ fileName, maxSlots: 4, gameModes: [mode], getFullMapTitle: () => `Title of ${fileName}` });
    const maps = [map('a.map'), map('b.map'), map('c.map')];
    const mapList = { getAll: () => maps, getByName: (name: string) => maps.find(one => one.fileName === name) };
    const alerts: string[] = [];
    const boxes = { alert: async (text: string) => void alerts.push(text), confirm: async () => true, destroy: () => undefined };
    const strings = { get: (key: string) => key };
    const screen = new MapSelScreen(strings, renderer, { load } as any, { handle: () => undefined } as any, boxes as any, { getItem: () => undefined, setItem: () => undefined }, mapList as any, { getAll: () => [mode] } as any, undefined as any, undefined as any, undefined as any);
    screen.setController(controller);
    const taken: any[] = [];
    controller.addScreen(MainMenuScreenType.Skirmish, { onEnter: () => undefined, onLeave: () => undefined, onUnstack: (result?: any) => void taken.push(result) });
    controller.addScreen(MainMenuScreenType.MapSelection, screen as any);
    const open = (mapName: string) => controller.pushScreen(MainMenuScreenType.MapSelection, { gameOpts: { gameMode: 1, mapName }, usedSlots: () => 2, lobbyType: 0 });
    return { menu, controller, drawn, taken, alerts, open, form: () => drawn[drawn.length - 1], isFormVisible: () => formVisible };
}

describe('choosing a map', () => {
    test('a map that was only looked at does not go with the one that is taken later', async () => {
        const { menu, controller, taken, open, form } = setUp();
        await controller.pushScreen(MainMenuScreenType.Skirmish);
        await open('a.map');
        form().onSelectMap('b.map', false);
        await settle(() => form().selectedMapName === 'b.map');
        menu.press('GUI:Cancel');
        await settle(() => taken.length === 1);
        expect(taken).toEqual([undefined]);

        await open('a.map');
        expect(form().selectedMapName).toBe('a.map');
        menu.press('GUI:UseMap');
        await settle(() => taken.length === 2);
        expect(taken[1].mapName).toBe('a.map');
        expect(taken[1].changedMapFile).toBeUndefined();
    });

    test('a change of the window keeps the marked map, its file and the text of the search', async () => {
        const { menu, controller, drawn, taken, open, form } = setUp();
        await controller.pushScreen(MainMenuScreenType.Skirmish);
        await open('a.map');
        form().onSelectMap('b.map', false);
        form().onSearch('title');
        await settle(() => false);
        const before = drawn.length;
        controller.rerenderCurrentScreen(true);
        await settle(() => drawn.length > before);
        expect(form().selectedMapName).toBe('b.map');
        expect(form().initialSearchText).toBe('title');
        await settle(() => !menu.collapsed);
        menu.press('GUI:UseMap');
        await settle(() => taken.length === 1);
        expect(taken[0].mapName).toBe('b.map');
        expect(taken[0].changedMapFile?.filename).toBe('b.map');

        // The next time the page starts afresh.
        await open('b.map');
        expect(form().selectedMapName).toBe('b.map');
        expect(form().initialSearchText).toBe('');
    });

    test('a map that cannot be used leaves the page as it was', async () => {
        let release: (() => void) | undefined;
        const { menu, controller, taken, alerts, open, form, isFormVisible } = setUp(name => new Promise(resolve => { release = () => resolve(fileOf(name)); }));
        await controller.pushScreen(MainMenuScreenType.Skirmish);
        await open('a.map');
        unsupported = 'made for another game';
        // A double click takes the map before its file is there: the page is hidden until then.
        form().onSelectMap('b.map', true);
        expect(isFormVisible()).toBe(false);
        await settle(() => !!release);
        release!();
        await settle(() => alerts.length === 1 && isFormVisible());
        expect(alerts).toEqual(['made for another game']);
        expect(isFormVisible()).toBe(true);
        expect(menu.collapsed).toBe(false);
        expect(taken).toEqual([]);
    });

    test('a map whose file cannot be read is not given to the lobby', async () => {
        const warn = console.error;
        console.error = () => undefined;
        const { controller, taken, open, form, isFormVisible } = setUp(async () => { throw new Error('gone'); });
        await controller.pushScreen(MainMenuScreenType.Skirmish);
        await open('a.map');
        form().onSelectMap('b.map', true);
        await settle(() => taken.length > 0 || isFormVisible());
        console.error = warn;
        expect(taken).toEqual([]);
        expect(isFormVisible()).toBe(true);
    });
});
