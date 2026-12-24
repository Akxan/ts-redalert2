import { IsoCoords } from '@/engine/IsoCoords';
import { pointEquals } from '@/util/geometry';
/** Time in which about two thirds of the way to the unit are done, in milliseconds. */
const EASING = 90;
/** Pictures of a tab in the background do not count in full, in milliseconds. */
const LONGEST_FRAME = 100;
interface Point {
    x: number;
    y: number;
}
/** Keeps a unit in the middle of the view until the player moves the view or lets go of the unit. */
export class FollowUnitCmd {
    private unit?: any;
    /** How far the unit is still away from the middle. */
    private offset: Point = { x: 0, y: 0 };
    /** Where the view was led to in the last picture, and how near it was. */
    private place?: Point;
    private zoom = 1;
    private lastTime?: number;
    constructor(private readonly unitSelectionHandler: any, private readonly renderableManager: any, private readonly mapPanningHelper: any, private readonly worldScene: any) { }
    init(): void {
        this.unitSelectionHandler.onUserSelectionUpdate.subscribe(this.end);
    }
    dispose(): void {
        this.unitSelectionHandler.onUserSelectionUpdate.unsubscribe(this.end);
        this.end();
    }
    /** Of the unit that is followed. */
    get uiName(): string | undefined {
        return this.unit && this.renderableManager.getRenderableByGameObject(this.unit)?.getUiName?.();
    }
    /** @returns False if there is nobody to follow */
    execute(): boolean {
        const unit = this.unitSelectionHandler.getSelectedUnits()[0], wasFollowing = !!this.unit;
        this.end();
        const target = !wasFollowing && unit && this.findTarget(unit);
        if (target) {
            const { cameraPan } = this.worldScene, from = cameraPan.getPan();
            this.unit = unit;
            this.offset = { x: from.x - target.x, y: from.y - target.y };
            this.worldScene.onBeforeCameraUpdate.subscribe(this.handleFrame);
        }
        return wasFollowing || !!target;
    }
    private readonly end = (): void => {
        if (this.unit) {
            this.unit = this.place = this.lastTime = undefined;
            this.worldScene.onBeforeCameraUpdate.unsubscribe(this.handleFrame);
        }
    };
    private readonly handleFrame = (time: number): void => {
        const { worldScene: { cameraPan, cameraZoom }, unit, offset } = this, zoom = cameraZoom.getZoom();
        // Coming nearer moves the view as well, that is no reason to let the unit go.
        const isMoved = this.place && zoom === this.zoom && !pointEquals(cameraPan.getPan(), this.place);
        const target = !isMoved && this.unitSelectionHandler.getSelectedUnits().includes(unit) && this.findTarget(unit);
        if (!target) {
            this.end();
            return;
        }
        const left = Math.exp(-Math.min(LONGEST_FRAME, time - (this.lastTime ?? time)) / EASING);
        offset.x *= left;
        offset.y *= left;
        cameraPan.setPan({ x: target.x + offset.x, y: target.y + offset.y, height: target.height });
        this.place = cameraPan.getPan();
        this.zoom = zoom;
        this.lastTime = time;
    };
    /** Not in whole pixels like other places, a slow unit would seem to go in steps. */
    private findTarget(unit: any): (Point & { height: number }) | undefined {
        const position = this.renderableManager.getRenderableByGameObject(unit)?.getPosition();
        if (position) {
            const { x, y } = IsoCoords.vecWorldToScreen(position), origin = this.mapPanningHelper.getScreenPanOrigin();
            return { x: x - origin.x, y: y - origin.y, height: position.y };
        }
    }
}
