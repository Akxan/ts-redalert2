import { EventType } from "@/game/event/EventType";
import type { GroundModel } from "../core/GroundModel";
import type { VfxWorld } from "../core/VfxContext";
import type { Footprint } from "../wreck/art/footprint";
import { describeFootprint } from "../wreck/match/describe";
import type { MatchObject } from "./matchTypes";
/** Read-only access to what stands on a tile. */
interface ObjectMap {
    tiles: { getByMapCoords(rx: number, ry: number): unknown };
    tileOccupation: { getObjectsOnTile(tile: unknown): MatchObject[] };
}
interface FallingBuilding extends Footprint {
    object: MatchObject;
    roof: number;
    /** Tick of the match in which it was destroyed. */
    tick: number;
}
const TILE = 256;
/** Ticks of the match for which a destroyed building still stands before it comes down. */
const FALL_TICKS = 10;
/**
 * What shots can hit. The match takes a building away as soon as it is destroyed, even before it reports the shot
 * that has done it, but the player sees it stand for another moment.
 */
export class StandingObjects {
    private falling: FallingBuilding[] = [];
    private map: ObjectMap;
    constructor(private world: VfxWorld, private ground: GroundModel) {
        this.map = world.game.map;
        world.on(EventType.ObjectDestroy, ({ target }: { target: MatchObject }) => this.keep(target));
    }
    findAt(x: number, z: number): MatchObject[] {
        const falling = this.findFalling(x, z);
        if (falling) {
            return [falling.object];
        }
        const { tiles, tileOccupation } = this.map;
        const tile = tiles.getByMapCoords(Math.floor(x / TILE), Math.floor(z / TILE));
        return tile ? tileOccupation.getObjectsOnTile(tile) : [];
    }
    hasRoof(x: number, z: number): boolean {
        return !!this.findFalling(x, z) || this.ground.hasRoof(x, z);
    }
    roofY(x: number, z: number): number {
        return this.findFalling(x, z)?.roof ?? this.ground.roofY(x, z);
    }
    /** Runs while the building still is on the map. */
    private keep(object: MatchObject): void {
        const { x, z } = object.position.worldPosition;
        if (object.isBuilding() && this.ground.hasRoof(x, z)) {
            this.falling.push({ ...describeFootprint(object), object, roof: this.ground.roofY(x, z), tick: this.world.game.currentTick });
        }
    }
    private findFalling(x: number, z: number): FallingBuilding | undefined {
        const { falling, world: { game } } = this;
        while (falling.length && game.currentTick - falling[0].tick > FALL_TICKS) {
            falling.shift();
        }
        return falling.find((place) => x >= place.x && x < place.x + place.width && z >= place.z && z < place.z + place.depth);
    }
}
