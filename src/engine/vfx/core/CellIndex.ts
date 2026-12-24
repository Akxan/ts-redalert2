/** Finds numbered things by their place on the ground without looking at all of them. */
export class CellIndex {
    private cells = new Map<number, number[]>();
    constructor(private size: number) { }
    add(index: number, x: number, z: number): void {
        const key = this.getKey(Math.floor(x / this.size), Math.floor(z / this.size));
        const cell = this.cells.get(key);
        if (cell) {
            cell.push(index);
        }
        else {
            this.cells.set(key, [index]);
        }
    }
    /** @param x Same place as when it was added */
    remove(index: number, x: number, z: number): void {
        const key = this.getKey(Math.floor(x / this.size), Math.floor(z / this.size));
        const cell = this.cells.get(key);
        const at = cell?.indexOf(index) ?? -1;
        if (cell && at >= 0) {
            cell[at] = cell[cell.length - 1];
            cell.pop();
            if (!cell.length) {
                this.cells.delete(key);
            }
        }
    }
    /** Everything in the cells that a square around the place touches, as a new list. */
    near(x: number, z: number, reach: number): number[] {
        const found: number[] = [];
        for (let cx = Math.floor((x - reach) / this.size); cx <= Math.floor((x + reach) / this.size); cx++) {
            for (let cz = Math.floor((z - reach) / this.size); cz <= Math.floor((z + reach) / this.size); cz++) {
                const cell = this.cells.get(this.getKey(cx, cz));
                if (cell) {
                    found.push(...cell);
                }
            }
        }
        return found;
    }
    private getKey(cx: number, cz: number): number {
        return cx * 65536 + cz;
    }
}
