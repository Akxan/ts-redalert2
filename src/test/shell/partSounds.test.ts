import { describe, expect, test } from 'bun:test';
import { ChannelType } from '@/engine/sound/ChannelType';
import { SoundKey } from '@/engine/sound/SoundKey';
import { getClickSound, playForPart } from '@/gui/shell/partSounds';
const part = (partSound: string, isOff = false) => {
    const element = { dataset: { partSound }, getAttribute: (name: string) => (name === 'aria-disabled' && isOff ? 'true' : null) };
    return { closest: () => element as never };
};
describe('sounds of the parts of the menus', () => {
    test('a click sounds like the part it is made on', () => {
        expect(getClickSound(part('tab'))).toBe('tab');
        expect(getClickSound(part('press', true))).toBe('denied');
        expect(getClickSound(part('own'))).toBeUndefined();
        expect(getClickSound({ closest: () => null })).toBeUndefined();
    });
    test('the original is asked first, what it does not have comes from our own', () => {
        const heard: unknown[] = [];
        const player = { play: (key: unknown, channel: unknown) => void heard.push([key, channel]), uiSounds: { play: (name: string) => void heard.push(name) } };
        for (const sound of ['press', 'switch', 'denied', 'tick'] as const) {
            playForPart(player as never, sound);
        }
        expect(heard).toEqual([[SoundKey.GUIMainButtonSound, ChannelType.Ui], [SoundKey.GUICheckboxSound, ChannelType.Ui], 'denied', 'hover']);
    });
});
