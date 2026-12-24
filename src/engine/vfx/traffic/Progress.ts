/**
 * Something that grows from frame to frame: a way, a time, an angle. It meets evenly spaced
 * marks exactly once each, however it is cut into frames:
 * `for (let mark = way.first(step); mark <= way.last(step); mark++)`.
 */
export class Progress {
    private before: number;
    constructor(private now: number = 0) {
        this.before = now;
    }
    get length(): number {
        return this.now - this.before;
    }
    advance(amount: number): void {
        this.before = this.now;
        this.now += amount;
    }
    first(step: number): number {
        return Math.floor(this.before / step) + 1;
    }
    last(step: number): number {
        return Math.floor(this.now / step);
    }
    /** Where in this frame the mark lies, 0 = start and 1 = end. */
    share(mark: number, step: number): number {
        return Math.min(1, Math.max(0, (mark * step - this.before) / this.length));
    }
}
