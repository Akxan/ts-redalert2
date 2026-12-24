import { EventDispatcher } from '../../util/event';
import { LocalPrefs, StorageKey } from '../../LocalPrefs';
const RETRY_MILLIS = 15000;
/** Address, bytes and digest of a file; the build makes the list, see build/packFiles.ts. */
export type PackFile = readonly [url: string, bytes: number, digest: string];
/**
 * Fetches the big files of a match one after the other while the player is in the menus. The match then finds them in
 * the cache of the browser. What has arrived is remembered, a new version of the game only fetches what has changed.
 */
export class PackDownload {
    private readonly arrived: Record<string, string>;
    private missing: readonly PackFile[];
    private readonly total: number;
    private current?: AbortController;
    private readonly _onProgress = new EventDispatcher<this, number>();
    /** Share of the bytes that are there. */
    get onProgress() {
        return this._onProgress.asEvent();
    }
    constructor(files: readonly PackFile[], private readonly localPrefs: LocalPrefs, private readonly request: typeof fetch = (...args) => fetch(...args), private readonly retryMillis = RETRY_MILLIS) {
        const before = this.readArrived(), isThere = ([url, , digest]: PackFile): boolean => before[url] === digest;
        this.missing = files.filter((file) => !isThere(file));
        // Files that this version of the game does not have any more are forgotten.
        this.arrived = Object.fromEntries(files.filter(isThere).map(([url, , digest]) => [url, digest]));
        this.total = sumBytes(files);
    }
    get isComplete(): boolean {
        return !this.missing.length;
    }
    get progress(): number {
        return this.total ? 1 - sumBytes(this.missing) / this.total : 1;
    }
    resume(): void {
        if (!this.current) {
            this.current = new AbortController();
            void this.run(this.current.signal);
        }
    }
    /** Leaves the line to the match at once. Of a picture or a sound the browser keeps what has arrived and later asks for the rest. */
    pause(): void {
        this.current?.abort();
        this.current = undefined;
    }
    private async run(signal: AbortSignal): Promise<void> {
        while (this.missing.length && !signal.aborted) {
            const file = this.missing[0], [url, , digest] = file;
            try {
                await this.fetchIntoCache(url, signal);
                this.missing = this.missingWithout(file);
                this.arrived[url] = digest;
                this.localPrefs.setItem(StorageKey.ArrivedPacks, JSON.stringify(this.arrived));
                this._onProgress.dispatch(this, this.progress);
            }
            catch (error) {
                if (signal.aborted) {
                    return;
                }
                console.warn('A file of the background download did not arrive, another one is next', error);
                this.missing = [...this.missingWithout(file), file];
                await new Promise((resolve) => setTimeout(resolve, this.retryMillis));
            }
        }
    }
    private missingWithout(file: PackFile): PackFile[] {
        return this.missing.filter((other) => other !== file);
    }
    private async fetchIntoCache(url: string, signal: AbortSignal): Promise<void> {
        const response = await this.request(url, { priority: 'low', signal });
        if (!response.ok) {
            throw new Error(`${url}: ${response.status}`);
        }
        // Only what has been read to the end is whole in the cache.
        await response.body!.pipeTo(new WritableStream());
    }
    private readArrived(): Record<string, string> {
        try {
            return JSON.parse(this.localPrefs.getItem(StorageKey.ArrivedPacks) ?? '{}');
        }
        catch {
            return {};
        }
    }
}
function sumBytes(files: readonly PackFile[]): number {
    return files.reduce((sum, [, bytes]) => sum + bytes, 0);
}
