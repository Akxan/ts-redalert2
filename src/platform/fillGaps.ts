/** The names that Safari had for the full screen before version 16.4. */
interface WebKitDocument extends Document {
    readonly webkitFullscreenEnabled?: boolean;
    readonly webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?(): void;
}
interface WebKitElement extends HTMLElement {
    webkitRequestFullscreen?(): void;
}
type Page = Window & typeof globalThis;
type StorageName = 'localStorage' | 'sessionStorage';
/** Keeps things until the page is closed. */
export class MemoryStorage implements Storage {
    [name: string]: any;
    private readonly items = new Map<string, string>();
    get length(): number {
        return this.items.size;
    }
    key(index: number): string | null {
        return [...this.items.keys()][index] ?? null;
    }
    getItem(key: string): string | null {
        return this.items.get(String(key)) ?? null;
    }
    setItem(key: string, value: string): void {
        this.items.set(String(key), String(value));
    }
    removeItem(key: string): void {
        this.items.delete(String(key));
    }
    clear(): void {
        this.items.clear();
    }
}
/** A page that may not keep anything already gets an error when it asks for the storage. A full one can at least be read. */
function canUse(page: Page, name: StorageName): boolean {
    try {
        const storage = page[name];
        if (!storage.length) {
            storage.setItem('_r_probe', '1');
            storage.removeItem('_r_probe');
        }
        return true;
    }
    catch {
        return false;
    }
}
function replaceStorage(page: Page, name: StorageName): void {
    if (!canUse(page, name)) {
        console.warn(`The browser keeps nothing for this page: what goes into ${name} is gone when it is closed`);
        Object.defineProperty(page, name, { configurable: true, value: new MemoryStorage() });
    }
}
/** Libraries ask for a store without expecting an error for the question alone. What is forbidden is not there. */
function hideForbidden(page: Page, name: 'caches' | 'indexedDB'): void {
    try {
        if (page[name]) {
            return;
        }
    }
    catch {
        Object.defineProperty(page, name, { configurable: true, value: undefined });
    }
}
/** Full screen under the names that everybody has agreed on since. */
function nameFullScreen(document: WebKitDocument): void {
    const root = document.documentElement as WebKitElement;
    if (document.fullscreenEnabled !== undefined || !document.webkitFullscreenEnabled || !root.webkitRequestFullscreen) {
        return;
    }
    /** The old functions do not tell how it went, but send an event. */
    const change = (start: () => void): Promise<void> => new Promise((resolve, reject) => {
        const names = ['webkitfullscreenchange', 'webkitfullscreenerror'], end = ({ type }: Event): void => {
            names.forEach((name) => document.removeEventListener(name, end));
            if (type === names[0]) {
                resolve();
            }
            else {
                reject(new TypeError('The browser refuses the full screen'));
            }
        };
        names.forEach((name) => document.addEventListener(name, end));
        start();
    });
    Object.defineProperties(document, {
        fullscreenEnabled: { configurable: true, get: () => document.webkitFullscreenEnabled },
        fullscreenElement: { configurable: true, get: () => document.webkitFullscreenElement ?? null },
        exitFullscreen: { configurable: true, value: () => change(() => document.webkitExitFullscreen!()) },
    });
    root.requestFullscreen = () => change(() => root.webkitRequestFullscreen!());
    document.addEventListener('webkitfullscreenchange', () => document.dispatchEvent(new Event('fullscreenchange')));
}
function addTimeoutSignal(page: Page): void {
    page.AbortSignal.timeout ??= (millis) => {
        const controller = new page.AbortController();
        page.setTimeout(() => controller.abort(new page.DOMException('It took too long', 'TimeoutError')), millis);
        return controller.signal;
    };
}
/**
 * Gives older and stricter browsers what the rest of the game takes for granted. Has to run before everything else. A browser
 * that has it all stays as it is.
 */
export function fillGaps(page: Page = window): void {
    replaceStorage(page, 'localStorage');
    replaceStorage(page, 'sessionStorage');
    hideForbidden(page, 'caches');
    hideForbidden(page, 'indexedDB');
    nameFullScreen(page.document);
    addTimeoutSignal(page);
}
