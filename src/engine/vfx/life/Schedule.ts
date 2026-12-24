interface Job {
    left: number;
    interval: number;
    repeats: number;
    action: () => void;
}
const MAX_JOBS = 96;
/** Things that happen a moment later. Limited, so that a busy match cannot pile them up. */
export class Schedule {
    private jobs: Job[] = [];
    get count(): number {
        return this.jobs.length;
    }
    after(seconds: number, action: () => void): void {
        this.repeat(seconds, 0, 1, action);
    }
    /** Runs `action` a number of times, first after `delay` seconds. */
    repeat(delay: number, interval: number, repeats: number, action: () => void): void {
        if (repeats > 0 && this.jobs.length < MAX_JOBS) {
            this.jobs.push({ left: delay, interval, repeats, action });
        }
    }
    update(dt: number): void {
        for (let i = this.jobs.length - 1; i >= 0; i--) {
            const job = this.jobs[i];
            job.left -= dt;
            if (job.left <= 0) {
                job.left += job.interval;
                if (--job.repeats <= 0) {
                    this.jobs.splice(i, 1);
                }
                job.action();
            }
        }
    }
    clear(): void {
        this.jobs.length = 0;
    }
}
