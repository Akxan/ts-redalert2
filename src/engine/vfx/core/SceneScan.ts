import type { ViewWindow } from "./ViewWindow";
const SECONDS = 0.25;
const MARGIN = 160;
/**
 * Units and buildings on the screen, looked up four times a second. They can be
 * gone by the time you read them: check `isSpawned`. Hidden things are left out,
 * so that no effect gives away a unit that is cloaked, submerged or dressed up as a tree.
 */
export class SceneScan {
    readonly vehicles: any[] = [];
    readonly infantry: any[] = [];
    readonly aircraft: any[] = [];
    readonly buildings: any[] = [];
    /** Grows with every look: as long as it stays the same, the lists do too. */
    version = 0;
    private clock = SECONDS;
    constructor(private getAllObjects: () => any[], private view: ViewWindow,
        private isRevealed: (x: number, z: number) => boolean) { }
    update(seconds: number): void {
        this.clock += seconds;
        if (this.clock >= SECONDS) {
            this.clock = 0;
            this.refresh();
        }
    }
    refresh(): void {
        const { vehicles, infantry, aircraft, buildings } = this;
        this.version++;
        vehicles.length = infantry.length = aircraft.length = buildings.length = 0;
        for (const object of this.getAllObjects()) {
            if (!object.isTechno() || !object.isSpawned) {
                continue;
            }
            const { x, y, z } = object.position.worldPosition;
            if (!this.view.contains(x, y, z, MARGIN) || !this.isRevealed(x, z) ||
                object.cloakableTrait?.isCloaked() || object.submergibleTrait?.isSubmerged() || object.disguiseTrait?.hasTerrainDisguise()) {
                continue;
            }
            const list = object.isBuilding() ? buildings : object.isInfantry() ? infantry
                : object.isAircraft() ? aircraft : object.isVehicle() ? vehicles : undefined;
            list?.push(object);
        }
    }
}
