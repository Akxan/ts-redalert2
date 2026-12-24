/** Allows a number of things per second, with some in reserve for a sudden need. */
export class Budget {
    private left: number;
    constructor(private reserve: number, private perSecond: number) {
        this.left = reserve;
    }
    resize(reserve: number, perSecond: number): void {
        this.left = Math.min(reserve, this.left + Math.max(0, reserve - this.reserve));
        this.reserve = reserve;
        this.perSecond = perSecond;
    }
    refill(seconds: number): void {
        this.left = Math.min(this.reserve, this.left + this.perSecond * seconds);
    }
    take(amount: number = 1): boolean {
        if (this.left < amount) {
            return false;
        }
        this.left -= amount;
        return true;
    }
}
