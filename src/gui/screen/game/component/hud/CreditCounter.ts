export type CreditCue = "none" | "gain" | "loss";
const STEP_INTERVAL = 50;
const MIN_DURATION = 300;
const MAX_DURATION = 2000;
const SLOWEST_CHANGE = 5000;
const CUE_DURATION = 450;
/** Changes smaller than this are normal running costs and get no colour. */
const JUMP_SIZE = 100;
/** Runs the shown amount towards the real one, a step every 50 ms. */
export class CreditCounter {
    /** Shown amount. The fraction is how far the last wheel has turned. */
    value?: number;
    /** Set while the amount jumps, for the colour of the digits. */
    cue: CreditCue = "none";
    /** Direction the wheels are turning in, 0 when they rest. */
    direction = 0;
    private target?: number;
    private speed = 0;
    private lastUpdate?: number;
    private cueEnd = 0;
    constructor(initialValue?: number) {
        this.value = initialValue;
        this.target = initialValue;
    }
    /** Returns the direction of the step made at this moment, or 0. */
    update(now: number, credits: number): number {
        if (this.target !== credits) {
            const jump = credits - (this.target ?? credits);
            this.target = credits;
            const distance = Math.abs(credits - (this.value ?? 0));
            this.speed = distance / (MIN_DURATION + (MAX_DURATION - MIN_DURATION) * Math.min(1, distance / SLOWEST_CHANGE));
            if (Math.abs(jump) >= JUMP_SIZE) {
                this.cue = jump > 0 ? "gain" : "loss";
                this.cueEnd = now + CUE_DURATION;
            }
        }
        if (this.cue !== "none" && now >= this.cueEnd) {
            this.cue = "none";
        }
        if (this.lastUpdate !== undefined && now - this.lastUpdate < STEP_INTERVAL) {
            return 0;
        }
        const elapsed = this.lastUpdate === undefined ? 0 : now - this.lastUpdate;
        this.lastUpdate = now;
        if (this.value === undefined) {
            this.value = 0;
            return 0;
        }
        const distance = credits - this.value;
        this.direction = Math.sign(distance);
        if (distance) {
            const step = this.speed * elapsed;
            this.value = Math.abs(distance) > step ? this.value + this.direction * step : credits;
        }
        return this.direction;
    }
}
