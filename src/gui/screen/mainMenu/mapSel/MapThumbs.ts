import type { CancellationToken } from '@puzzl/core/lib/async/cancellation';
import { CancellationTokenSource } from '@puzzl/core/lib/async/cancellation';
import type { VirtualFile } from '@/data/vfs/VirtualFile';
import { photograph } from './mapPhotos';
const WIDTH = 96, HEIGHT = 54;
/** Files that are fetched at the same time. They may come over a network, and the large photo must not wait for them. */
const AT_ONCE = 3;
/** Finished ones stay as long as the program is open; a map whose picture could not be made has none. */
const pictures = new Map<string, HTMLCanvasElement | undefined>();
const whenIdle = (): Promise<unknown> => new Promise((resolve) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(resolve, { timeout: 300 }) : setTimeout(resolve, 16)));
/** Small pictures of maps for the rows of lists. They are made while nothing else is to be done, and only those that are in view. */
export class MapThumbs {
    private readonly wishes = new Map<string, Set<() => void>>();
    private readonly source = new CancellationTokenSource();
    private running = 0;
    constructor(private readonly load: (fileName: string, cancellationToken: CancellationToken) => Promise<VirtualFile>) { }
    static get(fileName: string): HTMLCanvasElement | undefined {
        return pictures.get(fileName);
    }
    /** Another file has this name now. */
    static forget(fileName: string): void {
        pictures.delete(fileName);
    }
    /** @returns Takes the wish back: the row is out of view again */
    want(fileName: string, onReady: () => void): () => void {
        if (pictures.has(fileName)) {
            onReady();
            return () => undefined;
        }
        const wishes = this.wishes.get(fileName) ?? new Set();
        this.wishes.set(fileName, wishes.add(onReady));
        while (this.running < AT_ONCE && this.running < this.wishes.size) {
            this.running++;
            void this.work();
        }
        return () => {
            wishes.delete(onReady);
            if (!wishes.size && this.wishes.get(fileName) === wishes) {
                this.wishes.delete(fileName);
            }
        };
    }
    stop(): void {
        this.wishes.clear();
        this.source.cancel();
    }
    private readonly begun = new Set<string>();
    private async work(): Promise<void> {
        for (let fileName; (fileName = [...this.wishes.keys()].find((name) => !this.begun.has(name))) !== undefined;) {
            this.begun.add(fileName);
            let picture: HTMLCanvasElement | undefined;
            try {
                const file = await this.load(fileName, this.source.token);
                await whenIdle();
                if (this.source.token.isCancelled()) {
                    break;
                }
                picture = photograph(file, WIDTH, HEIGHT).picture;
            }
            catch (error) {
                if (this.source.token.isCancelled()) {
                    break;
                }
                // The row stays without a picture. Whoever chooses the map hears why it does not come.
                console.warn(`[MapThumbs] No picture of "${fileName}"`, error);
            }
            this.begun.delete(fileName);
            pictures.set(fileName, picture);
            const wishes = this.wishes.get(fileName);
            this.wishes.delete(fileName);
            wishes?.forEach((onReady) => onReady());
        }
        this.running--;
    }
}
