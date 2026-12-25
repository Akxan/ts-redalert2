import { describe, expect, test } from 'bun:test';
import { guardMatch, isForBrowser, KEPT_KEYS } from '@/platform/guardMatch';

const key = (name: string, held: Partial<Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey'>> = {}) => ({ key: name, ctrlKey: false, metaKey: false, altKey: false, ...held });
const ctrl = { ctrlKey: true }, alt = { altKey: true }, meta = { metaKey: true };

describe('keys of the browser', () => {
    test.each(['r', 'w', 'd', 'p', 'f', 'h', 's', 'R'])('Ctrl or Command and %s', (name) => {
        expect(isForBrowser(key(name, ctrl), false)).toBe(true);
        expect(isForBrowser(key(name, meta), true)).toBe(true);
        expect(isForBrowser(key(name), false)).toBe(false);
    });

    test('Alt opens menus, except on a Mac', () => {
        expect([isForBrowser(key('e', alt), false), isForBrowser(key('´', alt), true)]).toEqual([true, false]);
        expect([isForBrowser(key('ArrowLeft', alt), false), isForBrowser(key('ArrowLeft', meta), true), isForBrowser(key('ArrowLeft'), false)]).toEqual([true, true, false]);
    });

    test('the search of Firefox, help and menu bar, but not what the player wants', () => {
        expect(['/', "'", 'F1', 'F3', 'F6', 'F7', 'F10'].every((name) => isForBrowser(key(name), false))).toBe(true);
        expect(['F2', 'F5', 'F8', 'F11', 'F12', 'Escape', 'Tab', 'a'].some((name) => isForBrowser(key(name), false))).toBe(false);
        expect(['+', '-', '=', 'Control', 'Tab'].some((name) => isForBrowser(key(name, ctrl), false))).toBe(false);
    });
});

/** A page with a match that can be shown and at stake. */
function createPage() {
    const locked: unknown[] = [], document: any = Object.assign(new EventTarget(), { fullscreenElement: null });
    const page: any = Object.assign(new EventTarget(), { document, navigator: { keyboard: { lock: async (keys: unknown) => void locked.push(keys) } } });
    const state = { isShown: true, isAtStake: true };
    const end = guardMatch({ isShown: () => state.isShown, isAtStake: () => state.isAtStake }, page);
    /** @returns Whether the browser may do its part */
    const send = (type: string, facts: object = {}, target?: object): boolean => {
        const event = Object.assign(new Event(type, { cancelable: true }), facts);
        if (target) {
            Object.defineProperty(event, 'target', { value: target });
        }
        return page.dispatchEvent(event);
    };
    return { page, document, locked, state, end, send };
}

describe('during a match', () => {
    test('the browser does not get what belongs to the game', () => {
        const { send, state, end } = createPage(), all = () => [
            send('keydown', key('r', ctrl)), send('mouseup', { button: 3 }), send('contextmenu'), send('wheel', ctrl),
        ];
        expect(all()).toEqual([false, false, false, false]);
        state.isShown = false;
        expect(all()).toEqual([true, true, true, true]);
        state.isShown = true;
        end();
        expect(all()).toEqual([true, true, true, true]);
    });

    test('plain keys, buttons and the wheel stay as they are', () => {
        const { send } = createPage();
        expect([send('keydown', key('a')), send('mousedown', { button: 2 }), send('wheel', { ctrlKey: false })]).toEqual([true, true, true]);
    });

    test('a text field keeps its keys and its menu', () => {
        const { send } = createPage(), field = { matches: () => true };
        expect([send('keydown', key('v', ctrl), field), send('contextmenu', {}, field)]).toEqual([true, true]);
    });

    test('the browser asks before the page goes, but only if there is something to lose', () => {
        const { send, state } = createPage();
        expect(send('beforeunload')).toBe(false);
        state.isAtStake = false;
        expect(send('beforeunload')).toBe(true);
    });

    test('in full screen it gives away the keys that would close the page', async () => {
        const { document, locked } = createPage();
        document.dispatchEvent(new Event('fullscreenchange'));
        document.fullscreenElement = {};
        document.dispatchEvent(new Event('fullscreenchange'));
        await new Promise((resolve) => setTimeout(resolve, 5));
        expect(locked).toEqual([KEPT_KEYS]);
    });
});
