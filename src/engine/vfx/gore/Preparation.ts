import type { LimbPieces } from "./LimbPieces";
import type { Soldier } from "./readCasualty";
import type { Look, SoldierArt } from "./SoldierArt";
const SECONDS = 0.15;
/** Cuts the usual pictures and pieces of soldiers one by one when they are first seen, so that nothing stutters when the first of them dies. */
export class Preparation {
    private seen = new WeakSet<Look>();
    private steps: (() => void)[] = [];
    private clock = 0;
    private areCrewsReady = false;
    /** @param crews Names of the people in vehicles. Nobody sees them before they die. */
    constructor(private art: SoldierArt, private limbs: LimbPieces, private crews: readonly string[], private readLook: (soldier: Soldier) => Look) { }
    /** @param soldiers The visible ones */
    update(dt: number, soldiers: readonly Soldier[]): void {
        this.clock += dt;
        if (this.clock < SECONDS) {
            return;
        }
        this.clock = 0;
        const step = this.steps.shift();
        if (step) {
            step();
            return;
        }
        if (this.limbs.isShown && !this.areCrewsReady) {
            this.areCrewsReady = true;
            this.steps = this.crews.map((name) => () => this.limbs.prepare(name));
            return;
        }
        for (const soldier of soldiers) {
            const look = this.readLook(soldier);
            if (!this.seen.has(look)) {
                this.seen.add(look);
                this.steps.push(() => this.art.last(look), () => this.art.limbs(look), () => this.limbs.prepare(look.name));
                return;
            }
        }
    }
}
