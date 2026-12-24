import { Coords } from '../../game/Coords';
import { IsoCoords } from '../IsoCoords';
interface Point {
    x: number;
    y: number;
}
interface Point3D extends Point {
    z: number;
}
/** Middle of the view in pixels of the classic view, and the height of the ground there. */
interface Pan extends Point {
    height: number;
}
interface Tile {
    z: number;
}
interface TileManager {
    getByMapCoords(x: number, y: number): Tile | undefined;
    getPlaceholderTile(x: number, y: number): Tile;
}
interface GameMap {
    tiles: TileManager;
}
interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}
export class MapPanningHelper {
    private map: GameMap;
    constructor(map: GameMap) {
        this.map = map;
    }
    computeCameraPanFromTile(tileX: number, tileY: number): Pan {
        const tile = this.map.tiles.getByMapCoords(tileX, tileY) ??
            this.map.tiles.getPlaceholderTile(tileX, tileY);
        const screenPos = IsoCoords.tile3dToScreen(tileX + 0.5, tileY + 0.5, tile.z);
        return { ...this.computeCameraPanFromScreen(screenPos), height: Coords.tileHeightToWorld(tile.z) };
    }
    computeCameraPanFromWorld(worldPosition: Point3D): Pan {
        const screenPos = IsoCoords.vecWorldToScreen(worldPosition);
        return { ...this.computeCameraPanFromScreen(screenPos), height: worldPosition.y };
    }
    computeCameraPanFromScreen(screenPosition: Point): Point {
        const origin = this.getScreenPanOrigin();
        return {
            x: Math.floor(screenPosition.x - origin.x),
            y: Math.floor(screenPosition.y - origin.y)
        };
    }
    getScreenPanOrigin(): Point {
        return IsoCoords.worldToScreen(0, 0);
    }
    /**
     * @param viewport Its size in pixels of the map
     * @param rig Direction of the view, the classic one by default
     */
    computeCameraPanLimits(viewport: Rect, mapBounds: Rect, rig?: { yaw: number; pitch: number; isClassic: boolean }): Rect {
        const origin = this.getScreenPanOrigin();
        if (rig && !rig.isClassic) {
            return computeTurnedLimits(viewport, { ...mapBounds, x: mapBounds.x - origin.x, y: mapBounds.y - origin.y }, rig);
        }
        return {
            x: Math.ceil(mapBounds.x - origin.x + viewport.width / 2),
            y: Math.ceil(mapBounds.y - origin.y + viewport.height / 2 - 1),
            width: mapBounds.width - viewport.width - 1,
            height: mapBounds.height - viewport.height - 1
        };
    }
}
/** From a corner the map is a diamond that never fills the view, so more of what lies beyond it may be seen. */
const CORNER_FREEDOM = 0.65;
/**
 * Seen from another side the view covers a turned rectangle of the ground. Its size along the two axes of the classic
 * view says how far from the borders its middle has to stay.
 */
function computeTurnedLimits({ width, height }: Rect, bounds: Rect, { yaw, pitch }: { yaw: number; pitch: number }): Rect {
    const sin = Math.abs(Math.sin(yaw)), cos = Math.abs(Math.cos(yaw)), depth = height / 2 / Math.sin(pitch);
    const across = cos * width / 2 + sin * depth, along = sin * width / 2 + cos * depth;
    const share = 1 - CORNER_FREEDOM * smoothstep(Math.abs(Math.sin(2 * yaw)) / 0.35);
    // The classic view shows the ground at half its depth.
    const insetX = Math.min(bounds.width / 2, across * share), insetY = Math.min(bounds.height / 2, along / 2 * share);
    return { x: bounds.x + insetX, y: bounds.y + insetY, width: bounds.width - 2 * insetX, height: bounds.height - 2 * insetY };
}
function smoothstep(share: number): number {
    const x = Math.min(1, Math.max(0, share));
    return x * x * (3 - 2 * x);
}
