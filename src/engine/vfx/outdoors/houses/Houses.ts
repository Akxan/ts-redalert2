import { BuildStatus } from "@/game/gameobject/Building";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import type { BuildingLooks } from "../../life/BuildingLooks";
import type { LifeBuilding } from "../../life/matchTypes";
import { getLandmarkKind } from "../landmarks/Landmarks";
import { House } from "./House";
const CHECK_SECONDS = 0.25;
const FORGET_SECONDS = 1;
/** Pixels around the view in which a building already gets its weather. */
const MARGIN = 60;
/** Reading a picture takes some milliseconds. */
const NEW_PER_CHECK = 5;
/** How many buildings the weather looks after, by quality level from Minimal to Ultra. */
const MOST = [0, 0, 10, 24, 44, 60];
/** The buildings on the screen that the weather can reach. */
export class Houses {
    readonly list: House[] = [];
    private readonly known = new Map<LifeBuilding, House>();
    private clock = 0;
    private time = 0;
    private world?: VfxWorld;
    constructor(private readonly ctx: VfxContext, private readonly looks: BuildingLooks) { }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    get(building: unknown): House | undefined {
        return this.known.get(building as LifeBuilding);
    }
    update(dt: number): void {
        this.time += dt;
        this.clock -= dt;
        if (this.world && this.clock <= 0) {
            this.clock = CHECK_SECONDS;
            this.refresh(this.world.scan.buildings);
        }
    }
    private refresh(buildings: readonly LifeBuilding[]): void {
        const { known, time, list, ctx: { view, quality } } = this;
        let news = NEW_PER_CHECK;
        for (const building of buildings) {
            if (!building.isSpawned || !isExposed(building)) {
                continue;
            }
            const { x, y, z } = building.position.worldPosition;
            const { width, height } = building.art.foundation;
            if (!view.contains(x, y, z, MARGIN + (width + height) * 30)) {
                continue;
            }
            let house = known.get(building);
            if (!house && news > 0 && known.size < MOST[quality.tier]) {
                news--;
                known.set(building, house = new House(building, this.looks));
            }
            if (house) {
                house.seenAt = time;
                house.look();
            }
        }
        list.length = 0;
        for (const [building, house] of known) {
            if (!building.isSpawned || time - house.seenAt > FORGET_SECONDS || known.size > MOST[quality.tier]) {
                known.delete(building);
            }
            else {
                list.push(house);
            }
        }
    }
}
function isExposed({ buildStatus, rules, art }: LifeBuilding): boolean {
    return (buildStatus ?? BuildStatus.Ready) === BuildStatus.Ready && !rules.wall && !rules.gate && !rules.isLightpost && !rules.invisibleInGame &&
        getLandmarkKind(art.imageName) === undefined;
}
