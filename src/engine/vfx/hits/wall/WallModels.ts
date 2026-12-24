import type { VfxWorld } from "../../core/VfxContext";
import { BuildingLooks, getBuildingState } from "../../life/BuildingLooks";
import type { LifeBuilding } from "../../life/matchTypes";
import { Pictures } from "../../life/Pictures";
import { describeFootprint } from "../../wreck/match/describe";
import type { HitTarget } from "../matchTypes";
import { WallModel } from "./WallModel";
/** A wall has a picture for every way in which it is joined to the ones next to it, and as many damaged ones. */
const WALL_SHAPES = 16;
/** The pictures of the buildings in a match as surfaces for marks. */
export class WallModels {
    private pictures = new Pictures();
    private looks = new BuildingLooks(this.pictures);
    private models = new WeakMap<object, { picture: number; model?: WallModel }>();
    constructor(world: VfxWorld) {
        this.pictures.open(world);
    }
    /** Undefined for buildings without a picture. */
    find(building: HitTarget): WallModel | undefined {
        if (!building.art?.imageName || !building.art.foundation) {
            return undefined;
        }
        const seen = building as unknown as LifeBuilding;
        const state = getBuildingState(seen);
        const picture = building.wallTrait ? building.wallTrait.wallType + state * WALL_SHAPES : state;
        let known = this.models.get(building);
        if (!known || known.picture !== picture) {
            known = { picture, model: this.read(building, seen, picture) };
            this.models.set(building, known);
        }
        return known.model;
    }
    private read(building: HitTarget, seen: LifeBuilding, picture: number): WallModel | undefined {
        const file = this.pictures.find(seen.art.imageName, seen.art.useTheaterExtension);
        if (!file?.numImages) {
            return undefined;
        }
        const image = file.getImage(Math.min(picture, file.numImages - 1));
        return new WallModel(this.looks.getFacade(seen, picture), image, describeFootprint(building), file.width, file.height);
    }
}
