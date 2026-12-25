const SECONDS = 0.045;
/** A machine gun must not turn its target into a strobe light. */
const PAUSE_HEAVY = 0.35;
const PAUSE_LIGHT = 1.2;
/** Lights up a unit for one or two frames when it is hit. */
export class HitFlash {
    private left = 0;
    private pause = 0;
    /** @param show Lights the drawn unit up, 0 takes it back */
    constructor(private readonly show: (amount: number) => void) { }
    /** Whether it lights up or waits until it may do so again. */
    get isBusy(): boolean {
        return this.pause > 0;
    }
    start(heavy: boolean): void {
        if (this.pause <= 0) {
            this.left = SECONDS;
            this.pause = heavy ? PAUSE_HEAVY : PAUSE_LIGHT;
            this.show(heavy ? 0.75 : 0.35);
        }
    }
    step(dt: number): void {
        if (this.pause > 0) {
            this.pause -= dt;
            if (this.left > 0) {
                this.left -= dt;
                if (this.left <= 0) {
                    this.show(0);
                }
            }
        }
    }
    reset(): void {
        if (this.left > 0) {
            this.show(0);
        }
        this.left = this.pause = 0;
    }
}
