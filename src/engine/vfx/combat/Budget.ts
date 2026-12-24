/** Limits how many things of one kind exist at the same time. */
export class Budget {
    private ends: number[] = [];
    private time = 0;
    /** @param limit Can be changed at any time */
    constructor(public limit: number) { }
    update(dt: number): void {
        this.time += dt;
    }
    /** Takes a place for some seconds. False if all of them are taken. */
    take(seconds: number): boolean {
        for (let i = 0; i < this.limit; i++) {
            if (!(this.ends[i] > this.time)) {
                this.ends[i] = this.time + seconds;
                return true;
            }
        }
        return false;
    }
}
