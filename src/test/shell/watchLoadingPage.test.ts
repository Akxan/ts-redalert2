import { afterEach, beforeEach, expect, test } from 'bun:test';
import { watchLoadingPage } from '@/gui/shell/watchLoadingPage';

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
/** Only as much of a page as is looked at. */
class FakePlace {
    hasPage = false;
    hasPicture = false;
    querySelector(selector: string): unknown {
        return selector === '.loading-screen' && this.hasPage ? { querySelector: () => (this.hasPicture ? {} : null) } : null;
    }
}
let place: FakePlace, change: () => void, isWatching: boolean, log: string[], stop: () => void;
const before = { window: (globalThis as any).window, observer: (globalThis as any).MutationObserver };
beforeEach(() => {
    place = new FakePlace();
    log = [];
    (globalThis as any).window = globalThis;
    (globalThis as any).MutationObserver = class {
        constructor(callback: () => void) {
            change = callback;
        }
        observe(): void {
            isWatching = true;
        }
        disconnect(): void {
            isWatching = false;
        }
    };
    stop = watchLoadingPage(place as unknown as HTMLElement, { onPage: () => log.push('page'), onCovered: () => log.push('covered') });
});
afterEach(() => {
    stop();
    Object.assign(globalThis, { window: before.window, MutationObserver: before.observer });
});

test('the menu goes when the picture of the loading page has come in over it', async () => {
    change();
    expect(log).toEqual([]);
    place.hasPage = true;
    change();
    change();
    expect(log).toEqual(['page']);
    place.hasPicture = true;
    change();
    expect(isWatching).toBe(false);
    expect(log).toEqual(['page']);
    await wait(380);
    expect(log).toEqual(['page', 'covered']);
});

test('it does not lie over a match that has begun before the picture was there', () => {
    place.hasPage = true;
    change();
    place.hasPage = false;
    change();
    expect(log).toEqual(['page', 'covered']);
    expect(isWatching).toBe(false);
});

test('nothing happens any more once it has been stopped', async () => {
    place.hasPage = place.hasPicture = true;
    change();
    stop();
    await wait(380);
    expect(log).toEqual(['page']);
});
