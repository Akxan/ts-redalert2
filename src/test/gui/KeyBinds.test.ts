import { expect, test } from 'bun:test';
import { IniFile } from '@/data/IniFile';
import { KeyBinds } from '@/gui/screen/game/worldInteraction/keyboard/KeyBinds';
import { KeyboardHandler } from '@/gui/screen/game/worldInteraction/keyboard/KeyboardHandler';
import { TriggerMode } from '@/gui/screen/game/worldInteraction/keyboard/KeyCommand';
import { KeyCommandType } from '@/gui/screen/game/worldInteraction/keyboard/KeyCommandType';

const FILE = 'keyboard.ini';

function setUp(stored?: string) {
    const files = new Map<string, any>();
    const folder = {
        containsEntry: async (name: string) => files.has(name),
        openFile: async (name: string) => files.get(name),
        writeFile: async (file: any) => void files.set(file.filename, file.readAsString()),
        deleteFile: async (name: string) => void files.delete(name),
    };
    if (stored !== undefined) {
        files.set(FILE, stored);
    }
    const defaults = new IniFile('[Hotkey]\nStopObject=83\nGuardObject=71\n');
    const start = async () => {
        const keys = new KeyBinds(folder, FILE, defaults);
        await keys.load();
        return keys;
    };
    return { start };
}

const codeOf = (keys: KeyBinds, command: string) => keys.getHotKey(command)?.keyCode;

test('a key the player has cleared stays cleared after the next start', async () => {
    const { start } = setUp();
    const keys = await start();
    expect(codeOf(keys, KeyCommandType.ToggleControlHints)).toBe('I'.charCodeAt(0));
    keys.changeHotKey(KeyCommandType.ToggleControlHints, 0);
    keys.changeHotKey(KeyCommandType.GuardObject, 0);
    await keys.save();
    const next = await start();
    expect(codeOf(next, KeyCommandType.ToggleControlHints)).toBeUndefined();
    expect(codeOf(next, KeyCommandType.GuardObject)).toBeUndefined();
    expect(codeOf(next, KeyCommandType.StopObject)).toBe(83);
    // Also after saving a second time.
    await next.save();
    expect(codeOf(await start(), KeyCommandType.ToggleControlHints)).toBeUndefined();
});

test('settings from before the command existed get its key, unless it is taken', async () => {
    expect(codeOf(await setUp('[Hotkey]\nStopObject=83\n').start(), KeyCommandType.ToggleControlHints)).toBe('I'.charCodeAt(0));
    const taken = await setUp('[Hotkey]\nStopObject=73\n').start();
    expect(codeOf(taken, KeyCommandType.ToggleControlHints)).toBeUndefined();
    expect(codeOf(taken, KeyCommandType.StopObject)).toBe(73);
});

test('"reset all" brings the cleared key back', async () => {
    const { start } = setUp();
    const keys = await start();
    keys.changeHotKey(KeyCommandType.ToggleControlHints, 0);
    await keys.save();
    await keys.resetAndReload();
    expect(codeOf(keys, KeyCommandType.ToggleControlHints)).toBe('I'.charCodeAt(0));
});

test('a command that waits for its key to be released ends with it, whatever else is held then', () => {
    const calls: string[] = [], keys = new KeyBinds(undefined, FILE, undefined);
    keys.addHotKey(KeyCommandType.TypeSelect, 84);
    keys.addHotKey(KeyCommandType.StopObject, 83);
    const handler = new KeyboardHandler(keys, false);
    handler.registerCommand(KeyCommandType.TypeSelect, { triggerMode: TriggerMode.KeyDownUp, execute: (isKeyUp: boolean) => void calls.push(isKeyUp ? 'up' : 'down') });
    handler.registerCommand(KeyCommandType.StopObject, () => void calls.push('stop'));
    const press = (keyCode: number, shiftKey = false) => ({ keyCode, shiftKey, key: '', preventDefault() { }, stopPropagation() { } }) as unknown as KeyboardEvent;
    handler.handleKeyDown(press(84));
    handler.handleKeyUp(press(84, true));
    handler.handleKeyUp(press(84));
    expect(calls.splice(0)).toEqual(['down', 'up']);
    handler.handleKeyDown(press(84));
    handler.handleKeyDown(press(83));
    handler.releaseAll();
    handler.releaseAll();
    handler.handleKeyUp(press(84));
    expect(calls).toEqual(['down', 'stop', 'up']);
});

test('pause and speed have further keys, which give way to what the player has chosen', async () => {
    const keys = await setUp().start();
    const press = (keyCode: number, shiftKey = false) => keys.getCommandType({ keyCode, shiftKey, ctrlKey: false, altKey: false, metaKey: false } as KeyboardEvent);
    expect(['J'.charCodeAt(0), 19].map((code) => press(code))).toEqual([KeyCommandType.TogglePause, KeyCommandType.TogglePause]);
    // The key itself, with Shift, on the number pad, and the numbers of Firefox.
    expect([press(187), press(187, true), press(107), press(61)]).toEqual(Array(4).fill(KeyCommandType.SpeedUp));
    expect([press(189), press(109), press(173)]).toEqual(Array(3).fill(KeyCommandType.SlowDown));
    keys.changeHotKey(KeyCommandType.StopObject, 19);
    expect(press(19)).toBe(KeyCommandType.StopObject);
    // The settings show and store the first one.
    expect(codeOf(keys, KeyCommandType.TogglePause)).toBe('J'.charCodeAt(0));
    await keys.save();
    expect(codeOf(keys, KeyCommandType.SpeedUp)).toBe(187);
});
