import { afterEach, beforeEach, expect, test } from 'bun:test';
import { watchLoadingPage } from '@/gui/shell/watchLoadingPage';

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
/** Only as much of a page as is looked at. */
class FakePlace {
    hasPage = false;
    hasPicture = false;
    readonly picture = { opacity: '0' };
    querySelector(selector: string): unknown {
        return selector === '.loading-screen' && this.hasPage ? { querySelector: () => (this.hasPicture ? this.picture : null) } : null;
    }
}
let place: FakePlace, change: () => void, isWatching: boolean, log: string[], stop: () => void;
const NAMES = ['window', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame'], before = Object.fromEntries(NAMES.map((name) => [name, (globalThis as any)[name]]));
/** The browser paints: everybody who has asked for the next picture is called. */
let asked: (() => void)[] = [];
const paint = (): void => asked.splice(0).forEach((call) => call());
beforeEach(() => {
    place = new FakePlace();
    log = [];
    asked = [];
    Object.assign(globalThis, {
        window: globalThis,
        getComputedStyle: (element: unknown) => element,
        requestAnimationFrame: (call: () => void) => asked.push(call),
        cancelAnimationFrame: () => (asked = []),
    });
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
    Object.assign(globalThis, before);
});

test('the menu goes when the picture of the loading page has come in over it', () => {
    change();
    expect(log).toEqual([]);
    place.hasPage = true;
    change();
    change();
    expect(log).toEqual(['page']);
    place.hasPicture = true;
    change();
    change();
    paint();
    place.picture.opacity = '0.5';
    paint();
    expect(log).toEqual(['page']);
    place.picture.opacity = '1';
    paint();
    expect(log).toEqual(['page', 'covered']);
    expect(isWatching).toBe(false);
    paint();
    expect(log).toEqual(['page', 'covered']);
});

test('however long the computer stands still, the menu does not go before the picture can be seen', async () => {
    place.hasPage = place.hasPicture = true;
    change();
    await wait(400);
    expect(log).toEqual(['page']);
    paint();
    expect(log).toEqual(['page']);
    place.picture.opacity = '1';
    paint();
    expect(log).toEqual(['page', 'covered']);
});

test('a match that begins while the picture still comes in is not covered either', () => {
    place.hasPage = place.hasPicture = true;
    change();
    paint();
    place.hasPage = false;
    change();
    paint();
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

test('nothing happens any more once it has been stopped', () => {
    place.hasPage = place.hasPicture = true;
    change();
    stop();
    place.picture.opacity = '1';
    paint();
    expect(log).toEqual(['page']);
});
