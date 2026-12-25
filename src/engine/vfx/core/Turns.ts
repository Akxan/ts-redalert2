/** What changes no faster than this looks the same on every screen. A little below the seconds of a frame at 60 Hz. */
const ENOUGH = 1 / 62;
/** How much of the last frame goes into the usual length of one: a single slow frame changes nothing. */
const SHARE = 0.08;
const MOST_ROUNDS = 4;
/**
 * On a screen that shows 120 pictures a second there is half the time for each of them, and debris, dust and tracks do not need that many steps.
 * Whoever can wait has a turn sixty times a second at least, one half of them in this frame and the other half in the next one. Up to 100 Hz
 * everybody has a turn in every frame.
 */
export class Turns {
    private usual = ENOUGH;
    private frame = 0;
    private rounds = 1;
    /** @param isUrgent Something has happened in this frame that everybody has to see */
    advance(realDt: number, isUrgent = false): void {
        if (realDt > 0) {
            this.usual += (Math.min(2 * this.usual, realDt) - this.usual) * SHARE;
        }
        this.frame++;
        this.rounds = isUrgent ? 1 : Math.min(MOST_ROUNDS, Math.max(1, Math.floor(ENOUGH / this.usual + 0.35)));
    }
    /** @param group Those with the same number have their turn together */
    has(group: number): boolean {
        return this.rounds === 1 || (this.frame + group) % this.rounds === 0;
    }
}
