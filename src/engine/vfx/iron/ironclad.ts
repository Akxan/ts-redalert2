import type { Struck } from "../hits/HitSurfaces";
import type { HitRow } from "../hits/hitTable";
import type { HitTools } from "../hits/HitTools";
import type { Blow } from "../hits/MatchBlows";
/** Everything that the 3D view shows below a closed shell of iron. The effects of weapons ask here what a shot meets. */
class Ironclad {
    /** Shows what becomes of a shot at iron. There is one battlefield at a time. */
    onShot?: (tools: HitTools, struck: Struck, blow: Blow, row: HitRow) => void;
    private readonly things = new Set<object>();
    has(thing: object | undefined): boolean {
        return !!thing && this.things.has(thing);
    }
    set(thing: object, isCovered: boolean): void {
        if (isCovered) {
            this.things.add(thing);
        }
        else {
            this.things.delete(thing);
        }
    }
    clear(): void {
        this.things.clear();
        this.onShot = undefined;
    }
    /** @returns False if there is no iron at which the shot glances off */
    repel(tools: HitTools, struck: Struck, blow: Blow, row: HitRow): boolean {
        if (!this.onShot || !this.things.has(blow.target)) {
            return false;
        }
        this.onShot(tools, struck, blow, row);
        return true;
    }
}
export const ironclad = new Ironclad();
