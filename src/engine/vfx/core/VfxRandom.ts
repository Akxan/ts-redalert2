/** Own generator, so that effects never draw from the random source of the match. */
export class VfxRandom {
    private state: number;
    constructor(seed: number = Math.floor(Math.random() * 0xffffffff)) {
        this.state = seed | 0;
    }
    static fromName(name: string): VfxRandom {
        let hash = 0x811c9dc5;
        for (let i = 0; i < name.length; i++) {
            hash = Math.imul(hash ^ name.charCodeAt(i), 0x01000193);
        }
        return new VfxRandom(hash);
    }
    next(): number {
        const state = (this.state = (this.state + 0x6d2b79f5) | 0);
        let t = Math.imul(state ^ (state >>> 15), state | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    range(min: number, max: number): number {
        return min + (max - min) * this.next();
    }
    /** Whole number between min and max, both included. */
    int(min: number, max: number): number {
        return min + Math.floor(this.next() * (max - min + 1));
    }
    /** Between -amount and +amount. */
    spread(amount: number): number {
        return (this.next() * 2 - 1) * amount;
    }
    chance(probability: number): boolean {
        return this.next() < probability;
    }
    sign(): number {
        return this.next() < 0.5 ? -1 : 1;
    }
    pick<T>(items: readonly T[]): T {
        return items[Math.floor(this.next() * items.length)];
    }
    /** Rounds up or down at random so that fractions are right on average. */
    round(value: number): number {
        const whole = Math.floor(value);
        return whole + (this.next() < value - whole ? 1 : 0);
    }
}
