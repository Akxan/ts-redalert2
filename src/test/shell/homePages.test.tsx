import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import React from 'react';
import { openPage } from './smallPage';
const page = openPage(), { root } = page;
const { createRoot } = await import('react-dom/client');
const { flushSync } = await import('react-dom');
const { Strings } = await import('@/data/Strings');
const { TestEntryScreen } = await import('@/gui/screen/mainMenu/main/TestEntryScreen');
const { getTestMenuRoute, testGroups, testTools } = await import('@/gui/screen/mainMenu/main/testTools');
const { AboutScreen } = await import('@/gui/screen/mainMenu/about/AboutScreen');
const { flow } = await import('@/gui/screen/mainMenu/about/legalTexts');
const { news } = await import('@/gui/screen/mainMenu/about/news');
const { LiveScreen } = await import('@/gui/screen/mainMenu/live/LiveScreen');
const { listLiveRules } = await import('@/gui/screen/mainMenu/live/liveRules');
const { ModSelScreen } = await import('@/gui/screen/mainMenu/modSel/ModSelScreen');
const { ModManager } = await import('@/gui/screen/mainMenu/modSel/ModManager');
const { DuplicateModError } = await import('@/gui/screen/mainMenu/modSel/DuplicateModError');
const { NoServiceError } = await import('@/tools/live/LiveBridge');
import { readFileSync } from 'node:fs';
import type { MenuPage } from '@/gui/shell/MenuPage';
import type { LiveStatus } from '@/tools/live/liveEvents';
const read = (locale: string) => JSON.parse(readFileSync(new URL(`../../../public/res/locale/${locale}.json`, import.meta.url), 'utf8')) as Record<string, string>;
const english = read('en-US'), chinese = read('zh-CN'), strings = new Strings(english);
// The address of this small page is a plain word.
window.history.replaceState = (_state: unknown, _title: string, url: string) => void (window.location.hash = url);
const address = (): string => window.location.hash.replace(/^#?/, '#');
const rest = (ms = 5): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
/** The frame of the menus, as far as a page can notice it. */
const frame = {
    page: undefined as unknown as MenuPage,
    calls: [] as string[],
    hasPreviousScreen: true,
    world: { ring: () => undefined, light: () => undefined, lead: () => undefined, flags: () => undefined, points: () => undefined },
    setPage(next: MenuPage): void {
        this.page = next;
        flushSync(() => view.render(<main>{next.work}{next.side}</main>));
    },
    say: (text: string) => void frame.calls.push(`say ${text}`),
    leaveCurrentScreen: async () => void frame.calls.push('leave'),
    goToScreen: (type: number) => void frame.calls.push(`go ${type}`),
    pushScreen: async (type: number, params: unknown) => void frame.calls.push(`push ${type} ${JSON.stringify(params)}`),
};
const host = page.document.createElement('div');
root.append(host);
const view = createRoot(host as never);
const find = (text: string, selector = 'button') => root.querySelectorAll(selector).find((element) => (element.getAttribute('aria-label') ?? element.textContent).includes(text))!;
const press = async (text: string): Promise<void> => {
    find(text).click();
    await rest();
};
const open = <T extends { setController(controller: never): void }>(screen: T): T => {
    screen.setController(frame as never);
    return screen;
};
const logs = { info: console.info, error: console.error };
beforeAll(() => {
    console.info = console.error = () => undefined;
});
beforeEach(() => {
    frame.calls.length = 0;
    frame.hasPreviousScreen = true;
});
afterAll(async () => {
    flushSync(() => view.unmount());
    await rest();
    Object.assign(console, logs);
    page.close();
});
describe('test tools', () => {
    test('every tool leads back to its group and has its words in both languages', () => {
        for (const { id, key } of testGroups) {
            for (const [name, route] of [[key, ''], ...testTools[id]]) {
                expect([english, chinese].map((table) => !!table[name.toLowerCase()] && !!table[`${name}Desc`.toLowerCase()])).toEqual([true, true]);
                route && expect(getTestMenuRoute(route)).toBe(`/tests/${id}`);
            }
        }
        expect(testGroups.flatMap(({ id }) => testTools[id])).toHaveLength(13);
    });
    test('opens at the group of the address, and the address follows the tabs', async () => {
        const screen = open(new TestEntryScreen(strings, undefined as never, '1.2.3'));
        screen.onEnter({ group: 'mechanic' });
        expect(address()).toBe('#/tests/mechanic');
        expect(root.querySelectorAll('[role=option] b').map((row) => row.textContent)).toEqual(['Buildings', 'Vehicles', 'Infantry', 'Aircraft']);
        await press('Scenes');
        expect(address()).toBe('#/tests/scene');
        await press('Movement');
        frame.page.primary!.onClick();
        expect(address()).toBe('#/unitmovementtest');
        // Back from the tool: the same group and the same tool.
        screen.onEnter({ group: 'scene' });
        expect(root.querySelectorAll('[aria-selected=true] b').map((row) => row.textContent)).toEqual(['Movement']);
        frame.page.back!.onClick();
        expect([address(), frame.calls]).toEqual(['#/', ['leave']]);
        frame.hasPreviousScreen = false;
        frame.page.back!.onClick();
        expect(frame.calls).toEqual(['leave', 'go 0']);
    });
});
describe('information', () => {
    const create = (stored: string | undefined, more: object = {}) => open(new AboutScreen(strings, '1.2.3', { getItem: () => stored, setItem: () => true } as never, {
        hasArtwork: true, countMaps: () => 66, legal: { licence: async () => 'GPL WORDS', notice: async () => { throw new Error('gone'); } }, go: (address: string) => void frame.calls.push(address), ...more,
    }));
    test('tells what is new, in both languages', () => {
        create('1').onEnter();
        expect(root.querySelectorAll('.about-text li')).toHaveLength(news.reduce((sum, { lines }) => sum + lines.length, 0));
        for (const key of news.flatMap(({ title, lines }) => [title, ...lines])) {
            expect([english, chinese].map((table) => !!table[key.toLowerCase()])).toEqual([true, true]);
        }
    });
    test('shows the page of the owner instead, if there is one', () => {
        create('1', { patchNotesUrl: '/notes.html' }).onEnter();
        expect(root.querySelectorAll('iframe').map((frame) => frame.getAttribute('src'))).toEqual(['/notes.html']);
    });
    test('fetches the licence when it is wanted, and says so when it cannot', async () => {
        create('1').onEnter({ tab: 'legal' });
        expect(root.querySelectorAll('.about-text p')).toHaveLength(4);
        await press('Full Licence');
        expect(root.querySelector('.about-text pre')!.textContent).toBe('GPL WORDS');
        await press('Full Notice');
        expect(frame.calls).toEqual([`say ${english['ts:downloadfailed']}`]);
    });
    test('leads to the own files and back to the self-made ones', () => {
        create('1').onEnter({ tab: 'files' });
        expect([frame.page.primary!.disabled, frame.page.second!.disabled]).toEqual([false, true]);
        frame.page.primary!.onClick();
        create('0').onEnter({ tab: 'files' });
        expect([frame.page.primary!.disabled, frame.page.second!.disabled]).toEqual([true, false]);
        frame.page.second!.onClick();
        expect(frame.calls).toEqual(['/own.html', '/play.html']);
        create('0', { hasArtwork: false }).onEnter({ tab: 'files' });
        expect(frame.page.second!.disabled).toBe(true);
    });
    test('the licence is read in paragraphs, without a word less', () => {
        for (const name of ['LICENSE', 'NOTICE']) {
            const text = readFileSync(new URL(`../../../${name}`, import.meta.url), 'utf8'), shown = flow(text);
            expect(shown.trim().split(/\s+/)).toEqual(text.trim().split(/\s+/));
            expect(shown.split('\n').length).toBeLessThan(text.split('\n').length);
        }
        expect(flow('  A title\n\n- one point that is long enough to go on in the next line of it,\n  here\n- two')).toBe('  A title\n\n- one point that is long enough to go on in the next line of it, here\n- two');
    });
});
describe('battle with viewers', () => {
    const idle: LiveStatus = { mode: 'mock', connected: true, connecting: false, sessionActive: false, eventCount: 0 };
    let service: { isThere: boolean; answer: () => Promise<void>; hearer?: any; wishes: object[] };
    const create = () => open(new LiveScreen(strings, {
        getMap: () => undefined,
        createBridge: (hearer) => {
            service.hearer = hearer;
            return {
                isOpen: true, dispose: () => void frame.calls.push('dispose'), disconnect: async () => hearer.onStatus(idle),
                open: async () => service.isThere,
                connect: async (wish: object) => {
                    service.wishes.push(wish);
                    await service.answer();
                },
            };
        },
    }));
    const write = (name: string, value: string): void => {
        // The fields of this small page do not tell React that they were written in.
        const field = find(name, 'input'), props = Object.entries(field).find(([key]) => key.startsWith('__reactProps'))![1] as unknown as { onChange(event: object): void };
        flushSync(() => props.onChange({ target: { value } }));
    };
    beforeEach(() => {
        service = { isThere: true, wishes: [], answer: async () => service.hearer.onStatus({ ...idle, mode: 'live', sessionActive: true, anchor: { roomId: 42 } }) };
    });
    test('the table is the rule the battle follows', () => {
        const rules = listLiveRules().map(({ key, side, units, isVeteran }) => `${key.slice(11)} ${side} ${units.map(({ key: unit, count }) => `${count} ${unit.slice(7)}`).join('+')}${isVeteran ? ' !' : ''}`);
        expect(rules).toEqual([
            'Enter red 1 Soldier', 'Like red 1-5 Soldier', 'Chat red 2 Soldier', 'Tank red 2 Soldier+1 Light', 'Start red 3 Soldier+1 Light', 'Blue blue 2 Soldier', 'Gift blue 2 Elite',
            'GoodGift blue 3 Elite+1 Light !', 'BigGift blue 6 Elite+2 Heavy !', 'Guard blue 5 Elite+1 Heavy !', 'Super blue 4 Elite+2 Heavy !', 'End blue 3 Elite+1 Heavy',
        ]);
    });
    test('needs nothing for simulated viewers', async () => {
        const screen = create();
        service.isThere = false;
        screen.onEnter();
        await rest();
        expect(root.querySelectorAll('input')).toHaveLength(0);
        frame.page.primary!.onClick();
        expect(address()).toBe('#/liveinteraction');
        screen.onLeave();
        expect(frame.calls).toEqual(['dispose']);
    });
    test('does not begin with a broadcast that nobody has joined', async () => {
        const screen = create();
        screen.onEnter();
        await rest();
        (screen as any).choose('live');
        expect([frame.page.primary!.disabled, frame.page.primary!.why]).toEqual([true, english['ts:liveoff']]);
        await (screen as any).work(service.answer);
        expect(frame.page.primary!.disabled).toBe(false);
        screen.onLeave();
    });
    test('connects with a broadcast once all is written, and keeps nothing of it in the browser', async () => {
        const screen = create();
        screen.onEnter();
        await rest();
        (screen as any).choose('live');
        expect(find('Connect').getAttribute('aria-disabled')).toBe('true');
        for (const [name, value] of [['App ID', ' 7 '], ['Access Key', 'key'], ['Access Secret', 'secret'], ['Streamer code', 'code']]) {
            write(name, value);
        }
        expect(find('Connect').getAttribute('aria-disabled')).toBeNull();
        await (screen as any).connect();
        expect(service.wishes).toEqual([{ mode: 'live', appId: '7', accessKeyId: 'key', accessSecret: 'secret', code: 'code' }]);
        expect(root.querySelector('.live-state')!.textContent).toBe('Connected to room 42');
        expect(JSON.stringify(Object.values({ ...localStorage }))).not.toContain('secret');
        service.answer = async () => { throw new NoServiceError('no answer'); };
        await (screen as any).connect();
        expect(root.querySelector('.live-state')!.textContent).toBe(english['ts:livenoservice']);
        screen.onLeave();
    });
});
describe('mods', () => {
    const folder = new Map([['alpha', 'modcd.ini'], ['plain', '']]);
    const modDir = {
        async *getEntries() { yield* folder.keys(); },
        containsEntry: async (name: string) => folder.has(name),
        getDirectory: async (id: string) => ({ containsEntry: async () => folder.get(id) !== '', getRawFile: async () => ({ text: async () => `[General]\nID=${id}\nName=Alpha Strike\nVersion=1.0\nAuthor=Somebody\nDescription=More tanks\n` }) }),
        deleteDirectory: async (id: string) => void folder.delete(id),
    };
    const list = '[General]\n0=alpha\n1=beta\n[alpha]\nID=alpha\nName=Alpha Strike\nVersion=1.1\nDownload=alpha.zip\n[beta]\nID=beta\nName=Beta\nVersion=2\nDownload=https://example.org/beta.zip\nDownloadSize=20971520\nManualDownload=yes\n';
    const place = { href: 'http://localhost/?mod=alpha#/' };
    const boxes: string[] = [];
    let answer = true, imports: (() => Promise<unknown>)[] = [];
    const box = {
        show: (text: unknown) => void boxes.push(`show ${typeof text === 'string' ? text : 'words'}`), updateText: () => undefined, destroy: () => undefined,
        confirm: async (text: unknown) => {
            boxes.push(`ask ${typeof text === 'string' ? text.split('\n')[0] : 'words'}`);
            return answer;
        },
    };
    const create = (more: object = {}) => open(new ModSelScreen(strings, {
        errorHandler: { handle: (_error: unknown, text: string) => void boxes.push(`error ${text.split('\n').pop()}`) }, messageBoxApi: box as never, activeId: 'alpha',
        manager: new ModManager(place, modDir as never, { loadText: async () => list }), importer: { import: () => imports.shift()!() } as never,
        loader: { loadResources: async () => ({ pop: () => 'x' }), getResourceFileName: () => 'alpha.zip' } as never, files: { showOpenFilePicker: async () => [{ getFile: async () => new File(['x'], 'mod.zip') }] }, ...more,
    }));
    beforeEach(() => {
        boxes.length = 0;
        answer = true;
    });
    const rows = () => root.querySelectorAll('[role=option]').map((row) => row.textContent);
    test('lists what is there and what the server offers, with the loaded one chosen', async () => {
        await create().onEnter();
        expect(rows()).toEqual(['Alpha StrikeLoaded1.0', 'plainInstalled · Unsupported', 'BetaNot Installed2']);
        expect(frame.page.primary!.label).toBe('Unload');
        expect(find('Uninstall').getAttribute('aria-disabled')).toBe('true');
        frame.page.primary!.onClick();
        await rest();
        expect(place.href).toBe('http://localhost/#/');
        place.href = 'http://localhost/?mod=alpha#/';
    });
    test('loads another one, shows its files and deletes it after a question', async () => {
        await create().onEnter();
        await press('plain');
        expect(frame.page.primary!.label).toBe('Load');
        frame.page.primary!.onClick();
        await rest();
        expect(place.href).toBe('http://localhost/?mod=plain#/');
        await press('View Files');
        expect(frame.calls[0]).toMatch(/^push 19 \{"startIn":".+\/plain"\}$/);
        answer = false;
        await press('Uninstall');
        expect(folder.has('plain')).toBe(true);
        answer = true;
        await press('Uninstall');
        expect(boxes[0]).toBe('ask Uninstall the mod "plain"?');
        expect(folder.has('plain')).toBe(false);
        expect(rows()).toHaveLength(2);
    });
    test('names the address of a mod that the game may not fetch itself', async () => {
        await create().onEnter();
        await press('Beta');
        expect(frame.page.primary!.label).toBe('Install');
        frame.page.primary!.onClick();
        await rest();
        expect(boxes).toEqual(['show words']);
    });
    test('fetches an update, installs it and loads it', async () => {
        await create({ activeId: undefined }).onEnter();
        expect(rows()[0]).toBe('Alpha StrikeUpdate Available1.0');
        imports = [async () => ({ id: 'alpha', name: 'Alpha Strike' })];
        frame.page.primary!.onClick();
        await rest(40);
        expect(boxes[0]).toBe(`ask ${english['gui:modupdateavail']}`);
        expect(place.href).toBe('http://localhost/?mod=alpha#/');
    });
    test('imports an archive, and tells why when it cannot', async () => {
        await create().onEnter();
        folder.set('gamma', '');
        imports = [async () => ({ id: 'gamma', name: 'gamma' }), async () => undefined, async () => { throw new DuplicateModError('twice'); }];
        frame.page.second!.onClick();
        await rest(40);
        expect(root.querySelectorAll('[aria-selected=true] b').map((row) => row.textContent)).toEqual(['gamma']);
        expect(frame.calls.at(-1)).toBe('say "gamma" is installed.');
        // The player did not want to go on.
        const before = rows();
        frame.page.second!.onClick();
        await rest(40);
        expect(rows()).toEqual(before);
        frame.page.second!.onClick();
        await rest(40);
        expect(boxes.at(-1)).toBe(`error ${english['gui:importduplicatemoderror']}`);
    });
    test('leads the authors to their page, where there is one', async () => {
        const opened: unknown[] = [], { open: old } = window;
        window.open = (address) => (opened.push(address), null);
        await create({ sdkUrl: 'https://example.org/mods' }).onEnter();
        find('Mod SDK').click();
        window.open = old;
        expect(opened).toEqual(['https://example.org/mods']);
    });
    test('says it when the browser keeps no files', async () => {
        await create({ manager: undefined }).onEnter();
        expect([frame.page.primary!.disabled, frame.page.second]).toEqual([true, undefined]);
        expect(root.textContent).toContain(english['ts:filenostoragedesc']);
    });
});
