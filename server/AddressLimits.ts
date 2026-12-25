import { RateLimit } from '@/network/online/RateLimit';

/** The same rate limit for every address. */
export class AddressLimits {
    private readonly limits = new Map<string, RateLimit>();

    constructor(private readonly burst: number, private readonly perSecond: number) { }

    /** Counts one try; false when there were too many. */
    take(address: string, now: number): boolean {
        let limit = this.limits.get(address);
        if (!limit) {
            this.limits.set(address, limit = new RateLimit(this.burst, this.perSecond));
        }
        return limit.take(1, now);
    }

    forget(address: string): void {
        this.limits.delete(address);
    }

    /** An address that was quiet long enough has all its tries back. */
    forgetOld(now: number): void {
        this.limits.forEach((limit, address) => limit.isFull(now) && this.limits.delete(address));
    }
}
