import type { WorldScene } from '@/engine/renderable/WorldScene';
import { controlLessons, Lesson } from '@/gui/screen/game/ControlLessons';
import { GroundRay, type RayTile } from '@/engine/util/GroundRay';
import { rectContainsPoint } from '@/util/geometry';
import { isAppleKeyboard } from '@/util/keyboard';
/** Radians per pixel that the mouse moves. */
const YAW_PER_PIXEL = 0.0055;
const PITCH_PER_PIXEL = 0.0035;
/** A hand that presses the key moves the mouse a little. In pixels. */
const DEAD_ZONE = 5;
const RESET_KEYS = new Set(['Backspace', 'Delete']);
interface GameMap {
    tiles: { getByMapCoords(rx: number, ry: number): RayTile | undefined };
}
interface Point {
    x: number;
    y: number;
}
/**
 * Turns the view while Alt is held and the mouse moves, on a Mac also with Command or fn. The land follows the mouse
 * and the pointer stays where it is. Backspace and Delete lead back to the direction and the height of the beginning.
 */
export class ViewTurnHandler {
    private readonly ray: GroundRay<RayTile>;
    private readonly isApple = isAppleKeyboard();
    /** Browsers do not say with a mouse event whether fn is held. */
    private isFnHeld = false;
    private way = 0;
    private window?: Window;
    /** @param pointer Knows where the drawn pointer is */
    constructor(private readonly worldScene: WorldScene, private readonly pointer: { getPosition(): Point }, map: GameMap) {
        this.ray = new GroundRay(map.tiles, worldScene);
    }
    init(window: Window): void {
        this.window = window;
        // Before everybody else, so that nobody moves the pointer.
        window.addEventListener('mousemove', this.handleMouseMove, true);
        window.addEventListener('keydown', this.handleKey, true);
        window.addEventListener('keyup', this.handleKey, true);
        window.addEventListener('blur', this.release);
    }
    dispose(): void {
        const { window } = this;
        window?.removeEventListener('mousemove', this.handleMouseMove, true);
        window?.removeEventListener('keydown', this.handleKey, true);
        window?.removeEventListener('keyup', this.handleKey, true);
        window?.removeEventListener('blur', this.release);
        this.window = undefined;
        this.release();
    }
    /** @returns True if the view goes back because of this key */
    resetWith(event: KeyboardEvent): boolean {
        const { key, ctrlKey, altKey, metaKey, shiftKey } = event, { rig, cameraZoom } = this.worldScene;
        if (!RESET_KEYS.has(key) || ctrlKey || altKey || metaKey || shiftKey) {
            return false;
        }
        const isTurned = !rig.isClassic || rig.isTurning;
        if (isTurned) {
            this.focus();
            rig.reset();
        }
        if (!cameraZoom.returnHome() && !isTurned) {
            return false;
        }
        event.preventDefault();
        controlLessons.learn(Lesson.Reset);
        return true;
    }
    /** Only the 3D view can be seen from all sides. */
    private get canTurn(): boolean {
        return !!this.worldScene.pipeline;
    }
    private readonly handleKey = (event: KeyboardEvent): void => {
        if (event.key === 'Fn' || event.code === 'Fn') {
            this.isFnHeld = event.type === 'keydown';
        }
        else if (event.key === 'Alt' && this.canTurn) {
            // Windows would open the menu of the browser.
            event.preventDefault();
        }
    };
    private readonly release = (): void => {
        this.isFnHeld = false;
        this.way = 0;
    };
    private readonly handleMouseMove = (event: MouseEvent): void => {
        const isHeld = event.altKey || (this.isApple && event.metaKey) || this.isFnHeld || event.getModifierState('Fn');
        // With Ctrl the player aims at an area to guard.
        if (!isHeld || event.ctrlKey || event.buttons || !this.canTurn) {
            this.way = 0;
            return;
        }
        const { movementX, movementY } = event;
        const isTurning = this.way > DEAD_ZONE;
        if (!isTurning) {
            if (!rectContainsPoint(this.worldScene.viewport, this.pointer.getPosition())) {
                return;
            }
            this.way += Math.hypot(movementX, movementY);
            if (this.way <= DEAD_ZONE) {
                return;
            }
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
