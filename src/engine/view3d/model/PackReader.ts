import { readPack, type PackData, type PackOrder } from './readPack';
export interface PackRequest {
    id: number;
    order: PackOrder;
}
export interface PackResponse {
    id: number;
    pack?: PackData;
    error?: string;
}
const MOST_WORKERS = 3;
/** Files that are on their way at the same time: most of the time a small one is waiting for the network. */
const MOST_FILES = 8;
/** Bytes of them all together. An opened pack needs up to ten times as much. */
const MOST_BYTES = 10e6;
/** Milliseconds without work after which the workers go. */
const LINGER = 15000;
interface Job extends PackRequest {
    bytes: number;
    resolve(pack: PackData): void;
    reject(error: Error): void;
}
interface Helper {
    worker: Worker;
    readonly jobs: Map<number, Job>;
}
/** Fetches and opens packs away from the main thread, so that the picture does not stop meanwhile. */
export class PackReader {
    private readonly queue: Job[] = [];
    private helpers: Helper[] = [];
    private canWork = typeof Worker !== 'undefined';
    private rest?: ReturnType<typeof setTimeout>;
    private nextId = 0;
    private files = 0;
    private bytes = 0;
    /** @param bytes Size of the file, as far as it is known */
    read(order: PackOrder, bytes = 0): Promise<PackData> {
        clearTimeout(this.rest);
        return new Promise((resolve, reject) => {
            this.queue.push({ id: this.nextId++, order, bytes, resolve, reject });
            this.next();
        });
    }
    private next(): void {
        const { queue } = this;
        while (queue.length && this.files < MOST_FILES && (!this.files || this.bytes + queue[0].bytes <= MOST_BYTES)) {
            const job = queue.shift()!;
            this.files++;
            this.bytes += job.bytes;
            this.start(job);
        }
        if (!this.files) {
            this.rest = setTimeout(() => this.dismiss(), LINGER);
        }
    }
    private start(job: Job): void {
        if (!this.canWork) {
            readPack(job.order).then(job.resolve, job.reject).finally(() => this.finish(job));
            return;
        }
        const helper = this.findHelper();
        helper.jobs.set(job.id, job);
        helper.worker.postMessage({ id: job.id, order: job.order } satisfies PackRequest);
    }
    private finish({ bytes }: Job): void {
        this.files--;
        this.bytes -= bytes;
        this.next();
    }
    /** Whoever has the least to do. */
    private findHelper(): Helper {
        const { helpers } = this, room = Math.max(1, Math.min(MOST_WORKERS, (navigator.hardwareConcurrency || 2) - 1));
        const idle = helpers.find(({ jobs }) => !jobs.size);
        return idle ?? (helpers.length < room ? this.hire() : helpers.reduce((best, helper) => helper.jobs.size < best.jobs.size ? helper : best));
    }
    private hire(): Helper {
        const worker = new Worker(new URL('./packWorker.ts', import.meta.url), { type: 'module' });
        const helper: Helper = { worker, jobs: new Map() };
        worker.onmessage = ({ data: { id, pack, error } }: MessageEvent<PackResponse>) => {
            const job = helper.jobs.get(id);
            if (!job) {
                return;
            }
            helper.jobs.delete(id);
            if (pack) {
                job.resolve(pack);
            }
            else {
                job.reject(new Error(error));
            }
            this.finish(job);
        };
        // Old browsers have workers, but not of this kind: the main thread does their work.
        worker.onerror = (event) => {
            event.preventDefault();
            this.canWork = false;
            const jobs = this.helpers.flatMap((one) => [...one.jobs.values()]);
            this.dismiss();
            jobs.forEach((job) => this.start(job));
        };
        this.helpers.push(helper);
        return helper;
    }
    private dismiss(): void {
        this.helpers.forEach(({ worker }) => worker.terminate());
        this.helpers = [];
    }
}
