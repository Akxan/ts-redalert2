/** The scroll rates of the options are pixels for each of so many steps per second. */
const STEPS_PER_SECOND = 60;
/** Time in which about two thirds of a change of speed are done, in seconds. */
const EASING = 0.045;
/** Pictures of a tab in the background do not count in full, in seconds. */
const LONGEST_FRAME = 0.1;
/** Slower than this counts as standing still, in pixels per step. */
const STANDSTILL = 0.05;
interface Vector {
    x: number;
    y: number;
}
/** Speed of the view. It grows and fades softly, and the way is the same on screens of every refresh rate. */
export class ScrollSpeed {
    private x = 0;
    private y = 0;
    private lastTime?: number;
    isStill(): boolean {
        return !this.x && !this.y;
    }
    /**
     * @param wanted Speed to reach, in pixels per step
     * @param time Milliseconds
     * @returns The way since the last picture in pixels
     */
    advance(wanted: Vector, time: number): Vector {
        const seconds = Math.min(LONGEST_FRAME, Math.max(0, time - (this.lastTime ?? time)) / 1000);
        this.lastTime = time;
        const lag = Math.exp(-seconds / EASING);
        // The exact way below the curve of the speed, or a slow screen would scroll less far than a fast one.
        const eased = EASING * (1 - lag);
        const way = {
            x: (wanted.x * seconds + (this.x - wanted.x) * eased) * STEPS_PER_SECOND,
            y: (wanted.y * seconds + (this.y - wanted.y) * eased) * STEPS_PER_SECOND,
        };
        this.x = wanted.x + (this.x - wanted.x) * lag;
        this.y = wanted.y + (this.y - wanted.y) * lag;
        if (!wanted.x && !wanted.y && Math.hypot(this.x, this.y) < STANDSTILL) {
            this.x = this.y = 0;
        }
        return way;
    }
    stop(): void {
        this.x = this.y = 0;
        this.lastTime = undefined;
    }
}
