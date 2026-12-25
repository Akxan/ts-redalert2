import { QueryType, type UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { idleUnits } from "@/engine/renderable/entity/pip/idleUnits";
import type { RosterCamera } from "./RosterCamera";
import type { RosterKind } from "./UnitRoster";
/** Milliseconds between two clicks that belong together, the same as for the keys of the groups. */
export const DOUBLE_CLICK_TIME = 400;
type Selection = Pick<UnitSelectionHandler, "getHash" | "getSelectedUnits" | "selectSingleUnit" | "selectMultipleUnits" | "toggleSelection">;
interface Click {
    name: string;
    time: number;
    /** There was another one shortly before. */
    isRepeated: boolean;
}
/** The units of one kind, one after the other. */
interface Tour {
    name: string;
    last: any;
    readonly visited: Set<any>;
    /** Of the selection that the last click has left behind. */
    hash: number;
}
interface Visit {
    unit: any;
    time: number;
    hash: number;
}
/**
 * What clicks on the tiles select: a single click one unit after the other, a double click all of the kind on the whole map.
 * Everything goes through the selection that the mouse and the keys use as well.
 */
export class RosterClicks {
    private lastClick?: Click;
    private tour?: Tour;
    private visit?: Visit;
    constructor(private readonly selection: Selection, private readonly camera: Pick<RosterCamera, "getDistance" | "sees" | "lookAt">) { }
    /** @returns False when all units of the kind are out of reach */
    click(kind: RosterKind, isAdding: boolean, time: number): boolean {
        const { name, units } = kind, { lastClick } = this;
        const isRepeated = lastClick?.name === name && time - lastClick.time < DOUBLE_CLICK_TIME;
        this.lastClick = { name, time, isRepeated };
        this.visit = undefined;
        if (!units.length) {
            return false;
        }
        if (!isRepeated) {
            this.selectOne(kind, isAdding, time);
        }
        else if (!lastClick!.isRepeated) {
            this.selection.selectMultipleUnits(units, { queryType: QueryType.OnMap }, !isAdding);
        }
        // More quick clicks change nothing: nobody wants to lose what the first two have selected.
        return true;
    }
    /** The view waits until it is clear that no double click follows. */
    update(time: number): void {
        const { visit } = this;
        if (visit && time - visit.time >= DOUBLE_CLICK_TIME) {
            this.visit = undefined;
            if (visit.hash === this.selection.getHash() && !this.camera.sees(visit.unit)) {
                this.camera.lookAt(visit.unit);
            }
        }
    }
    private selectOne(kind: RosterKind, isAdding: boolean, time: number): void {
        if (isAdding) {
            const selected = new Set(this.selection.getSelectedUnits());
            const unit = this.findNearest(kind.units.filter((other) => !selected.has(other)));
            if (unit) {
                this.selection.toggleSelection(unit);
            }
            return;
        }
        const tour = this.getTour(kind), unit = this.findNext(tour, kind.units);
        this.selection.selectSingleUnit(unit);
        tour.visited.add(tour.last = unit);
        tour.hash = this.selection.getHash();
        this.visit = { unit, time, hash: tour.hash };
    }
    /** It goes on where it was, as long as nobody has selected anything else meanwhile. */
    private getTour({ name, units }: RosterKind): Tour {
        const { tour } = this;
        if (tour?.name === name && tour.hash === this.selection.getHash()) {
            return tour;
        }
        const selected = this.selection.getSelectedUnits();
        const last = selected.length === 1 && units.includes(selected[0]) ? selected[0] : undefined;
        return this.tour = { name, last, visited: new Set(last && [last]), hash: 0 };
    }
    /** From the middle of the view, or from the last one, always to the nearest that has not had its turn. Whoever does nothing comes first. */
    private findNext({ last, visited }: Tour, units: readonly any[]): any {
        let waiting = units.filter((unit) => !visited.has(unit));
        if (!waiting.length) {
            visited.clear();
            waiting = units.filter((unit) => unit !== last);
        }
        const idle = waiting.filter((unit) => idleUnits.has(unit));
        return this.findNearest(idle.length ? idle : waiting, last) ?? last;
    }
    private findNearest(units: readonly any[], from?: any): any {
        let nearest: any, shortest = Infinity;
        for (const unit of units) {
            const distance = this.camera.getDistance(unit, from);
            if (distance < shortest) {
                shortest = distance;
                nearest = unit;
            }
        }
        return nearest;
    }
}
