/** Rounds of the way per time constant after which nine tenths of it are done. */
const MOST = 3.9;
/** Closer than this it has arrived. */
const CLOSE = 1e-3;
/** A number on its way to a goal: it starts and stops softly, whatever the frame rate is, and changes its mind without a jump. */
export class Ease {
    value = 0;
    private speed = 0;
    /** @param seconds Until nine tenths of the way are done */
    constructor(private readonly seconds: number) { }
    get isAtRest(): boolean {
        return !this.value && !this.speed;
    }
    step(goal: number, dt: number, seconds = this.seconds): number {
        const rate = MOST / seconds, off = this.value - goal, carry = (this.speed + rate * off) * dt, keep = Math.exp(-rate * dt);
        this.speed = (this.speed - rate * carry) * keep;
        this.value = goal + (off + carry) * keep;
        if (Math.abs(this.value - goal) < CLOSE && Math.abs(this.speed) < CLOSE * 10) {
            this.value = goal;
            this.speed = 0;
        }
        return this.value;
    }
    reset(): void {
        this.value = this.speed = 0;
    }
}
