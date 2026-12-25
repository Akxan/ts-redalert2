/** Seconds until the barrel is all the way back, and how long it stays there: one frame of its own at 30 fps. */
const BACK_SECONDS = 0.025;
const HOLD_SECONDS = 0.035;
/** Slide of a barrel: back at once, home without haste. */
export class Recoil {
    /** World units behind its place. */
    offset = 0;
    private age = 0;
    private slide = 0;
    private seconds = 0;
    get isHome(): boolean {
        return this.slide === 0;
    }
    /** @param seconds Until it is back in place */
    start(slide: number, seconds: number): void {
        this.slide = slide;
        this.seconds = seconds;
        this.age = 0;
        // Fast guns fire again before the barrel is home.
        this.offset = Math.min(slide, this.offset + slide * 0.5);
    }
    step(dt: number): void {
        if (this.slide === 0) {
            return;
        }
        this.age += dt;
        if (this.age < BACK_SECONDS + HOLD_SECONDS) {
            this.offset = Math.max(this.offset, this.slide * Math.min(1, this.age / BACK_SECONDS));
            return;
        }
        const home = Math.min(1, (this.age - BACK_SECONDS - HOLD_SECONDS) / this.seconds);
        this.offset = this.slide * (1 - home * home * (3 - 2 * home));
        if (home === 1) {
            this.reset();
        }
    }
    reset(): void {
        this.slide = this.offset = 0;
    }
}
