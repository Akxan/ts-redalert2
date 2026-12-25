import { getVisualQuality } from '@/performance/quality/QualityManager';
import { getScreenRate, type ScreenRate } from './ScreenRate';
/** What a machine and its player want, see `QualityManager`. */
interface Pace {
    /** Milliseconds between two pictures of the match, 0 for as many as the screen shows. */
    readonly frameGoal: number;
}
/** So far the number of pictures may be from the wanted one before it changes. */
const UNDECIDED = 0.6;
/** Longest milliseconds between two pictures that still are a smooth match: a screen with 120 may show every second one. */
const SMOOTH = 17.5;
/** Share of the pictures of a fast screen that may get lost before every second one looks better, and that must be over for so many seconds. */
const TOO_MANY_LOST = 0.25, SHORT_AFTER = 3;
/** Work per picture as a share of a refresh with which all of them are tried again, after so many seconds, doubled by every failed try. */
const ROOM = 0.8, WHOLE_AFTER = 5, MAX_FAILURES = 5;
/** Longer pauses are no slow pictures. */
const PAUSE = 250;
/**
 * Leaves out pictures of the screen so that a match shows no more of them than wanted. Always the same number: a limit of 60 on a
 * screen with 144 shows every second one, because pictures that stay for two and three refreshes in turn look like stuttering.
 * For the same reason a machine that comes nowhere near the 120 or 144 of its screen shows every second one, steadily.
 */
export class FramePacer {
    private last = -Infinity;
    private wanted = 1;
    private since?: number;
    private shown = 0;
    private work = 0;
    private seconds = 0;
    private failures = 0;
    constructor(private readonly screen: ScreenRate = getScreenRate(), private readonly pace: Pace = getVisualQuality()) { }
    /**
     * Once per refresh of the screen.
     * @param work Milliseconds that the last picture took, of the processor or the graphics card, whichever was longer. Undefined if nobody knows.
     * @returns whether this one gets a new picture
     */
    take(timestamp: number, work?: number): boolean {
        const { screen, pace: { frameGoal } } = this, gap = screen.gap ?? 1000 / 60, wanted = frameGoal / gap;
        // On a screen with 75 a limit of 30 lies between two and three, and nobody should see it change its mind.
        if (Math.abs(wanted - this.wanted) > UNDECIDED) {
            this.wanted = Math.max(1, Math.round(wanted));
        }
        const mayBeShort = work !== undefined && frameGoal > 0 && this.wanted === 1 && 2 * gap <= SMOOTH;
        if (!mayBeShort) {
            screen.isShort = false;
            this.since = undefined;
        }
        const every = screen.every = screen.isShort ? 2 : this.wanted;
        // Half a refresh of tolerance, and a clock that was set back starts anew.
        if (every > 1 && timestamp >= this.last && timestamp - this.last < (every - 0.5) * gap) {
            return false;
        }
        const pause = timestamp - this.last;
        this.last = timestamp;
        if (mayBeShort) {
            this.judge(timestamp, pause, gap, work);
        }
        return true;
    }
    private judge(timestamp: number, pause: number, gap: number, work: number): void {
        const { screen } = this;
        if (this.since === undefined || !(pause > 0 && pause < PAUSE)) {
            this.since = timestamp;
            this.shown = this.work = 0;
            return;
        }
        this.shown++;
        this.work += work;
        const passed = timestamp - this.since;
        if (passed < 1000) {
            return;
        }
        const isTrue = screen.isShort ? this.work < ROOM * gap * this.shown : this.shown * gap < (1 - TOO_MANY_LOST) * passed;
        this.seconds = isTrue ? this.seconds + 1 : 0;
        this.since = timestamp;
        this.shown = this.work = 0;
        if (this.seconds < (screen.isShort ? WHOLE_AFTER * 2 ** this.failures : SHORT_AFTER)) {
            return;
        }
        if (!screen.isShort) {
            this.failures = Math.min(MAX_FAILURES, this.failures + 1);
        }
        screen.isShort = !screen.isShort;
        this.seconds = 0;
    }
}
