import { BuildStatus } from "@/game/gameobject/Building";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import type { BuildingLooks } from "../../life/BuildingLooks";
import type { LifeBuilding } from "../../life/matchTypes";
import { getLandmarkKind } from "../landmarks/Landmarks";
import { House } from "./House";
import { isModelRead } from "./ModelRoof";
const CHECK_SECONDS = 0.25;
const FORGET_SECONDS = 1;
/** Pixels around the view in which a building already gets its weather. */
const MARGIN = 60;
/** World units by which the view moves until it is time for another check, and until there are other buildings than those that were looked up. */
const MOVED = 500;
const JUMPED = 1300;
/** Reading a picture takes some milliseconds, and so does a model that has not been seen before. */
const NEW_PER_CHECK = 5;
const MODELS_PER_CHECK = 2;
/** How many buildings the weather looks after, by quality level from Minimal to Ultra. */
const MOST = [0, 0, 10, 24, 44, 60];
/** The buildings on the screen that the weather can reach. */
export class Houses {
    readonly list: House[] = [];
    private readonly known = new Map<LifeBuilding, House>();
    private clock = 0;
    private time = 0;
    /** The middle of the view, and where it was at the last check. */
    private readonly middle = { x: 0, z: 0 };
    private lastX = 0;
    private lastZ = 0;
    private world?: VfxWorld;
    constructor(private readonly ctx: VfxContext, private readonly looks: BuildingLooks) { }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    get(building: unknown): House | undefined {
        return this.known.get(building as LifeBuilding);
    }
    update(dt: number): void {
        const { list, ctx: { view, models }, middle } = this;
        this.time += dt;
        this.clock -= dt;
        viewFrame.toPlace(view.centerX, view.centerY, middle);
        // One sees at once that a model has no snow at its edges, so whoever looks somewhere else must not have to wait for it.
        const way = models.isShown ? Math.max(Math.abs(middle.x - this.lastX), Math.abs(middle.z - this.lastZ)) : 0;
        if (this.world && (this.clock <= 0 || way > MOVED)) {
            const { scan } = this.world;
            this.clock = CHECK_SECONDS;
            this.lastX = middle.x;
            this.lastZ = middle.z;
            if (way > JUMPED) {
                scan.refresh();
                this.makeRoom();
            }
            this.refresh(scan.buildings);
        }
        for (let i = list.length - 1; i >= 0; i--) {
            // Water and snow leave with the model, without waiting for the next check.
            if (!list[i].isStanding) {
                list.splice(i, 1);
            }
        }
    }
    /** Those that are left behind would keep the others out for a while. */
    private makeRoom(): void {
        for (const building of this.known.keys()) {
            if (!this.isNear(building)) {
                this.known.delete(building);
            }
        }
    }
    private isNear({ position: { worldPosition: { x, y, z } }, art: { foundation: { width, height } } }: LifeBuilding): boolean {
        return this.ctx.view.contains(x, y, z, MARGIN + (width + height) * 30);
    }
    private refresh(buildings: readonly LifeBuilding[]): void {
        const { known, time, list, ctx: { quality, models } } = this;
        let news = models.isShown ? MODELS_PER_CHECK : NEW_PER_CHECK;
        for (const building of buildings) {
            if (!building.isSpawned || !isExposed(building) || !this.isNear(building)) {
                continue;
            }
            let house = known.get(building);
            if (!house && known.size < MOST[quality.tier]) {
                const figure = models.find(building), isRead = !!figure && isModelRead(figure);
                if (isRead || news > 0) {
                    news -= isRead ? 0 : 1;
                    known.set(building, house = new House(building, this.looks, models));
                }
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
            else if (house.isStanding) {
                list.push(house);
            }
        }
    }
}
function isExposed({ buildStatus, rules, art }: LifeBuilding): boolean {
    return (buildStatus ?? BuildStatus.Ready) === BuildStatus.Ready && !rules.wall && !rules.gate && !rules.isLightpost && !rules.invisibleInGame &&
        getLandmarkKind(art.imageName) === undefined;
}
