const MAX_JOBS = 24;
/** For cutting in every frame. A single step can take a little longer. */
const FRAME_MILLISECONDS = 2;
/** Work in small steps, it can wait for the next frame after each of them. */
export type Steps<T> = Generator<undefined, T | undefined, undefined>;
/**
 * What was cut out of the pictures of each type, once per type. It is best prepared before it is needed,
 * bit by bit between the frames. Whoever needs it at once gets it if this second has not seen too many already.
 */
export class ArtCache {
    private ready = new Map<string, unknown>();
    private jobs = new Map<string, Steps<unknown>>();
    private credit: number;
    /** @param perSecond Types that may be cut at once per second, 0 for devices that would stall */
    constructor(public perSecond: number, private now: () => number = () => performance.now()) {
        this.credit = perSecond;
    }
    prepare(type: string, cut: () => Steps<unknown>): void {
        if (!this.ready.has(type) && !this.jobs.has(type) && this.jobs.size < MAX_JOBS) {
            this.jobs.set(type, cut());
        }
    }
    /** @param isCheap Does not count, for pictures that are only copied */
    get<T>(type: string, cut: () => Steps<T>, isCheap: boolean = false): T | undefined {
        this.prepare(type, cut);
        if (this.jobs.has(type) && (isCheap || this.credit >= 1)) {
            this.credit -= isCheap ? 0 : 1;
            while (this.jobs.has(type)) {
                this.work(type);
            }
        }
        return this.peek(type);
    }
    /** Whatever is ready, without cutting anything. */
    peek<T>(type: string): T | undefined {
        return this.ready.get(type) as T | undefined;
    }
    update(seconds: number): void {
        this.credit = Math.min(this.perSecond, this.credit + seconds * this.perSecond);
        const end = this.now() + FRAME_MILLISECONDS;
        while (this.jobs.size && this.now() < end) {
            this.work(this.jobs.keys().next().value!);
        }
    }
    private work(type: string): void {
        try {
            const { done, value } = this.jobs.get(type)!.next();
            if (done) {
                this.finish(type, value);
            }
        }
        catch (error) {
            // The files of a player can be broken in any way. Such a type goes without pieces and is not tried again.
            console.warn(`No pieces of "${type}"`, error);
            this.finish(type, undefined);
        }
    }
    private finish(type: string, art: unknown): void {
        this.jobs.delete(type);
        this.ready.set(type, art);
    }
}
