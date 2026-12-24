const MAX_ENTRIES = 260;
interface Entry {
    time: number;
    run: () => void;
}
interface Repeated {
    /** Counts down to 0. */
    left: number;
    seconds: number;
    perSecond: number;
    due: number;
    run: (progress: number) => void;
}
/** Things that happen a moment later. Bounded, because nothing runs while the browser tab is hidden. */
export class Schedule {
    private entries: Entry[] = [];
    private repeated: Repeated[] = [];
    private time = 0;
    /** Seconds since the start. */
    get now(): number {
        return this.time;
    }
    get count(): number {
        return this.entries.length + this.repeated.length;
    }
    after(seconds: number, run: () => void): void {
        if (this.count < MAX_ENTRIES) {
            this.entries.push({ time: this.time + seconds, run });
        }
    }
    /** Runs something again and again from now on. It is told which share of the time has passed. */
    during(seconds: number, perSecond: number, run: (progress: number) => void): void {
        if (this.count < MAX_ENTRIES && perSecond > 0) {
            this.repeated.push({ left: seconds, seconds, perSecond, due: 1, run });
        }
    }
    update(dt: number): void {
        this.time += dt;
        const due = this.entries.filter((entry) => entry.time <= this.time);
        if (due.length) {
            this.entries = this.entries.filter((entry) => entry.time > this.time);
            due.forEach((entry) => entry.run());
        }
        for (const entry of this.repeated.slice()) {
            entry.left -= dt;
            entry.due += Math.min(dt, 0.1) * entry.perSecond;
            for (; entry.due >= 1; entry.due--) {
                entry.run(Math.min(1, 1 - entry.left / entry.seconds));
            }
        }
        this.repeated = this.repeated.filter((entry) => entry.left > 0);
    }
    clear(): void {
        this.entries.length = 0;
        this.repeated.length = 0;
    }
}
