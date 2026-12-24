import { describe, expect, test } from 'bun:test';
import { fillGaps } from '@/platform/fillGaps';

function createStorage(items: Record<string, string> = {}, refusesWriting = false) {
    const map = new Map(Object.entries(items));
    return {
        get length() { return map.size; },
        getItem: (key: string) => map.get(key) ?? null,
        setItem: (key: string, value: string) => {
            if (refusesWriting) {
                throw new DOMException('full', 'QuotaExceededError');
            }
            map.set(key, value);
        },
        removeItem: (key: string) => map.delete(key),
    };
}

/** Only what the module touches. */
function createPage({ documentParts = {}, storage = createStorage() as unknown }: { documentParts?: object; storage?: unknown } = {}): any {
    const root = {}, document = Object.assign(new EventTarget(), { documentElement: root }, documentParts);
    return {
        document, localStorage: storage, sessionStorage: createStorage(),
        AbortSignal: class { }, AbortController, DOMException, setTimeout,
    };
}

describe('storage', () => {
    test('stays as it is when it works', () => {
        const storage = createStorage(), page = createPage({ storage });
        fillGaps(page);
        expect(page.localStorage).toBe(storage);
        expect(storage.length).toBe(0);
    });

    test('is replaced when the browser refuses it', () => {
        const page = createPage();
        Object.defineProperty(page, 'localStorage', { configurable: true, get: () => { throw new DOMException('no', 'SecurityError'); } });
        fillGaps(page);
        page.localStorage.setItem('a', '1');
        page.localStorage.setItem('b', '2');
        expect([page.localStorage.getItem('a'), page.localStorage.length, page.localStorage.key(1), page.localStorage.getItem('c')]).toEqual(['1', 2, 'b', null]);
        page.localStorage.removeItem('a');
        expect(page.localStorage.getItem('a')).toBeNull();
        page.localStorage.clear();
        expect(page.localStorage.length).toBe(0);
    });

    test('is replaced when it takes nothing, but a full one keeps what is in it', () => {
        const empty = createPage({ storage: createStorage({}, true) }), full = createPage({ storage: createStorage({ a: '1' }, true) });
        fillGaps(empty);
        fillGaps(full);
        empty.localStorage.setItem('a', '2');
        expect([empty.localStorage.getItem('a'), full.localStorage.getItem('a')]).toEqual(['2', '1']);
    });

    test('of the larger kinds is missing instead of failing when it is only asked for', () => {
        const page = createPage(), kept = {};
        for (const name of ['caches', 'indexedDB']) {
            Object.defineProperty(page, name, { configurable: true, get: () => { throw new DOMException('no', 'SecurityError'); } });
        }
        fillGaps(page);
        expect([page.caches, page.indexedDB]).toEqual([undefined, undefined]);
        const open = Object.assign(createPage(), { caches: kept });
        fillGaps(open);
        expect(open.caches).toBe(kept);
    });

    test('is replaced when there is none', () => {
        const page = createPage({ storage: null });
        fillGaps(page);
        page.localStorage.setItem('a', '1');
        expect(page.localStorage.getItem('a')).toBe('1');
    });
});

describe('full screen', () => {
    test('is not touched when the browser knows the usual names, or has none at all', () => {
        const usual = createPage({ documentParts: { fullscreenEnabled: false, webkitFullscreenEnabled: true } }), none = createPage();
        fillGaps(usual);
        fillGaps(none);
        expect([usual.document.fullscreenEnabled, none.document.fullscreenEnabled]).toEqual([false, undefined]);
        expect(none.document.documentElement.requestFullscreen).toBeUndefined();
    });

    test('gets the usual names from those of old versions of Safari', async () => {
        const page = createPage({ documentParts: { webkitFullscreenEnabled: true, webkitFullscreenElement: null } }), { document } = page, root = document.documentElement;
        const seen: boolean[] = [];
        root.webkitRequestFullscreen = () => {
            document.webkitFullscreenElement = root;
            document.dispatchEvent(new Event('webkitfullscreenchange'));
        };
        document.webkitExitFullscreen = () => {
            document.webkitFullscreenElement = null;
            document.dispatchEvent(new Event('webkitfullscreenchange'));
        };
        fillGaps(page);
        document.addEventListener('fullscreenchange', () => seen.push(!!document.fullscreenElement));
        expect(document.fullscreenEnabled).toBe(true);
        await root.requestFullscreen();
        await document.exitFullscreen();
        expect(seen).toEqual([true, false]);
    });

    test('says when the browser refuses it', async () => {
        const page = createPage({ documentParts: { webkitFullscreenEnabled: true } }), { document } = page;
        document.documentElement.webkitRequestFullscreen = () => document.dispatchEvent(new Event('webkitfullscreenerror'));
        fillGaps(page);
        await expect(document.documentElement.requestFullscreen()).rejects.toThrow('refuses');
    });
});

test('a question to a server ends in time without AbortSignal.timeout', async () => {
    const page = createPage();
    fillGaps(page);
    const signal: AbortSignal = page.AbortSignal.timeout(5);
    expect(signal.aborted).toBe(false);
    await new Promise((resolve) => signal.addEventListener('abort', resolve));
    expect(signal.reason.name).toBe('TimeoutError');
});
