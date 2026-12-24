import { AddressLimits } from './AddressLimits';

/** Room for many players behind one address who open the page at the same time. */
const BURST = 3000;
const PER_SECOND = 50;
const WAIT_MILLIS = 1000;
const MAX_WAITING = 200;

/** Slows down who asks without end, so that the matches of the others keep their rhythm. */
export class RequestBrake {
    private readonly limits = new AddressLimits(BURST, PER_SECOND);
    private waiting = 0;

    /** Counts a request; false when there were too many. */
    admits(address: string): boolean {
        return this.limits.take(address, Date.now());
    }

    /** Answers at once or, after too many requests, later. When too many wait already the line is cut. */
    pass(address: string, answer: () => void, cut: () => void): void {
        if (this.admits(address)) {
            answer();
        }
        else if (this.waiting < MAX_WAITING) {
            this.waiting++;
            setTimeout(() => {
                this.waiting--;
                answer();
            }, WAIT_MILLIS);
        }
        else {
            cut();
        }
    }

    forgetOld(now: number): void {
        this.limits.forgetOld(now);
    }
}
