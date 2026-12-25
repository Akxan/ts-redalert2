import type { WorldScene } from '@/engine/renderable/WorldScene';
import { controlLessons, Lesson } from '@/gui/screen/game/ControlLessons';
import { GroundRay, type RayTile } from '@/engine/util/GroundRay';
/** Radians per pixel that the mouse moves. */
const YAW_PER_PIXEL = 0.0055;
const PITCH_PER_PIXEL = 0.0035;
/** Pixels. The hand that clicks moves the mouse a little: a turn begins after a short way that takes a while, or after a long one. */
const DEAD_ZONE = 5;
const LONG_WAY = 24;
/** Milliseconds. */
const CLICK_TIME = 120;
/** Of the mouse events, which tell all buttons that are held. */
const RIGHT_BUTTON = 2;
interface GameMap {
    tiles: { getByMapCoords(rx: number, ry: number): RayTile | undefined };
}
/**
 * Turns the view while the right button is held and the mouse moves. The land follows the mouse and the pointer stays
 * where it is. A click with the middle button leads back to the direction and the height of the beginning.
 */
export class ViewTurnHandler {
    private readonly ray: GroundRay<RayTile>;
    /** Time of the press. */
    private pressedAt?: number;
    private way = 0;
    private isActive = false;
    private window?: Window;
    constructor(private readonly worldScene: WorldScene, map: GameMap) {
        this.ray = new GroundRay(map.tiles, worldScene);
    }
    init(window: Window): void {
        this.window = window;
        // Before everybody else, so that nobody moves the pointer.
        window.addEventListener('mousemove', this.handleMouseMove, true);
        window.addEventListener('blur', this.release);
    }
    dispose(): void {
        const { window } = this;
        window?.removeEventListener('mousemove', this.handleMouseMove, true);
        window?.removeEventListener('blur', this.release);
        this.window = undefined;
        this.release();
    }
    /** Only the 3D view can be seen from all sides. */
    get canTurn(): boolean {
        return !!this.worldScene.pipeline;
    }
    /** The button is down, and it is not decided yet whether this becomes a click. */
    get isHeld(): boolean {
        return this.pressedAt !== undefined;
    }
    get isTurning(): boolean {
        return this.isActive;
    }
    /**
     * The right button went down on the battlefield.
     * @param time Of the event
     */
    begin(time: number): void {
        this.pressedAt = time;
        this.way = 0;
        this.isActive = false;
    }
    /** @returns True if the view has been turned, so that this was no click */
    finish(): boolean {
        const { isActive } = this;
        this.release();
        return isActive;
    }
    /** @returns False if the view is the usual one already */
    reset(): boolean {
        const { rig, cameraZoom } = this.worldScene, isTurned = !rig.isClassic || rig.isTurning;
        if (isTurned) {
            this.focus();
            rig.reset();
        }
        const isZoomed = cameraZoom.returnHome();
        if (isTurned || isZoomed) {
            controlLessons.learn(Lesson.Reset);
        }
        return isTurned || isZoomed;
    }
    readonly release = (): void => {
        this.pressedAt = undefined;
        this.isActive = false;
    };
    private readonly handleMouseMove = (event: MouseEvent): void => {
        if (this.pressedAt === undefined) {
            return;
        }
        if (!(event.buttons & RIGHT_BUTTON)) {
            // It was released where nobody told us.
            this.release();
            return;
        }
        const { movementX, movementY } = event;
        if (!this.isActive) {
            this.way += Math.hypot(movementX, movementY);
            if (this.way <= DEAD_ZONE || (this.way <= LONG_WAY && event.timeStamp - this.pressedAt < CLICK_TIME)) {
                return;
            }
            this.isActive = true;
            this.focus();
            controlLessons.learn(Lesson.Turn);
        }
        event.stopImmediatePropagation();
        this.worldScene.rig.turnBy(-movementX * YAW_PER_PIXEL, movementY * PITCH_PER_PIXEL);
    };
    /** The camera turns around the ground in the middle of the view. */
    private focus(): void {
        const { viewport: { x, y, width, height }, cameraPan, rig } = this.worldScene, { ray } = this;
        if (ray.cast({ x: x + width / 2, y: y + height / 2 })) {
            cameraPan.setPan({ ...rig.focusOn(ray.point), height: ray.point.y });
        }
    }
}
