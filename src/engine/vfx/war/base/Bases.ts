import { BuildStatus } from "@/game/gameobject/Building";
import type { VfxWorld } from "../../core/VfxContext";
import { getBuildingState, BuildingLooks, type BuildingState } from "../../life/BuildingLooks";
import type { Facade, Point } from "../../life/Facade";
import type { LifeBuilding, LifePlayer } from "../../life/matchTypes";
import { Pictures } from "../../life/Pictures";
/** A building of somebody who takes part in the war, and the places on it. */
export interface Post {
    building: LifeBuilding;
    facade: Facade;
    /** Highest point of the picture. */
    top: Point;
    state: BuildingState;
    /** Moves the lamps of different buildings against each other, 0 to 1. */
    phase: number;
}
/** The buildings on the screen that belong to a base. */
export class Bases {
    readonly looks = new BuildingLooks(new Pictures());
    private posts = new WeakMap<LifeBuilding, Post>();
    private world?: VfxWorld;
    connect(world: VfxWorld): void {
        this.world = world;
        this.looks.pictures.open(world);
    }
    /** Finished buildings on the screen that stand upright, walls and lamps left out. */
    look(isWanted: (building: LifeBuilding) => boolean): Post[] {
        const buildings: LifeBuilding[] = this.world?.scan.buildings ?? [];
        return buildings.filter((building) => building.isSpawned && !building.rules.wall && !building.rules.gate && !building.rules.isLightpost &&
            !building.rules.invisibleInGame && !building.warpedOutTrait?.isActive() &&
            (building.buildStatus ?? BuildStatus.Ready) === BuildStatus.Ready && isWanted(building))
            .map((building) => this.getPost(building));
    }
    isCombatant(player: LifePlayer | undefined): boolean {
        return !!player && !!this.world?.game.getCombatants().includes(player);
    }
    /** The same without the houses of the locals. */
    find(isWanted: (building: LifeBuilding) => boolean): Post[] {
        return this.look((building) => this.isCombatant(building.owner) && isWanted(building));
    }
    private getPost(building: LifeBuilding): Post {
        const state = getBuildingState(building);
        const known = this.posts.get(building);
        if (known?.state === state) {
            return known;
        }
        const facade = this.looks.getFacade(building, state);
        const { x, y } = facade.outline.findRoof();
        const post = { building, facade, state, top: facade.place(x, y, { x: 0, y: 0, z: 0 }), phase: ((x * 7 + y * 13) % 32) / 32 };
        this.posts.set(building, post);
        return post;
    }
}
