import { CancellationTokenSource, OperationCanceledError } from '@puzzl/core/lib/async/cancellation';
import type { VirtualFile } from '@/data/vfs/VirtualFile';
import { photograph, type MapPicture } from '@/gui/screen/mainMenu/mapSel/mapPhotos';
import type { ReplayMeta } from '@/gui/replay/ReplayMeta';
import type { ReplayManager } from '@/gui/ReplayManager';
import { readReplay, type ReplayDetails } from './readReplay';
/** At the same time. A map may have to come over a network, and the next recording must not wait for it. */
const AT_ONCE = 2;
const whenIdle = (): Promise<unknown> => new Promise((resolve) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(resolve, { timeout: 200 }) : setTimeout(resolve, 16)));
/** Looks into the recordings one after the other while the player already reads their list, first into the one that is chosen. */
export class ReplayShelf {
    /** `null`: it cannot be read. */
    private readonly details = new Map<string, ReplayDetails | null>();
    private readonly photos = new Map<string, MapPicture | null>();
    private readonly begun = new Set<string>();
    private replays: readonly ReplayMeta[] = [];
    private chosen?: ReplayMeta;
    private source?: CancellationTokenSource;
    private running = 0;
    /** @param onNews Something more is known */
    constructor(private readonly manager: Pick<ReplayManager, 'loadSerializedReplay'>, private readonly loadMap: (fileName: string, token: unknown) => Promise<VirtualFile>, private readonly onNews: () => void) { }
    detailsOf(replay: ReplayMeta): ReplayDetails | null | undefined {
        return this.details.get(replay.id);
    }
    /** Of the whole battlefield. Only for recordings that were chosen once. */
    photoOf(details: ReplayDetails | null | undefined): MapPicture | null | undefined {
        return details?.opts && this.photos.get(details.opts.mapName);
    }
    look(replays: readonly ReplayMeta[], chosen?: ReplayMeta): void {
        this.source ??= new CancellationTokenSource();
        [this.replays, this.chosen] = [replays, chosen];
        for (; this.running < AT_ONCE && this.nextJob(false); ) {
            this.running++;
            void this.work(this.source);
        }
    }
    stop(): void {
        this.source?.cancel();
        this.source = undefined;
        this.begun.clear();
        this.running = 0;
        this.replays = [];
        this.chosen = undefined;
    }
    /** What to do next: the chosen recording, its map, all others. */
    private nextJob(begins = true): (() => Promise<void>) | undefined {
        const { chosen, details, photos, begun } = this, map = chosen && details.get(chosen.id)?.opts?.mapName;
        const isOpen = (key: string): boolean => !begun.has(key), wants = (replay: ReplayMeta): boolean => !details.has(replay.id) && isOpen(replay.id);
        const begin = (key: string, job: () => Promise<void>) => {
            begins && begun.add(key);
            return job;
        };
        if (map && !photos.has(map) && isOpen(map)) {
            return begin(map, () => this.photograph(map));
        }
        const next = chosen && wants(chosen) ? chosen : this.replays.find(wants);
        return next && begin(next.id, () => this.read(next));
    }
    private async work(source: CancellationTokenSource): Promise<void> {
        for (let job; source === this.source && (job = this.nextJob()); ) {
            await job();
            if (source === this.source) {
                this.onNews();
                await whenIdle();
            }
        }
        if (source === this.source) {
            this.running--;
        }
    }
    private async read(replay: ReplayMeta): Promise<void> {
        let details: ReplayDetails | null = null;
        try {
            details = await readReplay(await this.manager.loadSerializedReplay(replay));
        }
        catch (error) {
            console.warn(`The recording "${replay.name}" cannot be read`, error);
        }
        this.details.set(replay.id, details);
        this.begun.delete(replay.id);
    }
    private async photograph(map: string): Promise<void> {
        let photo: MapPicture | null = null;
        try {
            photo = photograph(await this.loadMap(map, this.source?.token));
        }
        catch (error) {
            if (error instanceof OperationCanceledError) {
                return;
            }
            console.warn(`No picture of the map "${map}"`, error);
        }
        this.photos.set(map, photo);
        this.begun.delete(map);
    }
}
