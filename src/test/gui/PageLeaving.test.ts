import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { askBeforeLeaving, whenPageIsLeft } from '@/gui/pageLeaving';
import { OptionsScreen } from '@/gui/screen/options/OptionsScreen';

class FakeWindow extends EventTarget {
    readonly document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    /** @returns Would the browser ask? */
    close(): boolean {
        return !this.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    }
    hide(): void {
        this.document.visibilityState = 'hidden';
        this.document.dispatchEvent(new Event('visibilitychange'));
    }
}
const outside = globalThis as any;
const before = outside.window;
let page: FakeWindow;
beforeEach(() => void (outside.window = page = new FakeWindow()));
afterEach(() => {
    if (before === undefined) {
        delete outside.window;
    }
    else {
        outside.window = before;
    }
});

describe('leaving the page', () => {
    test('the browser asks while something would be lost, and only then', () => {
        let isBusy = false;
        const stop = askBeforeLeaving(page as any, () => isBusy);
        expect(page.close()).toBe(false);
        isBusy = true;
        expect(page.close()).toBe(true);
        stop();
        expect(page.close()).toBe(false);
    });
    test('the last moment to save comes when the page is closed or covered', () => {
        let saved = 0;
        const stop = whenPageIsLeft(page as any, () => saved++);
        page.document.dispatchEvent(new Event('visibilitychange'));
        expect(saved).toBe(0);
        page.hide();
        page.dispatchEvent(new Event('pagehide'));
        expect(saved).toBe(2);
        stop();
        page.dispatchEvent(new Event('pagehide'));
        expect(saved).toBe(2);
    });
    test('changed options are saved without "back", unchanged ones never', async () => {
        const stored: string[] = [];
        let text = 'as before';
        const screen = new OptionsScreen({ get: key => key }, { render: () => [{}] }, { serialize: () => text } as any, { setItem: (_key, value) => void stored.push(value) }, {}, false, false);
        screen.setController({ setSidebarButtons: () => undefined, showSidebarButtons: () => undefined, hideSidebarButtons: async () => undefined, setMainComponent: () => undefined, pushScreen: () => undefined });
        screen.onEnter();
        page.dispatchEvent(new Event('pagehide'));
        expect(stored).toEqual([]);
        text = 'changed';
        page.dispatchEvent(new Event('pagehide'));
        await screen.onLeave();
        page.dispatchEvent(new Event('pagehide'));
        expect(stored).toEqual(['changed']);
    });
});
