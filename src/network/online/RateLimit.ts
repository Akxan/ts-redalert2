/** Allows bursts up to a limit and a steady rate in the long run. Times are milliseconds of any steady clock. */
export class RateLimit {
    private available: number;
    private refilledAt?: number;

    constructor(private readonly burst: number, private readonly perSecond: number) {
        this.available = burst;
    }

    isFull(now: number): boolean {
        this.refill(now);
        return this.available === this.burst;
    }

    /** Takes the cost if it is available; otherwise nothing is taken and the caller has to refuse. */
    take(cost: number, now: number): boolean {
        this.refill(now);
        if (cost > this.available) {
            return false;
        }
        this.available -= cost;
        return true;
    }

    private refill(now: number): void {
        const elapsed = Math.max(0, now - (this.refilledAt ?? now));
        this.refilledAt = now;
        this.available = Math.min(this.burst, this.available + elapsed / 1000 * this.perSecond);
    }
}
