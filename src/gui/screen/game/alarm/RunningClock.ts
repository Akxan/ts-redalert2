/** A picture that took longer was no picture of the running match, the window was hidden for example. */
const LONGEST_PICTURE = 250;
const STANDSTILL = 0.01;
/** Counts the time that a match has been running before the eyes of the player, whatever its speed. Pauses do not count. */
export class RunningClock {
    /** Milliseconds. */
    time = 0;
    private lastPicture?: number;
    constructor(private readonly game: { readonly speed: { readonly value: number } }) { }
    /** For every picture. */
    update(now: number): void {
        const elapsed = Math.min(LONGEST_PICTURE, now - (this.lastPicture ?? now));
        this.lastPicture = now;
        if (this.game.speed.value > STANDSTILL) {
            this.time += elapsed;
        }
    }
}
