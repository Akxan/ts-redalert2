import type { GroundObject, GroundTile } from "../../core/GroundModel";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import type { Point } from "../Facade";
const TILE = 256;
/** Pixels that a tile covers on the screen. */
const TILE_AREA = 900;
const MAX_SEARCHES = 12;
/** Finds places for small life on the visible part of the map. */
export class Scout {
    /** False where the player sees only shroud. The match sets it. */
    isRevealed: (x: number, z: number) => boolean = () => true;
    constructor(private ctx: VfxContext) { }
    /**
     * How many random places to look at now, so that each visible tile has its turn some times a minute.
     * Large screens get more, weak devices less.
     */
    countSearches(perMinute: number, dt: number): number {
        const { view } = this.ctx;
        const tiles = (view.halfWidth * view.halfHeight * 4) / TILE_AREA;
        return Math.min(MAX_SEARCHES, this.ctx.amount((tiles * perMinute * dt) / 60));
    }
    /** A random place on the screen. False if there is no ground or if the player may not see it. */
    pick(target: Point): boolean {
        const { view, random } = this.ctx;
        return this.find(view.centerX + random.spread(view.halfWidth), view.centerY + random.spread(view.halfHeight), target);
    }
    /** The ground below a point of the screen, in pixels like those of the view. */
    find(screenX: number, screenY: number, target: Point): boolean {
        const { ground } = this.ctx;
        target.y = 0;
        // High ground is seen further down than its place on the map, two steps come close enough.
        for (let i = 0; i < 3; i++) {
            viewFrame.toPlace(screenX, screenY, target, target.y);
            target.y = ground.groundY(target.x, target.z);
        }
        return ground.indexAt(target.x, target.z) >= 0 && this.isRevealed(target.x, target.z);
    }
    tileAt(x: number, z: number): GroundTile | undefined {
        return this.ctx.source.map.tiles.getByMapCoords(Math.floor(x / TILE), Math.floor(z / TILE));
    }
    objectsOn(tile: GroundTile): GroundObject[] {
        return this.ctx.source.map.tileOccupation.getObjectsOnTile(tile);
    }
}
