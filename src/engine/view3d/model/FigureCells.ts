import { Sight, type ViewArea } from '../camera/ViewArea';
/** Edge of a cell in world units: four tiles. */
const EDGE = 1024;
/** Something with a place on the map. */
export interface Standing {
    /** Its middle. */
    x: number;
    y: number;
    z: number;
    /** World units that it and its shadow reach from there. */
    radius: number;
    /** Can it or its shadow be seen? */
    isNear: boolean;
    /** Where it stands, and its number there. */
    cell?: Cell;
    at: number;
}
interface Cell {
    readonly column: number;
    readonly row: number;
    readonly things: Standing[];
    /** Everything in it lies between these heights, and nothing reaches further. */
    low: number;
    high: number;
    radius: number;
    /** What could be seen of it when it was looked at last. */
    sight: Sight;
}
const middle = { x: 0, y: 0, z: 0 };
/** Knows what can be seen. What rests is only looked at when the view moves, and then as a rule a whole cell of the map at once. */
export class FigureCells<T extends Standing> {
    private readonly cells = new Map<string, Cell>();
    private readonly list: Cell[] = [];
    private version = -1;
    /** @param onSight Hears of everything that comes into view or goes out of it because the view has moved */
    constructor(private readonly onSight: (thing: T) => void) { }
    /** Call it for something new and for everything that has moved. It finds out whether that can be seen. */
    put(thing: T, area: ViewArea): void {
        const column = Math.floor(thing.x / EDGE), row = Math.floor(thing.z / EDGE);
        let { cell } = thing;
        if (cell?.column !== column || cell.row !== row) {
            this.take(thing);
            cell = thing.cell = this.getCell(column, row);
            thing.at = cell.things.push(thing) - 1;
        }
        cell.low = Math.min(cell.low, thing.y);
        cell.high = Math.max(cell.high, thing.y);
        cell.radius = Math.max(cell.radius, thing.radius);
        thing.isNear = area.isNear(thing, thing.radius);
        const sight = thing.isNear ? Sight.All : Sight.None;
        if (cell.things.length === 1) {
            cell.sight = sight;
        }
        else if (cell.sight !== sight) {
            cell.sight = Sight.Part;
        }
    }
    take(thing: T): void {
        const { cell, at } = thing;
        if (!cell) {
            return;
        }
        const { things } = cell, last = things.pop()!;
        if (last !== thing) {
            things[at] = last;
            last.at = at;
        }
        thing.cell = undefined;
        if (!things.length) {
            forgetSize(cell);
        }
    }
    /** Call it when everything that has moved is at its place. */
    look(area: ViewArea): void {
        if (area.version === this.version) {
            return;
        }
        this.version = area.version;
        for (const cell of this.list) {
            if (!cell.things.length) {
                continue;
            }
            middle.x = (cell.column + 0.5) * EDGE;
            middle.y = (cell.low + cell.high) / 2;
            middle.z = (cell.row + 0.5) * EDGE;
            const sight = area.look(middle, EDGE / 2, (cell.high - cell.low) / 2, cell.radius);
            if (sight === Sight.Part) {
                this.lookAtEach(cell, area);
            }
            else if (sight !== cell.sight) {
                this.changeAll(cell, sight === Sight.All);
            }
            cell.sight = sight;
        }
    }
    private changeAll({ things }: Cell, isNear: boolean): void {
        for (const thing of things) {
            if (thing.isNear !== isNear) {
                thing.isNear = isNear;
                this.onSight(thing as T);
            }
        }
    }
    private lookAtEach(cell: Cell, area: ViewArea): void {
        // Whatever was higher or larger may be gone by now.
        forgetSize(cell);
        for (const thing of cell.things) {
            cell.low = Math.min(cell.low, thing.y);
            cell.high = Math.max(cell.high, thing.y);
            cell.radius = Math.max(cell.radius, thing.radius);
            const isNear = area.isNear(thing, thing.radius);
            if (thing.isNear !== isNear) {
                thing.isNear = isNear;
                this.onSight(thing as T);
            }
        }
    }
    private getCell(column: number, row: number): Cell {
        const key = `${column},${row}`;
        let cell = this.cells.get(key);
        if (!cell) {
            cell = { column, row, things: [], low: Infinity, high: -Infinity, radius: 0, sight: Sight.None };
            this.cells.set(key, cell);
            this.list.push(cell);
        }
        return cell;
    }
}
function forgetSize(cell: Cell): void {
    cell.low = Infinity;
    cell.high = -Infinity;
    cell.radius = 0;
}
