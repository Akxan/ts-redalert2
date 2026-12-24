import { describe, expect, test } from 'bun:test';
import { MenuKeys, type FocusTarget, type KeyScope, type MenuKey } from '@/gui/shell/MenuKeys';
import { nearest, type Rect } from '@/gui/shell/nearest';
const rect = (left: number, top: number, width = 100, height = 40): Rect => ({ left, top, right: left + width, bottom: top + height });
/** A page with things at some places, and perhaps a question over it. */
class FakePage implements KeyScope {
    focused = -1;
    covered = false;
    log: string[] = [];
    cursor = false;
    busy = false;
    writing = false;
    constructor(private readonly rects: Rect[]) { }
    isCovered() { return this.covered; }
    closeCover() { this.covered = false; this.log.push('close'); }
    targets(): FocusTarget[] {
        return this.rects.map((box, i) => ({ rect: box, hasFocus: i === this.focused, focus: () => { this.focused = i; } }));
    }
    needsArrow() { return this.cursor; }
    isWriting() { return this.writing; }
    isBusy() { return this.busy; }
    goBack() { this.log.push('back'); }
    confirm() { this.log.push('confirm'); }
}
function press(page: FakePage, key: string, change: Partial<MenuKey> = {}, others?: (event: MenuKey) => void): MenuKey {
    const keys = new MenuKeys(page), event = {
        key, defaultPrevented: false, isComposing: false, keyCode: 0, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false,
        preventDefault() { (event as { defaultPrevented: boolean }).defaultPrevented = true; }, ...change,
    } as MenuKey;
    keys.note(event);
    others?.(event);
    keys.handle(event);
    return event;
}
describe('Escape in the menus', () => {
    test('goes one step back', () => {
        const page = new FakePage([]);
        expect(press(page, 'Escape').defaultPrevented).toBe(true);
        expect(page.log).toEqual(['back']);
    });
    test('closes a question first, and only that', () => {
        const page = new FakePage([]);
        page.covered = true;
        press(page, 'Escape');
        expect(page.log).toEqual(['close']);
        press(page, 'Escape');
        expect(page.log).toEqual(['close', 'back']);
    });
    test('does nothing more when a dialog has closed itself with the same key', () => {
        const page = new FakePage([]);
        page.covered = true;
        press(page, 'Escape', {}, () => { page.covered = false; });
        expect(page.log).toEqual([]);
    });
    test('goes only one step while it is held', () => {
        const page = new FakePage([]);
        press(page, 'Escape');
        expect(press(page, 'Escape', { repeat: true }).defaultPrevented).toBe(true);
        expect(page.log).toEqual(['back']);
    });
    test('belongs to a list that has taken it, and to an input method', () => {
        const page = new FakePage([]);
        press(page, 'Escape', {}, (event) => event.preventDefault());
        press(page, 'Escape', { isComposing: true });
        press(page, 'Escape', { keyCode: 229 });
        expect(page.log).toEqual([]);
    });
});
describe('focus in the menus', () => {
    //  0  1
    //  2  3
    const table = () => new FakePage([rect(0, 0), rect(110, 0), rect(0, 50), rect(110, 50)]);
    test('the first arrow goes to the first thing', () => {
        const page = table();
        press(page, 'ArrowDown');
        expect(page.focused).toBe(0);
    });
    test('arrows go to what lies next', () => {
        const page = table();
        page.focused = 0;
        press(page, 'ArrowRight');
        expect(page.focused).toBe(1);
        press(page, 'ArrowDown');
        expect(page.focused).toBe(3);
        press(page, 'ArrowLeft');
        expect(page.focused).toBe(2);
        press(page, 'ArrowUp');
        expect(page.focused).toBe(0);
        press(page, 'ArrowUp');
        expect(page.focused).toBe(0);
    });
    test('arrows stay in a text that needs them', () => {
        const page = table();
        page.focused = 0;
        page.cursor = true;
        expect(press(page, 'ArrowRight').defaultPrevented).toBe(false);
        expect(page.focused).toBe(0);
    });
    test('Tab goes round and never leaves the page', () => {
        const page = table();
        page.focused = 3;
        expect(press(page, 'Tab').defaultPrevented).toBe(true);
        expect(page.focused).toBe(0);
        press(page, 'Tab', { shiftKey: true });
        expect(page.focused).toBe(3);
        page.focused = 1;
        expect(press(page, 'Tab').defaultPrevented).toBe(false);
    });
    test('Enter confirms the page only when nothing has the focus', () => {
        const page = table();
        press(page, 'Enter');
        expect(page.log).toEqual(['confirm']);
        page.focused = 1;
        expect(press(page, 'Enter').defaultPrevented).toBe(false);
        page.focused = -1;
        page.covered = true;
        press(page, 'Enter');
        expect(page.log).toEqual(['confirm']);
    });
    test('nothing can be pressed twice while the next page is on its way', () => {
        const page = table();
        page.focused = 1;
        page.busy = true;
        expect(press(page, 'Enter').defaultPrevented).toBe(true);
        expect(press(page, ' ').defaultPrevented).toBe(true);
        page.covered = true;
        expect(press(page, 'Enter').defaultPrevented).toBe(false);
    });
    test('a held key does not press the first thing of the next page, but goes on writing', () => {
        const page = table();
        page.focused = 1;
        expect(press(page, 'Enter', { repeat: true }).defaultPrevented).toBe(true);
        page.covered = true;
        expect(press(page, 'Enter', { repeat: true }).defaultPrevented).toBe(true);
        page.writing = true;
        expect(press(page, ' ', { repeat: true }).defaultPrevented).toBe(false);
    });
    test('what lies straight ahead comes before what is nearer but aside', () => {
        expect(nearest(rect(0, 0), [rect(150, 60), rect(300, 0)], 'right')).toBe(1);
        expect(nearest(rect(0, 0), [rect(-200, 0)], 'right')).toBe(-1);
    });
});
