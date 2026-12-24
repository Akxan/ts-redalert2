import { describe, expect, test } from 'bun:test';
import { PadRepeat, readPad, type PadAction } from '@/gui/shell/MenuPad';
const pad = (pressed: number[], axes: number[] = [0, 0]) => ({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })), axes }) as never;
describe('a gamepad in the menus', () => {
    test('cross and stick give directions', () => {
        expect([...readPad(pad([12, 0]))]).toEqual(['press', 'up']);
        expect([...readPad(pad([], [0.9, 0.3]))]).toEqual(['right']);
        expect([...readPad(pad([], [-0.2, -0.8]))]).toEqual(['up']);
        expect([...readPad(pad([], [0.3, 0.3]))]).toEqual([]);
    });
    test('a held direction goes on after a pause, a button presses once', () => {
        const repeat = new PadRepeat(), held = new Set<PadAction>(['down', 'press']), log: [number, string][] = [];
        for (let now = 0; now <= 800; now += 10) {
            repeat.next(held, now).forEach((action) => log.push([now, action]));
        }
        expect(log).toEqual([[0, 'down'], [0, 'press'], [400, 'down'], [530, 'down'], [660, 'down'], [790, 'down']]);
        expect(repeat.next(new Set(), 810)).toEqual([]);
        expect(repeat.next(new Set(['press']), 820)).toEqual(['press']);
    });
});
