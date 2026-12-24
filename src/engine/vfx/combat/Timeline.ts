/** Runs things a moment later. Has a fixed number of places, what does not fit is left out. */
export class Timeline {
    private seconds: number[] = [];
    private actions: (() => void)[] = [];
    constructor(private capacity: number) { }
    get count(): number {
        return this.actions.length;
    }
    after(seconds: number, action: () => void): void {
        if (seconds <= 0) {
            action();
        }
        else if (this.actions.length < this.capacity) {
            this.seconds.push(seconds);
            this.actions.push(action);
        }
    }
    update(dt: number): void {
        for (let i = 0; i < this.actions.length;) {
            this.seconds[i] -= dt;
            if (this.seconds[i] > 0) {
                i++;
                continue;
            }
            const action = this.actions[i];
            const last = this.actions.length - 1;
            this.actions[i] = this.actions[last];
            this.seconds[i] = this.seconds[last];
            this.actions.pop();
            this.seconds.pop();
            action();
        }
    }
    clear(): void {
        this.actions.length = this.seconds.length = 0;
    }
}
