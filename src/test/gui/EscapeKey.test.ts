import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { passOnEscape } from '@/gui/passOnEscape';
import { EventDispatcher } from '@/util/event';

class FakeKeyboardEvent extends Event {
    readonly key: string;
    readonly repeat: boolean;
    constructor(type: string, init: { key: string; repeat?: boolean; cancelable?: boolean; bubbles?: boolean }) {
        super(type, { cancelable: init.cancelable ?? true, bubbles: init.bubbles });
        this.key = init.key;
        this.repeat = init.repeat ?? false;
    }
}
class FakeDocument extends EventTarget {
    focused = true;
    hasFocus(): boolean {
        return this.focused;
    }
    get activeElement(): any {
        return this;
    }
    matches(): boolean {
        return false;
    }
    press(key: string, repeat = false): void {
        this.dispatchEvent(new FakeKeyboardEvent('keydown', { key, repeat }));
    }
}

const pause = (time: number) => new Promise(resolve => setTimeout(resolve, time));
const outside = globalThis as any;
const before = { document: outside.document, KeyboardEvent: outside.KeyboardEvent, log: console.log };
let page: FakeDocument;
beforeEach(() => {
    page = new FakeDocument();
    outside.document = page;
    outside.KeyboardEvent = FakeKeyboardEvent;
    console.log = () => undefined;
});
afterEach(() => {
    outside.document = before.document;
    outside.KeyboardEvent = before.KeyboardEvent;
    console.log = before.log;
});

describe('Esc while the page holds the mouse', () => {
    function hold() {
        const taken = new EventDispatcher<object, void>();
        const stop = passOnEscape({ onTakenAway: taken.asEvent() as any }, page as any);
        const keys: string[] = [];
        page.addEventListener('keydown', event => keys.push((event as any).key));
        return { takeAway: () => taken.dispatch({}), keys, stop };
    }
    test('is handed on when the browser only lets go of the mouse', async () => {
        const { takeAway, keys } = hold();
        takeAway();
        await pause(160);
        expect(keys).toEqual(['Escape']);
    });
    test('does not come twice where the browser tells the page as well', async () => {
        const { takeAway, keys } = hold();
        takeAway();
        page.press('Escape');
        await pause(160);
        expect(keys).toEqual(['Escape']);
    });
    test('is not made up when the player has gone to another window', async () => {
        const { takeAway, keys, stop } = hold();
        page.focused = false;
        takeAway();
        await pause(160);
        page.focused = true;
        stop();
        takeAway();
        await pause(160);
        expect(keys).toEqual([]);
    });
});
