import { ViewGlide } from './ViewGlide';
interface Point {
    x: number;
    y: number;
}
export class MinimapHandler {
    private readonly glide: ViewGlide;
    constructor(public readonly minimap: any, private readonly map: any, private shroud: any, private readonly worldScene: any, private readonly mapPanningHelper: any) {
        this.glide = new ViewGlide(worldScene);
    }
    setShroud(shroud: any): void {
        this.shroud = shroud;
    }
    /** The view goes along with a pointer that is dragged over the minimap, up to its border. */
    follow(pointer: Point): void {
        const tile = this.minimap.getClosestTile(pointer);
        if (tile) {
            this.glide.to(this.mapPanningHelper.computeCameraPanFromTile(tile.rx, tile.ry));
        }
    }
    dispose(): void {
        this.glide.stop();
    }
    panToTile(tile: any): void {
        this.worldScene.cameraPan.setPan(this.mapPanningHelper.computeCameraPanFromTile(tile.rx, tile.ry));
    }
    getHover(tile: any): any {
        return {
            entity: undefined,
            gameObject: this.shroud?.isShrouded(tile)
                ? undefined
                : this.map
                    .getObjectsOnTile(tile)
                    .sort((a: any, b: any) => Number(b.isTechno?.()) - Number(a.isTechno?.()))
                    .shift(),
            tile,
        };
    }
}
