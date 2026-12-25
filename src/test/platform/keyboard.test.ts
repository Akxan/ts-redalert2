import { expect, test } from 'bun:test';
import { KeyBinds } from '@/gui/screen/game/worldInteraction/keyboard/KeyBinds';
import { KeyCommandType } from '@/gui/screen/game/worldInteraction/keyboard/KeyCommandType';
import { getKeyCode } from '@/util/keyboard';

test('Firefox gives some keys other numbers', () => {
    expect([[';', 59], ['=', 61], ['-', 173], ['a', 65], ['ü', 186]].map(([key, keyCode]) => getKeyCode({ key: key as string, keyCode: keyCode as number }))).toEqual([186, 187, 189, 65, 186]);
});

test('a media key of another browser with the same number is not mistaken for one of them', () => {
    expect(getKeyCode({ key: 'AudioVolumeMute', keyCode: 173 })).toBe(173);
});

test('a key list from one browser works in another one', () => {
    const binds = new KeyBinds(undefined, 'keyboard.ini', undefined), minus = 189;
    binds.addHotKey(KeyCommandType.GuardObject, minus);
    const press = (keyCode: number) => binds.getCommandType({ key: '-', keyCode, altKey: false, ctrlKey: false, shiftKey: false, metaKey: false } as KeyboardEvent);
    expect([press(189), press(173)]).toEqual([KeyCommandType.GuardObject, KeyCommandType.GuardObject]);
});
