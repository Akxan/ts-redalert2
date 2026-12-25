/** What is small changes no faster than this, on any screen. A little below the seconds of a frame at 60 Hz. */
const ENOUGH = 1 / 62;
/** How much of the last frame goes into the usual length of one: a single slow frame changes nothing. */
const SHARE = 0.08;
const MOST_ROUNDS = 4;
const GROUPS = 2;
/**
 * On a screen that shows 120 pictures a second there is half the time for each of them, and small debris does not need that many steps.
 * It has a turn sixty times a second at least, one group in this frame and the other one in the next, and is shown on its way from one step to
 * the next one in every frame. Up to 100 pictures a second, those that are really drawn, everybody has a turn in each of them. Whatever is large
 * or watched never waits for a turn.
 */
export class Turns {
    private usual = ENOUGH;
    private frame = 0;
    private rounds = 1;
    private readonly hasTurn = Array<boolean>(GROUPS).fill(true);
    private readonly shares = Array<number>(GROUPS).fill(1);
    /** What is added to it in each frame, so that it is 1 just before the next step. */
    private readonly parts = Array<number>(GROUPS).fill(1);
    /**
     * Once per picture that is drawn.
     * @param isUrgent Something has happened in this frame that everybody has to see
     */
    advance(realDt: number, isUrgent = false): void {
        if (realDt > 0) {
            this.usual += (Math.min(2 * this.usual, realDt) - this.usual) * SHARE;
        }
        const before = this.rounds, rounds = isUrgent ? 1 : Math.min(MOST_ROUNDS, Math.max(1, Math.floor(ENOUGH / this.usual + 0.35)));
        this.rounds = rounds;
        this.frame++;
        for (let group = 0; group < GROUPS; group++) {
            const late = (this.frame + group) % rounds, hasTurn = this.hasTurn[group] = !late || rounds !== before;
            if (hasTurn) {
                this.parts[group] = 1 / (rounds - late);
            }
            this.shares[group] = Math.min(1, (hasTurn ? 0 : this.shares[group]) + this.parts[group]);
        }
    }
    has(group: number): boolean {
        return this.hasTurn[group];
    }
    /** Share of the way from the step before the last one to the last one at which it has to be shown in this frame, 1 = all of it. */
    share(group: number): number {
        return this.shares[group];
    }
}
