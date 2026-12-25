import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { passOnEscape } from '@/gui/passOnEscape';
import { Pointer } from '@/gui/Pointer';
import { PointerLock } from '@/util/PointerLock';
import { BoxedVar } from '@/util/BoxedVar';

class FakeKey extends Event {
    readonly key: string;
    constructor(type: string, init: { key: string }) {
        super(type, { bubbles: true, cancelable: true });
        this.key = init.key;
    }
}

/** Behaves as Chrome does: a second request is answered at once with a change, although the first one is still open. */
class FakePage extends EventTarget {
    readonly defaultView = new EventTarget();
    readonly activeElement = this;
    pointerLockElement: unknown = null;
    focused = true;
    requests = 0;
    refuses = false;
    private open?: { grant(): void; refuse(): void };
    readonly canvas = Object.assign(new EventTarget(), {
        style: { cursor: '' },
        requestPointerLock: (): Promise<void> => {
            this.requests++;
            if (this.open || this.pointerLockElement) {
                this.change();
                return Promise.resolve();
            }
            if (this.refuses) {
                this.dispatchEvent(new Event('pointerlockerror'));
                return Promise.reject(new Error('refused'));
            }
            return new Promise((resolve, reject) => {
                this.open = {
                    grant: () => { this.pointerLockElement = this.canvas; this.change(); resolve(); },
                    refuse: () => reject(new Error('refused')),
                };
            });
        },
    });
    hasFocus(): boolean {
        return this.focused;
    }
    change(): void {
        this.dispatchEvent(new Event('pointerlockchange'));
    }
    grant(): void {
        const { open } = this;
        this.open = undefined;
        open?.grant();
    }
    exitPointerLock(): void {
        this.pointerLockElement = null;
        this.change();
    }
    /** The player goes to another window. */
    leave(): void {
        this.focused = false;
        this.defaultView.dispatchEvent(new Event('blur'));
        this.exitPointerLock();
    }
    click(): void {
        this.canvas.dispatchEvent(new Event('click'));
    }
}

const pause = (time: number) => new Promise((resolve) => setTimeout(resolve, time));
const outside = globalThis as any, before = { KeyboardEvent: outside.KeyboardEvent, warn: console.warn, error: console.error };
let page: FakePage, keys: string[];
beforeEach(() => {
    page = new FakePage();
    keys = [];
    page.addEventListener('keydown', (event) => keys.push((event as FakeKey).key));
    outside.KeyboardEvent = FakeKey;
    console.warn = console.error = () => undefined;
});
afterEach(() => {
    outside.KeyboardEvent = before.KeyboardEvent;
    console.warn = before.warn;
    console.error = before.error;
});

describe('the mouse that a page holds', () => {
    test('two requests at the same time are one, and nothing counts as taken away', async () => {
        const lock = new PointerLock(page.canvas as any, page as any);
        let taken = 0;
        lock.onTakenAway.subscribe(() => taken++);
        const both = [lock.request({ unadjustedMovement: true }), lock.request()];
        page.grant();
        await Promise.all(both);
        expect([page.requests, taken, lock.isActive()]).toEqual([1, 0, true]);
        page.exitPointerLock();
        expect(taken).toBe(1);
        const again = lock.request();
        page.grant();
        await again;
        await lock.exit();
        expect([page.requests, taken]).toEqual([2, 1]);
    });
    test('a change without the mouse before it is no loss', async () => {
        const lock = new PointerLock(page.canvas as any, page as any);
        let taken = 0;
        lock.onTakenAway.subscribe(() => taken++);
        const first = lock.request();
        page.change();
        page.grant();
        await first;
        expect(taken).toBe(0);
    });
    test('a request after a refused one is a new one', async () => {
        const lock = new PointerLock(page.canvas as any, page as any);
        page.refuses = true;
        await expect(lock.request()).rejects.toThrow();
        page.refuses = false;
        const next = lock.request();
        page.grant();
        await next;
        expect(lock.isActive()).toBe(true);
    });
});

describe('the menu of a match', () => {
    test('is not opened by a page whose timers were held back until the player returned', async () => {
        const lock = new PointerLock(page.canvas as any, page as any), stop = passOnEscape(lock, page as any);
        const first = lock.request();
        page.grant();
        await first;
        page.leave();
        page.focused = true;
        await pause(160);
        expect(keys).toEqual([]);
        stop();
    });
    /** The whole way of the report: away, back, Esc closes the menu, then a click on the battlefield. */
    test('does not open again with the click after it has been closed', async () => {
        const quiet = new Proxy({}, { get: () => () => undefined });
        const lock = new PointerLock(page.canvas as any, page as any);
        const pointer = new Pointer(lock, quiet as any, page as any, page.canvas as any, { width: 800, height: 600 } as any, new BoxedVar(true));
        (pointer as any).listenForClicks = () => undefined;
        pointer.init();
        pointer.lock();
        page.click();
        page.grant();
        await pause(5);
        expect(lock.isActive()).toBe(true);
        for (let round = 0; round < 3; round++) {
            page.leave();
            page.focused = true;
            await pause(160);
            // The menu is open; the browser refuses the mouse because Esc is no click.
            pointer.unlock();
            page.refuses = true;
            pointer.lock();
            await pause(5);
            page.refuses = false;
            const { requests } = page;
            page.click();
            expect(page.requests).toBe(requests + 1);
            await pause(5);
            page.grant();
            await pause(160);
            expect([keys, lock.isActive()]).toEqual([[], true]);
        }
        // The key itself still opens it.
        page.exitPointerLock();
        await pause(160);
        expect(keys).toEqual(['Escape']);
        pointer.dispose();
    });
    test('has the mouse to itself when it opens while the browser is still thinking', async () => {
        const quiet = new Proxy({}, { get: () => () => undefined });
        const lock = new PointerLock(page.canvas as any, page as any);
        const pointer = new Pointer(lock, quiet as any, page as any, page.canvas as any, { width: 800, height: 600 } as any, new BoxedVar(true));
        (pointer as any).listenForClicks = () => undefined;
        pointer.init();
        pointer.lock();
        page.click();
        page.grant();
        await pause(5);
        pointer.unlock();
        await pause(5);
        pointer.lock();
        pointer.unlock();
        page.grant();
        await pause(160);
        expect([lock.isActive(), keys]).toEqual([false, []]);
        pointer.dispose();
    });
});
