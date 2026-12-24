/** What the map is doing: it flies, only its clouds and ships move, nothing moves at all, or the graphics card is not ready yet. */
export type Pace = 'flying' | 'resting' | 'still' | 'busy';
/** The clock of the browser, or another one for tests. */
export interface ClockHost {
    requestAnimationFrame(callback: (now: number) => void): number;
    cancelAnimationFrame(request: number): void;
    setTimeout(callback: () => void, millis: number): number;
    clearTimeout(timer: number): void;
}
/** After a pause of the browser nothing jumps further than in this time. */
const LONGEST = 400;
/** The next picture of the screen comes about so long after it has been asked for. */
const AHEAD = 10;
/**
 * Asks for the pictures of the map: as many as the screen shows while the camera flies, few while it rests, one after a change when
 * nothing may move. A hidden page gets none, because the browser does not call then.
 */
export class MapClock {
    /** Least time between two pictures. */
    flying = 12;
    resting = 66;
    private request = 0;
    private timer = 0;
    private last = 0;
    private isRunning = false;
    private isWoken = false;
    /** @param draw Gets the time since the last picture, and says how it goes on */
    constructor(private readonly draw: (millis: number) => Pace, private readonly host: ClockHost = window as unknown as ClockHost) { }
    start(): void {
        this.isRunning = true;
        this.wake();
    }
    stop(): void {
        this.isRunning = false;
        this.isWoken = false;
        this.host.cancelAnimationFrame(this.request);
        this.host.clearTimeout(this.timer);
        this.request = this.timer = 0;
    }
    /** Something has changed: the next picture comes at once. */
    wake(): void {
        this.isWoken = true;
        this.ask();
    }
    private readonly ask = (): void => {
        this.host.clearTimeout(this.timer);
        this.timer = 0;
        if (this.isRunning && !this.request) {
            this.request = this.host.requestAnimationFrame(this.tick);
        }
    };
    private readonly tick = (now: number): void => {
        this.request = 0;
        const millis = now - this.last;
        if (millis >= 0 && millis < this.flying) {
            return this.ask();
        }
        this.isWoken = false;
        const pace = this.draw(Math.min(LONGEST, Math.max(0, millis)));
        if (pace !== 'busy') {
            this.last = now;
        }
        if (pace === 'flying' || pace === 'busy' || this.isWoken) {
            this.ask();
        }
        else if (pace === 'resting' && this.isRunning) {
            this.timer = this.host.setTimeout(this.ask, this.resting - AHEAD);
        }
    };
}
