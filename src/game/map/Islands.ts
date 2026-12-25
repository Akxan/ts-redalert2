import type { GraphNode } from '@/util/Graph';
type Node = GraphNode<{ islandId?: number }>;
/** Cells that a search goes on by before the next one has its turn. */
const TURN = 32;
/** A search that spreads over connected cells. */
interface Search {
    /** Cells that it has found, and those of them beside which it has not looked yet. */
    readonly found: Node[];
    readonly open: Node[];
    /** Old numbers of what it has found. */
    readonly numbers: Set<number>;
    /** The search that it has met. */
    metBy?: Search;
}
/**
 * Numbers of the pieces of ground between which there is no way. To count all of them anew takes milliseconds for every kind of unit,
 * which does not matter for a building now and then, but does while cliffs fall. Here only the surroundings of a change are looked at:
 * searches start there and go on until it is clear which pieces hang together. The same pieces come out, only their numbers differ.
 */
export class Islands {
    /** Pieces that have grown together: a number and the one that counts instead. */
    private readonly joined = new Map<number, number>();
    /** @param next First number that is still free */
    constructor(private next: number) { }
    find(number: number | undefined): number | undefined {
        let other;
        while (number !== undefined && (other = this.joined.get(number)) !== undefined) {
            number = other;
        }
        return number;
    }
    /**
     * Ways have changed.
     * @param cells All cells with new ways, those that have lost one and their present neighbours. New ones have no number yet
     */
    repair(cells: Iterable<Node>): void {
        const searches: Search[] = [], owners = new Map<Node, Search>();
        for (const cell of cells) {
            if (!owners.has(cell)) {
                const search: Search = { found: [], open: [], numbers: new Set() };
                searches.push(search);
                this.add(search, cell, owners);
            }
        }
        // New ways only begin here. After this round all pieces that have grown together know of each other.
        for (const search of searches) {
            const [cell] = search.found;
            search.open.shift();
            this.look(findOwner(search), cell, owners);
        }
        for (let growing = searches; growing.length; growing = findUndecided(searches)) {
            for (const search of growing) {
                for (let i = 0; i < TURN && !search.metBy && search.open.length; i++) {
                    this.look(search, search.open.pop(), owners);
                }
            }
        }
        for (const { found, open, numbers, metBy } of searches) {
            if (metBy) {
                continue;
            }
            // Who has seen all of a piece counts it as a new one. What is left of an old piece keeps its number.
            const [number, ...others] = open.length ? numbers : [this.next++];
            others.forEach((other) => this.joined.set(other, number));
            for (const { data } of found) {
                if (!open.length || data.islandId === undefined) {
                    data.islandId = number;
                }
            }
        }
    }
    private add(search: Search, cell: Node, owners: Map<Node, Search>): void {
        const number = this.find(cell.data.islandId);
        owners.set(cell, search);
        search.found.push(cell);
        search.open.push(cell);
        if (number !== undefined) {
            search.numbers.add(number);
        }
    }
    /** Looks at what is beside a cell. */
    private look(search: Search, cell: Node, owners: Map<Node, Search>): void {
        for (const neighbor of cell.neighbors) {
            const first = owners.get(neighbor), owner = first && findOwner(first);
            if (!owner) {
                this.add(search, neighbor, owners);
            }
            else if (owner !== search) {
                owner.found.forEach((cell) => search.found.push(cell));
                owner.open.forEach((cell) => search.open.push(cell));
                owner.numbers.forEach((number) => search.numbers.add(number));
                owner.metBy = search;
            }
        }
    }
}
function findOwner(search: Search): Search {
    while (search.metBy) {
        search = search.metBy;
    }
    return search;
}
/** Searches that have to go on: of those that have not seen everything only one may be left for every old number. */
function findUndecided(searches: readonly Search[]): Search[] {
    const growing = searches.filter(({ metBy, open }) => !metBy && open.length), counts = new Map<number, number>();
    growing.forEach(({ numbers }) => numbers.forEach((number) => counts.set(number, (counts.get(number) ?? 0) + 1)));
    return growing.filter(({ numbers }) => !numbers.size || [...numbers].some((number) => counts.get(number) > 1));
}
