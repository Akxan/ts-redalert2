import { viewFrame, type ViewDirection } from "./ViewFrame";
interface ViewSource {
    camera: { position: { x: number; y: number; z: number }; zoom: number };
    viewport: { width: number; height: number };
    /** Missing for a camera that never turns. */
    rig?: ViewDirection;
}
/** A rectangle around what is seen, in pixels of the classic view, for what is stored along its axes. */
export interface ViewBox {
    centerX: number;
    centerY: number;
    halfWidth: number;
    halfHeight: number;
}
const PIXELS_PER_UNIT = 30 / 256;
const place = { x: 0, z: 0 };
/** The visible part of the map, in screen pixels at zoom 1 counted from the world origin. See `ViewFrame`. */
export class ViewWindow implements ViewBox {
    centerX = 0;
    centerY = 0;
    halfWidth = 0;
    halfHeight = 0;
    zoom = 1;
    private readonly box: ViewBox = { centerX: 0, centerY: 0, halfWidth: 0, halfHeight: 0 };
    constructor(private source: ViewSource) { }
    update(): void {
        const { camera, viewport, rig } = this.source;
        viewFrame.follow(rig);
        this.zoom = camera.zoom;
        this.halfWidth = viewport.width / 2 / camera.zoom;
        this.halfHeight = viewport.height / 2 / camera.zoom;
        this.centerX = this.toScreenX(camera.position.x, camera.position.z);
        this.centerY = this.toScreenY(camera.position.x, camera.position.y, camera.position.z);
    }
    toScreenX(x: number, z: number): number {
        return viewFrame.toScreenX(x, z);
    }
    toScreenY(x: number, y: number, z: number): number {
        return viewFrame.toScreenY(x, y, z);
    }
    contains(x: number, y: number, z: number, margin: number): boolean {
        return Math.abs(viewFrame.toScreenX(x, z) - this.centerX) <= this.halfWidth + margin &&
            Math.abs(viewFrame.toScreenY(x, y, z) - this.centerY) <= this.halfHeight + margin;
    }
    /** The view itself in the classic view, and more than what is seen while the camera looks from another side. */
    get classicBox(): ViewBox {
        if (viewFrame.isClassic) {
            return this;
        }
        const { box, centerX, centerY, halfWidth, halfHeight } = this;
        let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
        for (let i = 0; i < 4; i++) {
            const { x, z } = viewFrame.toPlace(centerX + (i & 1 ? halfWidth : -halfWidth), centerY + (i & 2 ? halfHeight : -halfHeight), place);
            const across = (x - z) * PIXELS_PER_UNIT, down = (x + z) * PIXELS_PER_UNIT / 2;
            left = Math.min(left, across);
            right = Math.max(right, across);
            top = Math.min(top, down);
            bottom = Math.max(bottom, down);
        }
        box.centerX = (left + right) / 2;
        box.centerY = (top + bottom) / 2;
        box.halfWidth = (right - left) / 2;
        box.halfHeight = (bottom - top) / 2;
        return box;
    }
}
