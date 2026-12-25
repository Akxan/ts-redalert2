import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { openPage, SmallEvent } from './smallPage';
// The program looks for a page as soon as it is loaded.
const page = openPage(), { root } = page;
const { Strings } = await import('@/data/Strings');
const { Engine } = await import('@/engine/Engine');
const { Mixer } = await import('@/engine/sound/Mixer');
const { MessageBoxApi } = await import('@/gui/component/MessageBoxApi');
const { MainMenuRootScreen } = await import('@/gui/screen/mainMenu/MainMenuRootScreen');
const { MainMenuScreenType } = await import('@/gui/screen/ScreenType');
const { HomeScreen } = await import('@/gui/screen/mainMenu/main/HomeScreen');
const { TestEntryScreen } = await import('@/gui/screen/mainMenu/main/TestEntryScreen');
const { AboutScreen } = await import('@/gui/screen/mainMenu/about/AboutScreen');
const { LiveScreen } = await import('@/gui/screen/mainMenu/live/LiveScreen');
const { ModSelScreen } = await import('@/gui/screen/mainMenu/modSel/ModSelScreen');
const { LanSetupScreen } = await import('@/gui/screen/mainMenu/lan/LanSetupScreen');
const { OptionsScreen } = await import('@/gui/screen/options/OptionsScreen');
const { GeneralOptions } = await import('@/gui/screen/options/GeneralOptions');
const { ReplaySelScreen } = await import('@/gui/screen/replay/ReplaySelScreen');
const { ReplayManager } = await import('@/gui/ReplayManager');
const { ReplayStorageMemStorage } = await import('@/gui/replay/ReplayStorageMemStorage');
const { UiScene } = await import('@/gui/UiScene');
const { LocalPrefs } = await import('@/LocalPrefs');
const { KeyBinds } = await import('@/gui/screen/game/worldInteraction/keyboard/KeyBinds');
const { IniFile } = await import('@/data/IniFile');
// All of them share one page. On a busy machine it takes its time.
setDefaultTimeout(60_000);
const rest = (ms = 25): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
/** The page that was asked for is there, and the one before has gone. Takes longer on a busy machine. */
const settled = async (): Promise<void> => {
    for (let calm = 0, i = 0; calm < 4 && i < 400; i++) {
        await rest();
        calm = root.querySelectorAll('.shell-page').length === 1 && !root.querySelector('.shell.waiting') ? calm + 1 : 0;
    }
};
const words = (selector: string): string[] => root.querySelectorAll(selector).map((element) => (element.getAttribute('aria-label') || element.textContent).trim());
const press = async (key: string, change: Record<string, unknown> = {}): Promise<void> => {
    page.document.activeElement.dispatchEvent(new SmallEvent('keydown', { key, keyCode: 0, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, isComposing: false, ...change }));
    await rest();
};
const texts = new Strings(JSON.parse(readFileSync(new URL('../../../public/res/locale/en-US.json', import.meta.url), 'utf8')));
const stored = new Map<string, string>();
const scene = UiScene.factory({ x: 0, y: 0, width: 1512, height: 860 });
const boxes = new MessageBoxApi(texts);
const screens = new Map<number, unknown>([
    [MainMenuScreenType.Home, HomeScreen], [MainMenuScreenType.TestEntry, TestEntryScreen], [MainMenuScreenType.LanSetup, LanSetupScreen], [MainMenuScreenType.Options, OptionsScreen],
    [MainMenuScreenType.About, AboutScreen], [MainMenuScreenType.Live, LiveScreen], [MainMenuScreenType.ModSelection, ModSelScreen],
    [MainMenuScreenType.OptionsSound, OptionsScreen], [MainMenuScreenType.OptionsKeyboard, OptionsScreen], [MainMenuScreenType.OptionsStorage, OptionsScreen], [MainMenuScreenType.ReplaySelection, ReplaySelScreen],
]);
const keyBinds = new KeyBinds(undefined, 'keyboard.ini', new IniFile('[Hotkey]\nCenterBase=72\n'));
const fullScreen = { isAvailable: () => true, isFullScreen: () => fullScreen.isOn, isOn: false, enter: async () => void (fullScreen.isOn = true), toggleAsync: async () => void (fullScreen.isOn = !fullScreen.isOn), onChange: { subscribe: () => undefined, unsubscribe: () => undefined } };
const make = () => new MainMenuRootScreen(
    screens as never, scene as never, texts, boxes, '1.0', {} as never, undefined, undefined, new GeneralOptions(),
    new LocalPrefs({ getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value), removeItem: (key: string) => void stored.delete(key) } as never), fullScreen, new Mixer(), keyBinds, { goToScreen: () => undefined },
);
// Without it the page of the local network can only say that this browser is not able to.
Object.assign(globalThis, { RTCPeerConnection: class { } });
const nothing = async function* () { };
const emptyFolder = { kind: 'directory', name: 'mods', keys: nothing, values: nothing, entries: nothing };
// The files of the game are not here: no rules and no maps.
Object.assign(Engine, { modHash: 1, getModDir: async () => emptyFolder, getMapList: () => ({ getAll: () => [] }), getMpModes: () => ({ getAll: () => [] }) });
const menu = make(), problems: string[] = [], logs = { log: console.log, warn: console.warn, error: console.error };
const getMenu = (): any => (window as any).__ra2debug.mainMenuController;
beforeAll(async () => {
    await keyBinds.load();
    Object.assign(menu as object, { rules: {}, replayManager: new ReplayManager(new ReplayStorageMemStorage()) });
    console.log = () => undefined;
    console.warn = console.error = (...what: unknown[]) => void problems.push(what.map((part) => (part instanceof Error ? part.stack : String(part))).join(' ').slice(0, 600));
    scene.create3DObject();
    root.appendChild(scene.getHtmlContainer()!.getElement() as never);
    await menu.onEnter();
    await rest();
});
afterAll(async () => {
    menu.destroy();
    await rest();
    Object.assign(console, logs);
    page.close();
});
/** Goes with the arrows to an entry and presses it. */
const choose = async (name: string): Promise<void> => {
    const entry = root.querySelectorAll('.shell-page button').find((button) => button.textContent === name)!;
    for (let step = 0; step < 12 && page.document.activeElement !== entry; step++) {
        await press(entry.getBoundingClientRect().top < page.document.activeElement.getBoundingClientRect().top ? 'ArrowUp' : 'ArrowDown');
    }
    expect(words(':focus')).toEqual([name]);
    page.document.activeElement.click();
    await settled();
};
const isAt = (type: number): void => expect(getMenu().getCurrentScreenType()).toBe(type);
describe('the menu from the first key to a match and back', () => {
    test('waits on the start page, and a key opens the main menu and fills the screen', async () => {
        isAt(MainMenuScreenType.Start);
        await press('Escape');
        await press('Shift');
        isAt(MainMenuScreenType.Start);
        await press('ArrowDown');
        await settled();
        isAt(MainMenuScreenType.Home);
        expect(fullScreen.isOn).toBe(true);
        expect(root.querySelectorAll('.shell-page')).toHaveLength(1);
        expect(words(':focus')).toEqual(['Play against the computer.']);
    });
    test('opens every page from the main menu with the keyboard only, and Esc leads back to where one was', async () => {
        const pages: [string, number, string[], string?][] = [
            // Its ways into a room are large entries on the map, like those of the main menu.
            ['LAN Game', MainMenuScreenType.LanSetup, ['Create Room', 'Join Room'], '.shell-menu .th-title, .shell-menu button:not(.first) > span'],
            // Its list is fetched first, and there is nothing in it.
            ['Replays', MainMenuScreenType.ReplaySelection, ['Import...', 'Play']],
            ['Options', MainMenuScreenType.Options, ['General', 'Graphics', 'Sound', 'Keyboard', 'Performance Report', 'Storage'], '.shell-wide .th-tab'],
            // The rest of its buttons are fields for the broadcast.
            ['Live Stream', MainMenuScreenType.Live, ['Start the Battle']],
            // The groups are tabs beside the list now, the button opens the chosen tool.
            ['Test Tools', MainMenuScreenType.TestEntry, ['Open']],
            ['About', MainMenuScreenType.About, ['语言 / Language / Idioma: English']],
            // Without mods there is only one thing to do.
            ['Mods', MainMenuScreenType.ModSelection, ['View Files', 'Import...']],
        ];
        for (const [name, type, buttons, place = '.shell-side button'] of pages) {
            await choose(name);
            isAt(type);
            expect(words('.shell-head .th-title')).toEqual([name]);
            expect(words('.shell-back')).toHaveLength(1);
            expect(words(place).slice(-buttons.length)).toEqual(buttons);
            expect(words('.shell-work, .shell-wide')[0].length).toBeGreaterThan(20);
            // One can go on at once without the mouse, and not into something that is switched off.
            expect(page.document.activeElement.matches('.shell-page button:not([aria-disabled="true"])')).toBe(true);
            await press('Escape');
            await settled();
            isAt(MainMenuScreenType.Home);
            expect(words(':focus')).toEqual([name]);
        }
    });
    test('has all options on one page: going through its parts is no step, and one Esc leads home', async () => {
        await choose('Options');
        for (const name of ['Graphics', 'Sound', 'Keyboard', 'Performance Report', 'Storage']) {
            await press('ArrowDown');
            page.document.activeElement.click();
            await settled();
            isAt(MainMenuScreenType.Options);
            expect(words('.th-tab[aria-selected="true"]')).toEqual([name]);
            expect(words(':focus')).toEqual([name]);
        }
        await press('Escape');
        await settled();
        isAt(MainMenuScreenType.Home);
        expect(words(':focus')).toEqual(['Options']);
    });
    test('takes one step per Esc from two pages deep, and other pages open a part of the options', async () => {
        await choose('Options');
        for (const [type, name] of [[MainMenuScreenType.OptionsSound, 'Sound'], [MainMenuScreenType.OptionsStorage, 'Storage']] as [number, string][]) {
            getMenu().pushScreen(type);
            await settled();
            isAt(type);
            expect(words('.th-tab[aria-selected="true"]')).toEqual([name]);
            await press('Escape');
            await settled();
            isAt(MainMenuScreenType.Options);
        }
        await press('Escape');
        await settled();
        isAt(MainMenuScreenType.Home);
    });
    test('a question takes the first Esc, the page the next one', async () => {
        await choose('Options');
        const answer = boxes.confirm('Really?', 'Yes', 'No');
        await rest();
        // The safe answer stands first and has the focus.
        expect(words('.th-question button')).toEqual(['No', 'Yes']);
        expect(words(':focus')).toEqual(['No']);
        await press('Escape');
        expect(await answer).toBe(false);
        await rest();
        isAt(MainMenuScreenType.Options);
        expect(page.document.activeElement.matches('.shell-page *')).toBe(true);
        await press('Escape');
        await settled();
        isAt(MainMenuScreenType.Home);
    });
    test('the first page leaves the full screen only with a second Esc, and says so', async () => {
        await press('Escape');
        expect(fullScreen.isOn).toBe(true);
        expect(root.textContent).toContain(texts.get('TS:ShellLeaveFull'));
        await press('Escape');
        expect(fullScreen.isOn).toBe(false);
        isAt(MainMenuScreenType.Home);
    });
    test('stays until the loading page covers it, and after the match there is no start page', async () => {
        const left = root.querySelector('.shell-root')!;
        await menu.onLeave();
        expect(left.isConnected).toBe(true);
        expect((window as any).__ra2debug.mainMenu).toBeUndefined();
        const loading = page.document.createElement('div');
        loading.className = 'loading-screen';
        loading.innerHTML = '';
        root.append(loading);
        const picture = page.document.createElement('div');
        picture.className = 'loading-picture shown';
        loading.append(picture);
        await rest(450);
        expect(left.isConnected).toBe(false);
        loading.remove();
        await menu.onEnter();
        await rest(80);
        await settled();
        isAt(MainMenuScreenType.Home);
        expect(root.querySelectorAll('.shell-root')).toHaveLength(1);
        // The menu is made anew. It goes on where the player was.
        expect(words(':focus')).toEqual(['Options']);
    });
    test('a match that begins from a page above the main menu leaves nothing of the menu behind', async () => {
        const listeners = new Set<unknown>();
        Object.assign(menu as object, { onlineLobby: { name: 'Ann', isReachable: false, checkServer: async () => undefined, onChange: { subscribe: (one: unknown) => listeners.add(one), unsubscribe: (one: unknown) => listeners.delete(one) } } });
        await menu.onLeave();
        await menu.onEnter();
        await rest(80);
        await settled();
        expect(listeners.size).toBe(1);
        getMenu().pushScreen(MainMenuScreenType.ReplaySelection);
        await settled();
        await menu.onLeave();
        expect(listeners.size).toBe(0);
        await menu.onEnter();
        await rest(80);
        await settled();
        isAt(MainMenuScreenType.Home);
    });
    test('nobody complains meanwhile', () => {
        // The words of the original game are in its own files, and nothing can be painted here.
        expect(problems.filter((text) => !/^\[Strings\]|^The map /.test(text))).toEqual([]);
    });
});
