/** Finds numbers from 0 on by three other whole numbers. Much quicker than a map whose keys are put together from them. */
export class NumberTable {
    private keys: Int32Array;
    /** -1 = free. */
    private values: Int32Array;
    private mask: number;
    private count = 0;
    /** @param expected About so many numbers will be in it */
    constructor(expected: number) {
        const room = 1 << Math.ceil(Math.log2(Math.max(16, expected * 2)));
        this.mask = room - 1;
        this.keys = new Int32Array(room * 3);
        this.values = new Int32Array(room).fill(-1);
    }
    /** -1 if there is none. */
    get(a: number, b: number, c: number): number {
        return this.values[this.locate(a, b, c)];
    }
    /** Takes the place of what was there before. */
    set(a: number, b: number, c: number, value: number): void {
        this.put(this.locate(a, b, c), a, b, c, value);
    }
    /** What is already there, or -1 and from now on `value`. */
    add(a: number, b: number, c: number, value: number): number {
        const at = this.locate(a, b, c), known = this.values[at];
        if (known < 0) {
            this.put(at, a, b, c, value);
        }
        return known;
    }
    private put(at: number, a: number, b: number, c: number, value: number): void {
        const { keys, values } = this, isNew = values[at] < 0;
        keys[at * 3] = a;
        keys[at * 3 + 1] = b;
        keys[at * 3 + 2] = c;
        values[at] = value;
        if (isNew && ++this.count * 2 > this.mask) {
            this.grow();
        }
    }
    private locate(a: number, b: number, c: number): number {
        const { keys, values, mask } = this;
        let hash = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b) ^ Math.imul(c, 0xc2b2ae35);
        hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
        let at = (hash ^ (hash >>> 13)) & mask;
        while (values[at] >= 0 && (keys[at * 3] !== a || keys[at * 3 + 1] !== b || keys[at * 3 + 2] !== c)) {
            at = (at + 1) & mask;
        }
        return at;
    }
    private grow(): void {
        const { keys, values } = this, room = values.length * 2;
        this.mask = room - 1;
        this.keys = new Int32Array(room * 3);
        this.values = new Int32Array(room).fill(-1);
        this.count = 0;
        for (let i = 0; i < values.length; i++) {
            if (values[i] >= 0) {
                this.set(keys[i * 3], keys[i * 3 + 1], keys[i * 3 + 2], values[i]);
            }
        }
    }
}
