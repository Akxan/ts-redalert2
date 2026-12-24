import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { openPage, SmallEvent, type SmallElement } from './smallPage';
const page = openPage(), { root } = page;
const { Strings } = await import('@/data/Strings');
const { ImportScreen } = await import('@/gui/shell/import/ImportScreen');
const { readAddress } = await import('@/gui/shell/import/ImportPage');
const strings = new Strings(JSON.parse(readFileSync(new URL('../../../public/res/locale/en-US.json', import.meta.url), 'utf8')));
const rest = (ms = 30): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const at = (selector: string): SmallElement => root.querySelector(selector)!;
const button = (text: string): SmallElement => root.querySelectorAll('.shell-page:not(.leaving) button').find((element) => element.textContent.includes(text))!;
/** The window of the system: what the player chooses in it, or that he closes it. */
let choice: () => unknown, before: string[];
const files = { polyfillDataTransferItem: async () => undefined, showDirectoryPicker: async () => choice() as FileSystemDirectoryHandle, showOpenFilePicker: async () => [choice()] };
const prefs = new Map<string, string>();
const splash = { setLoadingText: (text: string) => void before.push(text), setBackgroundImage: (url: string) => void before.push(url), name: 'splash' };
const create = () => {
    const screen = new ImportScreen(strings, { getItem: (key: string) => prefs.get(key), setItem: (key: string, value: string) => void prefs.set(key, value) } as never, files as never);
    return { screen, splash: screen.over(splash) };
};
/** The page is there, and says what it was answered as soon as there is an answer. */
const ask = async (screen: InstanceType<typeof ImportScreen>, address?: string, canSkip?: boolean): Promise<unknown[]> => {
    const answers: unknown[] = [];
    void screen.ask(address, canSkip).then((answer) => answers.push(answer));
    await rest(60);
    return answers;
};
const logs = { info: console.info };
beforeAll(() => {
    console.info = () => undefined;
});
beforeEach(() => {
    before = [];
});
afterAll(async () => {
    await rest(100);
    Object.assign(console, logs);
    page.close();
});
describe('files of the original', () => {
    test('understands addresses, and says what is wrong with others', () => {
        expect(String(readAddress(' https://example.org/ra2.zip '))).toBe('https://example.org/ra2.zip');
        expect(String(readAddress('http://example.org/a.7z', 'http:'))).toBe('http://example.org/a.7z');
        expect(['ra2.zip', 'ftp://example.org/a.zip', ''].map((text) => readAddress(text, 'http:'))).toEqual(Array(3).fill('ts:gameres_invalid_url'));
        expect(readAddress('http://example.org/a.zip', 'https:')).toBe('ts:gameres_insecure_url');
    });
    test('a folder: asks on until something is chosen, then tells how far it is on the same page', async () => {
        const { screen, splash } = create();
        splash.setLoadingText('early');
        expect([before, splash.name]).toEqual([['early'], 'splash']);
        const answers = await ask(screen, undefined, true);
        expect(root.querySelectorAll('.shell-root')).toHaveLength(1);
        expect(button('Select Folder').getAttribute('data-autofocus')).toBe('true');
        choice = () => { throw new DOMException('closed', 'AbortError'); };
        button('Select Folder').click();
        await rest();
        expect(answers).toEqual([]);
        choice = () => ({ kind: 'directory' });
        button('Select Folder').click();
        button('Select Folder').click();
        await rest();
        expect(answers).toEqual([{ kind: 'directory' }]);
        splash.setLoadingText('Importing "ra2.mix"... (47%)');
        splash.setBackgroundImage('blob:picture');
        await rest(150);
        expect(root.querySelectorAll('.shell-page').length).toBe(1);
        expect(at('.import-progress [role=status]').textContent).toBe('Importing "ra2.mix"...');
        expect([at('[role=progressbar]').getAttribute('aria-valuenow'), at('.import-picture').getAttribute('src')]).toEqual(['47', 'blob:picture']);
        expect(before).toEqual(['early']);
        // Something was wrong with the files: it asks again.
        splash.setLoadingText('');
        splash.setBackgroundImage('');
        const again = await ask(screen, undefined, true);
        await rest(150);
        expect(root.querySelectorAll('.import-progress')).toHaveLength(0);
        choice = () => ({ kind: 'file' });
        button('Select Archive').click();
        await rest();
        expect(again).toEqual([{ kind: 'file' }]);
        screen.close();
        await rest(120);
        expect(root.querySelectorAll('.shell-root')).toHaveLength(0);
        splash.setLoadingText('late');
        expect(before).toEqual(['early', 'late']);
    });
    test('Esc goes on without them where the server has its own artwork, and nowhere else', async () => {
        const { screen } = create(), press = async (key: string) => {
            page.document.activeElement.dispatchEvent(new SmallEvent('keydown', { key, keyCode: 0, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, isComposing: false }));
            await rest();
        };
        const without = await ask(screen, undefined, false);
        expect(button('Use Self-made')).toBeUndefined();
        await press('Escape');
        expect(without).toEqual([]);
        screen.close();
        await rest(120);
        const next = create().screen, answers = await ask(next, undefined, true);
        await press('Escape');
        expect(answers).toEqual([undefined]);
        next.close();
        await rest(120);
    });
    test('files can be dropped anywhere, and the last address is still there', async () => {
        const { screen } = create(), answers = await ask(screen, 'https://example.org/ra2.zip', false), handle = { kind: 'directory', name: 'dropped' };
        expect((at('.import input') as any).value).toBe('https://example.org/ra2.zip');
        const drag = (type: string, kind = 'file') => new SmallEvent(type, { dataTransfer: { items: [{ kind, getAsFileSystemHandle: async () => handle }] } });
        window.dispatchEvent(drag('dragover', 'string') as never);
        await rest();
        expect(root.querySelectorAll('.import-drop')).toHaveLength(0);
        window.dispatchEvent(drag('dragover') as never);
        await rest();
        expect(root.querySelectorAll('.import-drop')).toHaveLength(1);
        const drop = drag('drop');
        window.dispatchEvent(drop as never);
        await rest();
        expect([drop.defaultPrevented, answers]).toEqual([true, [handle]]);
        screen.close();
        await rest(120);
    });
});
