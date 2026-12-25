import { HealthLevel } from "@/game/gameobject/unit/HealthLevel";
import { getWorldPlace } from "../../core/drawnPlace";
import type { SceneScan } from "../../core/SceneScan";
import type { VfxWorld } from "../../core/VfxContext";
import { VfxRandom } from "../../core/VfxRandom";
import type { Footprint } from "../art/footprint";
import type { DamageFx, DamagedBuilding, DamagedVehicle } from "../damage/DamageFx";
import type { WreckTools } from "../WreckTools";
import { classifyDeath, DeathKind } from "./deathKind";
import { describeFootprint, getFabric, getLook, getVehicleLook, getVelocity } from "./describe";
import type { MatchObject, Point } from "./matchTypes";
import { see } from "./see";
const REFRESH_SECONDS = 0.25;
const MAX_VEHICLES = 24;
const MAX_BUILDINGS = 14;
const MAX_PLACES = 3;
/** Size of a vehicle whose pictures are not cut yet, in pixels. */
const USUAL_LENGTH = 34;
const USUAL_HEIGHT = 13;
interface Watched<T> {
    object: MatchObject;
    shape: T;
}
type Places = DamagedBuilding["places"];
/** Finds damaged vehicles and buildings on the screen and lets them smoke. */
export class DamageWatch {
    private vehicles: Watched<DamagedVehicle>[] = [];
    private buildings: Watched<DamagedBuilding>[] = [];
    private clock = 0;
    private placesByType = new Map<string, Places>();
    private scan: SceneScan;
    constructor(private world: VfxWorld, private tools: WreckTools, private fx: DamageFx) {
        this.scan = world.scan;
    }
    update(dt: number, realDt: number): void {
        this.clock -= realDt;
        if (this.clock <= 0) {
            this.clock = REFRESH_SECONDS;
            this.refresh();
        }
        if (!dt) {
            return;
        }
        for (const { object, shape } of this.vehicles) {
            if (object.isSpawned && !object.isCrashing) {
                this.fx.smokeVehicle(Object.assign(shape, this.getPlace(object), { direction: object.direction ?? 0 }), dt);
            }
        }
        for (const { object, shape } of this.buildings) {
            // A model burns where it was hit, see `HouseFires`.
            if (object.isSpawned && !this.isModel(object)) {
                this.fx.smokeBuilding(shape, dt);
            }
        }
    }
    /** Pieces fall off when a hit takes something to the next stage of damage. */
    strike(object: MatchObject, health: number, before: number): void {
        const isStep = (before > 50 && health <= 50) || (before > 25 && health <= 25);
        const kind = isStep && health > 0 && this.isSeen(object) ? classifyDeath(object) : DeathKind.None;
        if (kind === DeathKind.Vehicle) {
            this.fx.shedVehicle(this.describeVehicle(object), this.tools.art.getPaintRow(object.owner?.color), health <= 25 ? 3 : 2);
        }
        else if (kind === DeathKind.Building && !this.isModel(object)) {
            this.fx.shedBuilding(this.describeBuilding(object));
        }
    }
    /** The 3D view shows it as something that is hit and burns at places of its own. */
    private isModel(object: MatchObject): boolean {
        return !!this.tools.ctx.models.find(object);
    }
    /** Pieces must not give away what is cloaked, submerged or in the shroud. */
    private isSeen(object: MatchObject): boolean {
        const { vehicles, aircraft, buildings } = this.scan;
        return [vehicles, aircraft, buildings].some((list) => list.includes(object));
    }
    private refresh(): void {
        const { ctx, art, solids } = this.tools;
        this.vehicles.length = this.buildings.length = 0;
        for (const list of [this.scan.vehicles, this.scan.aircraft] as MatchObject[][]) {
            for (const object of list) {
                if (!object.healthTrait || object.healthTrait.health >= 100 || classifyDeath(object) !== DeathKind.Vehicle) {
                    continue;
                }
                const { look } = see(ctx, object, { look: getVehicleLook(object) });
                if (look) {
                    // Whatever is in a fight can die soon, its pictures are cut in advance.
                    art.prepareVehicle(look, solids.canShowMachines);
                }
                if (object.healthTrait.level !== HealthLevel.Green && this.vehicles.length < MAX_VEHICLES) {
                    this.vehicles.push({ object, shape: this.describeVehicle(object) });
                }
            }
        }
        for (const object of this.scan.buildings as MatchObject[]) {
            if (!object.healthTrait || classifyDeath(object) !== DeathKind.Building) {
                continue;
            }
            const { look } = see(ctx, object, { look: getLook(object) });
            if (look && solids.canShowBuildings) {
                // One bomb can take half a base, so all that are in sight are cut in advance.
                art.prepareShell(look, describeFootprint(object), getFabric(object));
            }
            else if (look && object.healthTrait.health < 100) {
                art.prepareBuilding(look, false);
            }
            if (object.healthTrait.level !== HealthLevel.Green && this.buildings.length < MAX_BUILDINGS) {
                this.buildings.push({ object, shape: this.describeBuilding(object) });
            }
        }
    }
    private describeVehicle(object: MatchObject): DamagedVehicle {
        const look = getVehicleLook(object);
        const pictures = look && this.tools.art.findVehicle(look);
        return {
            ...this.getPlace(object), direction: object.direction ?? 0, length: pictures?.length ?? USUAL_LENGTH, height: pictures?.height ?? USUAL_HEIGHT,
            ...getVelocity(object), isCritical: object.healthTrait?.level === HealthLevel.Red,
            health: object.healthTrait?.health ?? 100, model: this.tools.ctx.models.find(object),
        };
    }
    private getPlace(object: MatchObject): Point {
        return getWorldPlace(this.world, this.tools.ctx.ground, object);
    }
    private describeBuilding(object: MatchObject): DamagedBuilding {
        const footprint = describeFootprint(object);
        const isCritical = object.healthTrait?.level === HealthLevel.Red;
        const places = this.getPlaces(object, footprint);
        return {
            footprint, places: isCritical ? places : places.slice(0, 2), fabric: getFabric(object), isCritical, isPowered: !!object.rules?.power,
        };
    }
    private getPlaces(object: MatchObject, footprint: Footprint): Places {
        const name = object.art?.imageName ?? "";
        let places = this.placesByType.get(name);
        if (!places) {
            const burning = readFirePlaces(object);
            places = burning.length ? burning : pickRoofPlaces(name, footprint);
            this.placesByType.set(name, places);
        }
        return places;
    }
}
/** Where the game shows fires on a damaged building. */
export function readFirePlaces({ art }: MatchObject): [number, number][] {
    const places: [number, number][] = [];
    for (let i = 0; i < MAX_PLACES; i++) {
        const [right, down] = (art?.art?.getString("DamageFireOffset" + i) ?? "").split(/[.,]/).filter(Boolean).map((part) => parseInt(part, 10));
        if (!Number.isFinite(right) || !Number.isFinite(down)) {
            break;
        }
        places.push([right, down]);
    }
    return places;
}
/** For buildings without such places: two on the roof, always the same for one type. */
export function pickRoofPlaces(name: string, { width, depth, levels }: Footprint): [number, number][] {
    const random = VfxRandom.fromName("wreck.fire:" + name);
    return [0.35, 0.7].map((share) => {
        const alongX = (share + random.spread(0.15)) * (width / 256);
        const alongZ = random.range(0.3, 0.7) * (depth / 256);
        return [Math.round((alongX - alongZ) * 30), Math.round((alongX + alongZ) * 15 - levels * 15)];
    });
}
