import type { VfxWorld } from "../../core/VfxContext";
import type { BuildingLooks } from "../../life/BuildingLooks";
import { Exhaust, getBuildingRole } from "../../life/buildingRoles";
import type { Facade } from "../../life/Facade";
import type { LifeBuilding } from "../../life/matchTypes";
import { getTorn } from "../../life/tornSmoke";
import type { LocalAir } from "../LocalAir";
import type { House } from "./House";
/** Share of the pictures that comes or goes in a second, and the steps in which they follow the gusts. */
const FADING = 1.6;
const STEPS = 6;
/** What a chrono weapon leaves of a building, see its renderable. */
const WARPED = 0.5;
interface Picture {
    setOpacity(opacity: number): void;
}
/** The parts of the renderable of a building that matter here. */
interface AnimatedBuilding {
    readonly animations?: ReadonlyMap<Picture, { readonly props: { getArt(): { readonly name: string } } }>;
}
/**
 * Many chimneys smoke in the animations of the game, straight up in any storm. A gale lets these pictures fade,
 * `RunningBuildings` then blows real smoke out of the chimney.
 */
export class ChimneySmoke {
    /** What is left of the pictures, for all buildings that miss some of them. */
    private readonly faded = new Map<LifeBuilding, number>();
    /** Names of the animations by the picture of the building. */
    private readonly animations = new Map<string, readonly string[]>();
    private world?: VfxWorld;
    constructor(private readonly air: LocalAir, private readonly looks: BuildingLooks) { }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    update(dt: number, houses: readonly House[]): void {
        const { air, faded } = this;
        for (const { building, facade } of houses) {
            if (this.getAnimations(building, facade).length) {
                const { x, z } = building.position.worldPosition;
                const left = faded.get(building) ?? 1, target = 1 - Math.round(getTorn(air.galeOver(x, z)) * STEPS) / STEPS;
                // The renderable sets the opacity of some pictures in every frame.
                if (left < 1 || target < 1) {
                    this.show(building, left < target ? Math.min(target, left + FADING * dt) : Math.max(target, left - FADING * dt));
                }
            }
        }
    }
    /** Shows everything as the game wants it. */
    restore(): void {
        for (const building of [...this.faded.keys()]) {
            this.show(building, 1);
        }
    }
    private show(building: LifeBuilding, share: number): void {
        const { faded, world } = this;
        if (share < 1) {
            faded.set(building, share);
        }
        else {
            faded.delete(building);
        }
        const names = this.animations.get(building.art.imageName)!;
        const { animations } = (world?.renderableManager?.getRenderableByGameObject(building) ?? {}) as AnimatedBuilding;
        animations?.forEach(({ props }, picture) => {
            // The damaged building has animations of its own, named after the others.
            if (names.some((name) => props.getArt().name.startsWith(name))) {
                picture.setOpacity(share * (building.warpedOutTrait?.isActive() ? WARPED : 1));
            }
        });
    }
    private getAnimations(building: LifeBuilding, { outline }: Facade): readonly string[] {
        const { imageName } = building.art;
        let names = this.animations.get(imageName);
        if (!names) {
            const { exhaust } = getBuildingRole(building.rules);
            names = exhaust === Exhaust.Smoke || exhaust === Exhaust.Steam ? this.looks.findSmokeAnimations(building, outline.findOpenings()) : [];
            this.animations.set(imageName, names);
        }
        return names;
    }
}
