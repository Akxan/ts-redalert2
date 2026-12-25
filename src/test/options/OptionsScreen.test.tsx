import { afterAll, afterEach, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { Root } from 'react-dom/client';
import type { MenuPage } from '@/gui/shell/MenuPage';
import { openPage, SmallEvent, type SmallElement } from '../shell/smallPage';
import { openFolder, type Tree } from './smallFolder';
// The program looks for a page as soon as it is loaded.
const page = openPage(), { root } = page;
const { createRoot } = await import('react-dom/client');
const { IniFile } = await import('@/data/IniFile');
const { Strings } = await import('@/data/Strings');
const { Engine } = await import('@/engine/Engine');
const { ChannelType } = await import('@/engine/sound/ChannelType');
const { Mixer } = await import('@/engine/sound/Mixer');
const { MessageBoxApi } = await import('@/gui/component/MessageBoxApi');
const { KeyBinds } = await import('@/gui/screen/game/worldInteraction/keyboard/KeyBinds');
const { KeyCommandType } = await import('@/gui/screen/game/worldInteraction/keyboard/KeyCommandType');
const { GeneralOptions } = await import('@/gui/screen/options/GeneralOptions');
const { OptionsScreen } = await import('@/gui/screen/options/OptionsScreen');
const { refuseKey } = await import('@/gui/screen/options/component/KeySheet');
const { listResolutions } = await import('@/gui/screen/options/component/ResolutionRow');
const { writeLength } = await import('@/gui/screen/options/component/SoundSheet');
const { LocalPrefs, StorageKey } = await import('@/LocalPrefs');
setDefaultTimeout(30_000);
const rest = (ms = 20): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const all = (selector: string): SmallElement[] => root.querySelectorAll(selector);
const nameOf = (element: SmallElement): string => (element.getAttribute('aria-label') || element.textContent).trim();
const named = (selector: string, name: string): SmallElement => all(selector).find((element) => nameOf(element) === name)!;
const click = async (element: SmallElement): Promise<void> => {
    element.click();
    await rest();
};
const texts = new Strings(JSON.parse(readFileSync(new URL('../../../public/res/locale/en-US.json', import.meta.url), 'utf8')));
const boxes = new MessageBoxApi(texts), warn = console.warn;
let app: Root, place: SmallElement, shown: MenuPage, said: string[], kept: Map<string, string>, options: InstanceType<typeof GeneralOptions>, mixer: InstanceType<typeof Mixer>, keyBinds: InstanceType<typeof KeyBinds>, played: string[], left: number;
let music: any;
const open = async (isInMatch = false, params?: { startIn?: string }): Promise<InstanceType<typeof OptionsScreen>> => {
    const prefs = new LocalPrefs({ getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) } as never);
    const fullScreen = { isFullScreen: () => false, onChange: { subscribe: () => undefined, unsubscribe: () => undefined } };
    const screen = new OptionsScreen({ strings: texts, options, prefs, fullScreen, mixer, music, keyBinds, messageBoxApi: boxes, isInMatch } as never);
    screen.setController({ setPage: (next) => { shown = next; app.render(next.wide); }, say: (text) => void said.push(text), leaveCurrentScreen: () => void left++ });
    screen.onEnter(params);
    await rest();
    return screen;
};
const goTo = (name: string): Promise<void> => click(named('.th-tab', name));
/** Its button also says what is chosen. */
const choiceOf = (label: string): SmallElement => all('.th-select').find((element) => nameOf(element).startsWith(`${label}: `))!;
/** Opens a choice and takes one of its lines. */
const choose = async (label: string, value: string): Promise<void> => {
    await click(choiceOf(label));
    await click(all('.th-option').find((option) => option.textContent.trim() === value)!);
};
beforeEach(async () => {
    console.warn = () => undefined;
    [said, kept, options, mixer, played, left] = [[], new Map(), new GeneralOptions(), new Mixer(), [], 0];
    keyBinds = new KeyBinds(undefined, 'keyboard.ini', new IniFile('[Hotkey]\nCenterBase=72\nPlanningMode=90\n'));
    await keyBinds.load();
    const list = [{ name: 'own:a', label: 'One', seconds: 193 }, { name: 'own:b', label: 'Two', seconds: 60 }];
    music = {
        getPlaylist: () => list, untilListed: async () => undefined, getCurrentPlaylistItem: () => list[0], selectPlaylistItem: async (item: { label: string }) => void played.push(item.label), stopPlaying: () => void played.push('stop'),
        isShuffled: false, isRepeating: false, getShuffleMode: () => music.isShuffled, setShuffleMode: (on: boolean) => (music.isShuffled = on), getRepeatMode: () => music.isRepeating, setRepeatMode: (on: boolean) => (music.isRepeating = on),
        serializeOptions: () => `${music.isShuffled},${music.isRepeating}`,
    };
    place = page.document.createElement('main');
    root.appendChild(place);
    app = createRoot(place as never);
});
afterEach(async () => {
    app.unmount();
    boxes.destroy();
    await rest();
    place.remove();
    console.warn = warn;
});
afterAll(() => page.close());
describe('the page of the options', () => {
    test('keeps every choice at once, and the next start finds it', async () => {
        const screen = await open(), before = options.serialize();
        await click(named('.th-lamp', texts.get('GUI:TargetLines')));
        expect(kept.get(StorageKey.Options)).toBe(options.serialize());
        expect(options.serialize()).not.toBe(before);
        await goTo('Graphics');
        const look = () => options.graphics.gore.value, was = look();
        await click(all('.th-lamp').find((lamp) => nameOf(lamp) === texts.get('TS:GfxGore'))!);
        expect(look()).toBe(!was);
        await choose(texts.get('TS:GfxView'), texts.get('TS:GfxViewClassic'));
        const next = new GeneralOptions().unserialize(kept.get(StorageKey.Options)!) as unknown as InstanceType<typeof GeneralOptions>;
        expect([next.graphics.gore.value, next.graphics.view.value]).toEqual([!was, options.graphics.view.value]);
        screen.onLeave();
        // Nobody listens after the page has gone.
        kept.clear();
        options.graphics.gore.value = was;
        mixer.setVolume(ChannelType.Music, 0.2);
        expect(kept.size).toBe(0);
    });
    test('keeps the volumes, and who turns up the loudness is heard again', async () => {
        await open();
        await goTo('Sound');
        const [slider] = all('[role="slider"]'), before = mixer.getVolume(ChannelType.Master);
        (slider as any).focus();
        slider.dispatchEvent(new SmallEvent('keydown', { key: 'ArrowLeft', keyCode: 37, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false }));
        await rest();
        expect(mixer.getVolume(ChannelType.Master)).toBeLessThan(before);
        expect(kept.get(StorageKey.Mixer)).toBe(mixer.serialize());
        expect(kept.get(StorageKey.Muted)).toBe('false');
    });
    test('plays the chosen piece, stops it, and keeps the order', async () => {
        await open();
        await goTo('Sound');
        expect(all('.options-sheet .th-list-row, .options-sheet [role="option"]').length).toBe(2);
        const [, second] = all('.options-sheet [role="option"]');
        await click(second);
        await click(named('button', texts.get('GUI:Play')));
        await click(named('button', texts.get('GUI:Stop')));
        expect(played).toEqual(['Two', 'stop']);
        await click(named('.th-lamp', texts.get('GUI:Repeat')));
        expect(kept.get(StorageKey.MusicOpts)).toBe('false,true');
    });
    test('gives a command another key only after it was assigned, and the menu keys to nobody', async () => {
        await open();
        await goTo('Keyboard');
        const press = async (key: string, keyCode: number, change = {}): Promise<void> => {
            all('.options-press')[0].dispatchEvent(new SmallEvent('keydown', { key, keyCode, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, ...change }));
            await rest();
        };
        const [first] = all('.options-sheet [role="option"]');
        await click(first);
        await click(all('.options-press')[0]);
        await press('Enter', 13);
        expect(said).toEqual([texts.get('TS:KeysTaken')]);
        await press('h', 72);
        // The key has an owner. It is named before anything changes.
        expect(all('.options-sheet')[0].textContent).toContain(texts.get('GUI:CurAssignedTo'));
        expect(keyBinds.getHotKey(KeyCommandType.Options)).toBeUndefined();
        await click(named('button', texts.get('GUI:Assign')));
        expect(keyBinds.getHotKey(KeyCommandType.Options)).toMatchObject({ keyCode: 72 });
        await click(all('.options-press')[0]);
        await press('Backspace', 8);
        await click(named('button', texts.get('GUI:Assign')));
        expect(keyBinds.getHotKey(KeyCommandType.Options)).toBeUndefined();
    });
    test('in a match it has no storage, says why models wait, and goes back instead of home', async () => {
        await open(true);
        expect(all('.th-tab').map(nameOf)).toEqual(['General', 'Graphics', 'Sound', 'Keyboard', 'Performance Report']);
        await goTo('Graphics');
        expect(choiceOf(texts.get('TS:GfxModels')).getAttribute('aria-disabled')).toBe('true');
        expect(shown.back!.label).toBe(texts.get('TS:ShellBack'));
        shown.back!.onClick();
        expect(left).toBe(1);
    });
    test('says so when the browser keeps no files', async () => {
        await open();
        await goTo('Storage');
        expect(all('.options-sheet .th-heading').map(nameOf)).toEqual([texts.get('TS:FileNoStorage')]);
        expect(all('.options-about').map(nameOf)).toEqual([texts.get('TS:FileNoStorageDesc')]);
    });
    test('hears the keys of the storage wherever one is on its page, and nothing deleted waits to be pasted', async () => {
        const tree: Tree = { 'one.txt': '1', 'two.txt': '2' }, { rfs } = Engine;
        Engine.rfs = { getRootDirectoryHandle: () => openFolder(tree) } as never;
        try {
            await open();
            await goTo('Storage');
            const press = async (key: string, ctrlKey = false): Promise<void> => {
                named('.options-storage button', texts.get('TS:FileRefresh')).dispatchEvent(new SmallEvent('keydown', { key, ctrlKey, metaKey: false, shiftKey: false }));
                await rest();
            };
            await click(all('.options-files [role="option"]').find((row) => row.textContent.includes('one.txt'))!);
            await press('c', true);
            expect(all('.options-files')[0].textContent).toContain(texts.get('TS:FileClipCopy', 1));
            await press('Delete');
            await click(named('.th-answers button', texts.get('TS:FileDelete')));
            expect(Object.keys(tree)).toEqual(['two.txt']);
            expect(all('.options-files')[0].textContent).not.toContain(texts.get('TS:FileClipCopy', 1));
        }
        finally {
            Engine.rfs = rfs;
        }
    });
    test('offers the stick on the screen only to fingers, and it obeys at once', async () => {
        const name = texts.get('TS:VirtualJoystick'), { matchMedia } = window;
        await open();
        expect(named('.th-lamp', name)).toBeUndefined();
        try {
            window.matchMedia = ((query: string) => ({ matches: query.includes('coarse'), addEventListener: () => undefined, removeEventListener: () => undefined })) as never;
            await goTo('Sound');
            await goTo('General');
            await click(named('.th-lamp', name));
            expect(kept.get('ra2web.mobileJoystickLite.enabled')).toBe('0');
            expect(document.documentElement.dataset.ra2JoystickLite).toBe('0');
        }
        finally {
            window.matchMedia = matchMedia;
        }
    });
    test('goes back to the page that opened a folder', async () => {
        const screen = await open(false, { startIn: '/maps' });
        expect(shown.back!.label).toBe(texts.get('TS:ShellBack'));
        screen.onLeave();
        screen.onEnter();
        expect(shown.back!.label).toBe(texts.get('TS:ShellMainMenu'));
    });
});
describe('rules of the options', () => {
    test('offers only sizes that fit, the smallest always, and what was chosen before', () => {
        const write = (list: { width: number; height: number }[]) => list.map(({ width, height }) => `${width}x${height}`);
        expect(write(listResolutions({ width: 1512, height: 860 }, undefined, false))).toEqual(['1366x768', '1280x720', '1024x768', '800x600']);
        expect(write(listResolutions({ width: 500, height: 300 }, undefined, true))).toEqual(['800x600']);
        expect(write(listResolutions({ width: 1024, height: 768 }, { width: 1920, height: 1080 }, false))[0]).toBe('1920x1080');
    });
    test('commands that hear their key with any other one keep it whole', () => {
        const key = (keyCode: number, change = {}) => ({ keyCode, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...change });
        const binds = { getCommandType: ({ keyCode }: { keyCode: number }) => (keyCode === 90 ? KeyCommandType.PlanningMode : undefined) };
        expect(refuseKey(binds, KeyCommandType.PlanningMode, key(66, { ctrlKey: true }))).toBe('Error:CannotMap');
        expect(refuseKey(binds, KeyCommandType.PlanningMode, key(66))).toBeUndefined();
        expect(refuseKey(binds, KeyCommandType.Options, key(90, { shiftKey: true }))).toBe('Error:CannotRemap');
        expect(refuseKey(binds, KeyCommandType.Options, key(66, { shiftKey: true }))).toBeUndefined();
        expect(refuseKey(binds, KeyCommandType.Options, null)).toBeUndefined();
    });
    test('lengths are written like on a record', () => {
        expect([0, 59.6, 193, 600].map(writeLength)).toEqual(['0:00', '1:00', '3:13', '10:00']);
    });
});
