import * as THREE from 'three';
import { Coords } from '@/game/Coords';
import { rampHeights } from '@/game/theater/rampHeights';
interface Point {
    x: number;
    y: number;
}
export interface RayTile {
    rx: number;
    ry: number;
    z: number;
    rampType?: number;
}
interface Tiles<T extends RayTile> {
    getByMapCoords(rx: number, ry: number): T | undefined;
    getMaxTileHeight?(): number;
}
/** The view as it was drawn last. */
export interface RayView {
    readonly viewport: { x: number; y: number; width: number; height: number };
    readonly camera: THREE.OrthographicCamera;
    readonly scene: THREE.Object3D;
    readonly rig: { readonly right: THREE.Vector3; readonly up: THREE.Vector3; readonly back: THREE.Vector3 };
}
const TILE = Coords.LEPTONS_PER_TILE;
const LEVEL = Coords.tileHeightToWorld(1);
/** Highest ground if the map does not know its own. */
const HIGHEST = 16;
const STEP = LEVEL / 8;
const REFINEMENTS = 6;
const line = new THREE.Vector3();
/** Follows the line of sight through a point of the screen down to the ground. Works from every side. */
export class GroundRay<T extends RayTile> {
    /** Where the last ray has met the ground. */
    readonly point = new THREE.Vector3();
    private readonly from = new THREE.Vector3();
    constructor(private readonly tiles: Tiles<T>, private readonly view: RayView) { }
    /**
     * @param screen Pixels of the canvas
     * @param elevation Levels above the ground, for the deck of a bridge
     * @returns The tile the viewer sees there
     */
    cast(screen: Point, elevation = 0): T | undefined {
        const { from, point, tiles, view } = this, { back } = view.rig;
        this.place(screen);
        let y = ((tiles.getMaxTileHeight?.() ?? HIGHEST) + 1 + elevation) * LEVEL;
        for (; y > -STEP; y -= STEP) {
            this.follow(y);
            if (y <= this.heightAt(point.x, point.z) + elevation * LEVEL) {
                break;
            }
        }
        if (y <= -STEP) {
            return undefined;
        }
        let above = y + STEP, below = y;
        for (let i = 0; i < REFINEMENTS; i++) {
            const middle = (above + below) / 2;
            this.follow(middle);
            if (middle > this.heightAt(point.x, point.z) + elevation * LEVEL) {
                above = middle;
            }
            else {
                below = middle;
            }
        }
        point.copy(back).multiplyScalar((below - from.y) / back.y).add(from);
        return this.tileAt(point.x, point.z);
    }
    /** Where a place of the map is on the screen, in pixels of the canvas. */
    project(x: number, y: number, z: number): Point {
        const { viewport, camera, scene, rig } = this.view;
        line.set(x, y, z).add(scene.position).sub(camera.position);
        const scale = viewport.width / (camera.right - camera.left) * camera.zoom;
        return {
            x: viewport.x + viewport.width / 2 + line.dot(rig.right) * scale,
            y: viewport.y + viewport.height / 2 - line.dot(rig.up) * scale,
        };
    }
    private place(screen: Point): void {
        const { viewport, camera, scene, rig } = this.view;
        const scale = (camera.right - camera.left) / viewport.width / camera.zoom;
        this.from.copy(camera.position).sub(scene.position)
            .addScaledVector(rig.right, (screen.x - viewport.x - viewport.width / 2) * scale)
            .addScaledVector(rig.up, -(screen.y - viewport.y - viewport.height / 2) * scale);
    }
    /** Goes along the ray to a height. */
    private follow(y: number): void {
        const { from, point } = this, { back } = this.view.rig;
        point.copy(back).multiplyScalar((y - from.y) / back.y).add(from);
    }
    private tileAt(x: number, z: number): T | undefined {
        return this.tiles.getByMapCoords(Math.floor(x / TILE), Math.floor(z / TILE));
    }
    private heightAt(x: number, z: number): number {
        const tile = this.tileAt(x, z);
        if (!tile) {
            return -Infinity;
        }
        const corners = tile.rampType ? rampHeights[tile.rampType] : undefined;
        if (!corners) {
            return tile.z * LEVEL;
        }
        const [near, far, right, front] = corners;
        const u = x / TILE - tile.rx, v = z / TILE - tile.ry;
        const rise = v >= u ? far + v * (near - far) + u * (front - near) : far + u * (right - far) + v * (front - right);
        return (tile.z + rise) * LEVEL;
    }
}
