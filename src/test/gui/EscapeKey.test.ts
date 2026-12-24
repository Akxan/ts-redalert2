import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { passOnEscape } from '@/gui/passOnEscape';
import { GameMenu } from '@/gui/screen/game/GameMenu';
import { GameMenuScreen } from '@/gui/screen/game/GameMenuScreen';
import { ScreenType } from '@/gui/screen/game/gameMenu/ScreenType';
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
    field?: { matches(selector: string): boolean };
    hasFocus(): boolean {
        return this.focused;
    }
    get activeElement(): any {
        return this.field ?? this;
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

describe('Esc in the menu of a match', () => {
    /** Pages as in the game: "back" or "back to the mission" is the button at the bottom. */
    class Page extends GameMenuScreen {
        constructor(private readonly hasWayBack = true) {
            super();
        }
        private onCancel?: () => void;
        onEnter(params?: { onCancel?: () => void }): void {
            this.onCancel = params?.onCancel;
            this.show();
        }
        onUnstack(): void {
            this.show();
        }
        onLeave(): void {
            (this as any).controller.hideSidebarButtons();
        }
        private show(): void {
            const onClick = this.onCancel ?? (() => (this as any).controller.popScreen());
            (this as any).controller.setSidebarButtons([
                { label: 'something else', onClick: () => { throw new Error('wrong button'); } },
                ...(this.hasWayBack ? [{ label: 'back', isBottom: true, onClick }] : []),
            ]);
            (this as any).controller.showSidebarButtons();
        }
    }
    function open() {
        const hud = {
            showSidebarMenu: () => undefined, hideSidebarMenu: () => undefined, setMenuContentComponent: () => undefined, toggleMenuContentVisibility: () => undefined,
            onOptButtonClick: new EventDispatcher(), onDiploButtonClick: new EventDispatcher(),
        };
        const menu = new GameMenu(new Map([[ScreenType.Home, new Page()], [ScreenType.Options, new Page()], [ScreenType.ConnectionInfo, new Page(false)]]), {}, {}, undefined, undefined, true);
        let resumed = 0;
        menu.onCancel.subscribe(() => resumed++);
        menu.init(hud);
        const go = async (screen: ScreenType) => { await (menu as any).controller.pushScreen(screen); };
        return { menu, go, resumed: () => resumed, isOpen: () => !!menu.getCurrentScreen() };
    }
    test('leads from a page to the menu and from there to the match', async () => {
        const { menu, go, resumed, isOpen } = open();
        page.press('Escape');
        expect(resumed()).toBe(0);
        menu.open();
        await go(ScreenType.Options);
        page.press('Escape');
        await pause(5);
        expect(isOpen()).toBe(true);
        expect(resumed()).toBe(0);
        page.press('Escape');
        await pause(5);
        expect(isOpen()).toBe(false);
        expect(resumed()).toBe(1);
        menu.dispose();
    });
    test('does nothing while it is held, in a text field, or where there is no way back', async () => {
        const { menu, go, isOpen } = open();
        menu.open();
        page.press('Escape', true);
        page.field = { matches: selector => selector.includes('input') };
        page.press('Escape');
        page.field = undefined;
        await go(ScreenType.ConnectionInfo);
        page.press('Escape');
        await pause(5);
        expect(isOpen()).toBe(true);
        menu.dispose();
        page.press('Escape');
    });
});
