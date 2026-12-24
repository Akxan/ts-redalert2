import { MapPanningHelper } from "@/engine/util/MapPanningHelper";
import { WorldViewportHelper } from "@/engine/util/WorldViewportHelper";
/** Pixels at the edge of the battlefield where a unit hardly counts as seen. */
const EDGE = 40;
interface Point {
    x: number;
    y: number;
}
/** Where the units are, as the player sees them. */
export class RosterCamera {
    private readonly viewport: WorldViewportHelper;
    private readonly panning: MapPanningHelper;
    /** @param isCovered Tells whether something of the interface lies on this place of the screen */
    constructor(private readonly worldScene: any, map: any, private readonly isCovered: (point: Point) => boolean) {
        this.viewport = new WorldViewportHelper(worldScene);
        this.panning = new MapPanningHelper(map);
    }
    /** To another unit or else to the middle of the view. Only good for comparisons. */
    getDistance({ position }: any, from?: any): number {
        return from ? position.worldPosition.distanceToSquared(from.position.worldPosition) :
            this.viewport.distanceToViewportCenter(position.worldPosition).lengthSq();
    }
    sees({ position }: any): boolean {
        const { x, y, width, height } = this.worldScene.viewport;
        const way = this.viewport.distanceToViewportCenter(position.worldPosition);
        return Math.abs(way.x) <= width / 2 - EDGE && Math.abs(way.y) <= height / 2 - EDGE &&
            !this.isCovered({ x: x + width / 2 + way.x, y: y + height / 2 + way.y });
    }
    lookAt({ position }: any): void {
        this.worldScene.cameraPan.setPan(this.panning.computeCameraPanFromWorld(position.worldPosition));
    }
}
