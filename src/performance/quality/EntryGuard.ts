import { EffectsQuality, ViewMode } from './VisualQuality';
interface Memory {
    getItem(key: string): string | null | undefined;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
interface Picture {
    readonly view: { value: ViewMode };
    readonly effects: { value: EffectsQuality };
}
/** Stands in the memory of the browser from the moment a battlefield is prepared until it has been seen for a while. */
export const ENTRY_KEY = '_r_entering';
/** Whoever closes the page sooner has changed his mind; whoever waited longer has given up. */
export const PATIENCE_MILLIS = 25000;
/** Milliseconds for which a match has to be seen before its picture counts as one that this computer can draw. */
export const PROOF_MILLIS = 8000;
/**
 * A graphics driver that chokes on the battlefield takes the whole page with it, so that nobody is left to tell. The next attempt of the same
 * browser notices that the last one never came to its end, and draws the match in the light way.
 */
export class EntryGuard {
    private since = 0;
    constructor(private readonly memory: Memory = localStorage) { }
    /** @returns whether the picture was made lighter because the last attempt never got through */
    ease({ view, effects }: Picture): boolean {
        const hasFailed = !!this.read();
        this.forget();
        if (!hasFailed || view.value === ViewMode.Classic && effects.value === EffectsQuality.Low) {
            return false;
        }
        view.value = ViewMode.Classic;
        effects.value = EffectsQuality.Low;
        return true;
    }
    begin(): void {
        this.since = Date.now();
        try {
            this.memory.setItem(ENTRY_KEY, String(this.since));
        }
        catch {
            // Without a memory nobody can be warned.
        }
        globalThis.addEventListener?.('pagehide', this.handleHide);
    }
    /** The battlefield was seen, or the player has left in the usual way. */
    readonly end = (): void => {
        globalThis.removeEventListener?.('pagehide', this.handleHide);
        this.forget();
    };
    private readonly handleHide = (): void => {
        if (Date.now() - this.since < PATIENCE_MILLIS) {
            this.end();
        }
    };
    private read(): string | null | undefined {
        try {
            return this.memory.getItem(ENTRY_KEY);
        }
        catch {
            return undefined;
        }
    }
    private forget(): void {
        try {
            this.memory.removeItem(ENTRY_KEY);
        }
        catch {
            // It was never written then.
        }
    }
}
