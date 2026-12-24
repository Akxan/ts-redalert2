import { readPack, type PackData } from './readPack';
export interface PackRequest {
    /** Absolute address. */
    folder: string;
    name: string;
}
export interface PackResponse {
    name: string;
    pack?: PackData;
    error?: string;
}
/** A pack takes up to half a second of a processor. More at a time need much memory. */
const MOST_WORKERS = 3;
/** Milliseconds without work after which the workers go. */
const LINGER = 15000;
interface Job extends PackRequest {
    resolve(pack: PackData): void;
    reject(error: Error): void;
}
interface Helper {
    worker: Worker;
    job?: Job;
}
/** Reads and unpacks packs away from the main thread, so that the picture does not stop meanwhile. */
export class PackReader {
    private readonly queue: Job[] = [];
    private helpers: Helper[] = [];
    private canWork = typeof Worker !== 'undefined';
    private rest?: ReturnType<typeof setTimeout>;
    read(folder: string, name: string): Promise<PackData> {
        if (!this.canWork) {
            return readPack(folder, name);
        }
        clearTimeout(this.rest);
        return new Promise((resolve, reject) => {
            this.queue.push({ folder: new URL(folder, document.baseURI).href, name, resolve, reject });
            this.next();
        });
    }
    private next(): void {
        const { queue, helpers } = this;
        while (queue.length) {
            const helper = helpers.find(({ job }) => !job) ?? (helpers.length < this.findRoom() ? this.hire() : undefined);
            if (!helper) {
                return;
            }
            const { folder, name } = helper.job = queue.shift()!;
            helper.worker.postMessage({ folder, name } satisfies PackRequest);
        }
        if (helpers.every(({ job }) => !job)) {
            this.rest = setTimeout(() => this.dismiss(), LINGER);
        }
    }
    private findRoom(): number {
        return Math.max(1, Math.min(MOST_WORKERS, (navigator.hardwareConcurrency || 2) - 1));
    }
    private hire(): Helper {
        const worker = new Worker(new URL('./packWorker.ts', import.meta.url), { type: 'module' });
        const helper: Helper = { worker };
        worker.onmessage = ({ data: { pack, error } }: MessageEvent<PackResponse>) => {
            const { job } = helper;
            helper.job = undefined;
            if (pack) {
                job?.resolve(pack);
            }
            else {
                job?.reject(new Error(error));
            }
            this.next();
        };
        // Old browsers have workers, but not of this kind: the main thread does their work.
        worker.onerror = (event) => {
            event.preventDefault();
            this.canWork = false;
            const jobs = [...this.helpers.map(({ job }) => job).filter((job) => !!job), ...this.queue.splice(0)];
            this.dismiss();
            for (const { folder, name, resolve, reject } of jobs) {
                readPack(folder, name).then(resolve, reject);
            }
        };
        this.helpers.push(helper);
        return helper;
    }
    private dismiss(): void {
        this.helpers.forEach(({ worker }) => worker.terminate());
        this.helpers = [];
    }
}
