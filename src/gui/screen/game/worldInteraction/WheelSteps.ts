import type { CameraZoom } from '@/engine/renderable/CameraZoom';
/** Milliseconds without an event after which the wheel or the fingers have started anew. */
const PAUSE = 140;
/** The notches of a wheel are further apart than the events of a touchpad, in milliseconds. */
const NOTCH_GAP = 25;
/** No mouse reports less for one notch: 4 on a Mac when the wheel turns slowly, 48 to 120 elsewhere. */
const SMALLEST_NOTCH = 4;
/** Way on a touchpad, or of a wheel that spins, from one level to the next. */
const WAY = 90;
export interface WheelTurn {
    /** Levels to go, positive when turned away from the user. */
    levels: number;
    /** A notch leads to the next level, fingers also stop in between. */
    isNotch: boolean;
}
/** Makes the same movement of the very different events of mouse wheels and touchpads. */
export class WheelSteps {
    private lastTime = -Infinity;
    private areFingers = false;
    /** @param delta As the browser reports it, positive when turned towards the user */
    read(delta: number, time: number): WheelTurn {
        const gap = time - this.lastTime, size = Math.abs(delta);
        this.lastTime = time;
        this.areFingers = (this.areFingers && gap <= PAUSE) || size > 0 && size < SMALLEST_NOTCH;
        const isNotch = !this.areFingers && gap >= NOTCH_GAP && size > 0;
        return { levels: isNotch ? -Math.sign(delta) : -delta / WAY, isNotch };
    }
    /** @param anchor What is seen here stays in its place. Pixels of the screen, counted from the middle of the view. */
    turn(zoom: CameraZoom, event: { wheelDeltaY: number; timeStamp: number }, anchor?: { x: number; y: number }): void {
        const { levels, isNotch } = this.read(event.wheelDeltaY, event.timeStamp);
        if (isNotch) {
            zoom.step(levels, anchor);
        }
        else if (levels) {
            zoom.follow(levels, anchor);
        }
    }
}
