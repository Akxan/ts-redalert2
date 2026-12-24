const FLASH_TIME = 90;
const HOLD_TIME = 260;
const STEP_TIME = 45;
/** The part of a health bar that has just been lost. It flashes, stays for a moment and is then used up from its end. */
export class HealthChip {
    private top = 0;
    private startTime?: number;
    get isRunning(): boolean {
        return this.startTime !== undefined;
    }
    /** Tells the chip that the bar went down from `previous` to a lower number of pips. */
    hit(previous: number, now: number): void {
        this.top = Math.max(previous, this.isRunning ? this.top : 0);
        this.startTime = now;
    }
    stop(): void {
        this.startTime = undefined;
    }
    isFlashing(now: number): boolean {
        return this.startTime !== undefined && now - this.startTime < FLASH_TIME;
    }
    /** How many pips above the current ones still show the loss. */
    getSize(current: number, now: number): number {
        if (this.startTime === undefined) {
            return 0;
        }
        const usedUp = Math.max(0, Math.ceil((now - this.startTime - FLASH_TIME - HOLD_TIME) / STEP_TIME));
        const size = this.top - usedUp - current;
        if (size <= 0) {
            this.stop();
            return 0;
        }
        return size;
    }
}
