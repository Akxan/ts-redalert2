/** People in the picture from which on they take turns, and from which on less often. */
const MANY = 70, HUNDREDS = 160;
/** Share of them that has to be left so that they go on taking turns: a few who come and go must not change everybody again and again. */
const LEFT = 0.8;
/** Seconds that a frame may take for them to wait for a second one: below 25 pictures per second somebody would see it. */
const FAST = 1 / 70;
/**
 * Hundreds of people who are 14 pixels tall: nobody sees whether a leg moves 40 or 120 times in a second. So each of them is only worked out
 * in every second or third frame, never all in the same one, and goes straight ahead in between.
 */
export class Crowd {
    /** Everybody has his turn after so many frames. */
    turns = 1;
    private frame = 0;
    private seen = 0;
    /** A new frame. @param isSmall They are so small in it */
    begin(isSmall: boolean, dt: number): void {
        this.turns = !isSmall || this.seen < MANY * (this.turns > 1 ? LEFT : 1) ? 1 : this.seen < HUNDREDS || dt > FAST ? 2 : 3;
        this.seen = 0;
        this.frame++;
    }
    /** One of them is in the picture. */
    count(): void {
        this.seen++;
    }
    /** @param number Any number of his own */
    isTurnOf(number: number): boolean {
        return this.turns === 1 || (this.frame + number) % this.turns === 0;
    }
}
