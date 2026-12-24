/** Places in a row of a limited length: who needs some gets the first free ones that lie side by side. */
export class Room {
    /** Free places, from the first to the last. */
    private readonly holes: { first: number; count: number }[];
    constructor(private size: number) {
        this.holes = [{ first: 0, count: size }];
    }
    get isEmpty(): boolean {
        return this.holes[0]?.count === this.size;
    }
    /** Nothing is taken from here on. */
    get end(): number {
        const last = this.holes[this.holes.length - 1];
        return last && last.first + last.count === this.size ? last.first : this.size;
    }
    /** @returns The first of so many places, -1 if there is no room for them */
    take(count: number): number {
        if (!count) {
            return 0;
        }
        const index = this.holes.findIndex((hole) => hole.count >= count);
        if (index < 0) {
            return -1;
        }
        const hole = this.holes[index], { first } = hole;
        hole.first += count;
        hole.count -= count;
        if (!hole.count) {
            this.holes.splice(index, 1);
        }
        return first;
    }
    give(first: number, count: number): void {
        const { holes } = this;
        if (!count) {
            return;
        }
        let index = holes.findIndex((hole) => hole.first > first);
        index = index < 0 ? holes.length : index;
        holes.splice(index, 0, { first, count });
        // Holes beside each other are one.
        for (const at of [index, index - 1]) {
            const hole = holes[at], next = holes[at + 1];
            if (hole && next && hole.first + hole.count === next.first) {
                hole.count += next.count;
                holes.splice(at + 1, 1);
            }
        }
    }
    /** Adds free places at the end. */
    grow(size: number): void {
        const { end } = this, first = this.size;
        this.size = size;
        if (end < first) {
            this.holes[this.holes.length - 1].count += size - first;
        }
        else {
            this.holes.push({ first, count: size - first });
        }
    }
}
