/** Close enough to the speed that is wanted. */
const CLOSE = 0.004;
/** One step on a way that takes a fixed time. */
export const approach = (from: number, to: number, step: number): number => from + Math.min(step, Math.max(-step, to - from));
/** Shares 0..1 of such a way, with a soft beginning and a soft end. */
export function ease(share: number): number {
    const x = Math.min(1, Math.max(0, share));
    return x * x * (3 - 2 * x);
}
/**
 * The time of one machine. Switched on it gathers speed, switched off it runs down, and it goes on where it has stopped:
 * nothing that turns jumps back to the place where it was built.
 */
export class WorkClock {
    private current?: number;
    /**
     * @param time Seconds it begins with. Machines of one kind get different ones, or all of them keep step
     * @param gathering Time constant in seconds until it is at full speed, @param stopping the same until it stands still
     */
    constructor(private seconds = 0, private readonly gathering = 0.7, private readonly stopping = 1.4) { }
    /** Seconds it has worked, those at half the speed count half. */
    get time(): number {
        return this.seconds;
    }
    /** Share of the full speed. */
    get speed(): number {
        return this.current ?? 0;
    }
    /** @param goal Share of the full speed that is wanted. The first one it has already: nobody saw the beginning. @param dt Seconds, any number of them */
    run(goal: number, dt: number): void {
        const behind = (this.current ?? goal) - goal, constant = behind < 0 ? this.gathering : this.stopping, left = Math.exp(-dt / constant);
        this.seconds += goal * dt + behind * constant * (1 - left);
        this.current = Math.abs(behind * left) < CLOSE ? goal : goal + behind * left;
    }
}
