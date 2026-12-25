/** Pixels of a wheel that bring the battlefield twice as close: four levels of the zoom. */
const WHEEL_PER_DOUBLING = 360;
/** Two fingers that tap are not quite still either, in pixels. */
const SLIP = 10;
interface Finger {
    readonly clientX: number;
    readonly clientY: number;
}
/** Two fingers that move apart or together, told as the way of a wheel. A tablet has no other means to zoom. */
export class Pinch {
    private distance = 0;
    private isResting = true;
    begin(fingers: ArrayLike<Finger>): void {
        this.distance = measure(fingers);
        this.isResting = true;
    }
    /** @returns How far a wheel would have been turned since the last call, negative when the fingers move apart */
    read(fingers: ArrayLike<Finger>): number {
        const before = this.distance, now = measure(fingers);
        if (!before || !now) {
            this.begin(fingers);
            return 0;
        }
        if (this.isResting && Math.abs(now - before) < SLIP) {
            return 0;
        }
        this.isResting = false;
        this.distance = now;
        return -WHEEL_PER_DOUBLING * Math.log2(now / before);
    }
}
function measure({ 0: first, 1: second }: ArrayLike<Finger>): number {
    return first && second ? Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY) : 0;
}
