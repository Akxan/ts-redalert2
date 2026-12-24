import { pointEquals } from '@/util/geometry';
/** Time in which about two thirds of the way are done, in milliseconds. */
const EASING = 55;
/** Pictures of a tab in the background do not count in full, in milliseconds. */
const LONGEST_FRAME = 100;
/** Nearer than this counts as there, in pixels. */
const ARRIVED = 0.25;
interface Place {
    x: number;
    y: number;
    /** Of the ground. */
    height: number;
}
/** Leads the view smoothly to places that change in steps, like those below the pointer on the minimap. */
export class ViewGlide {
    private target?: Place;
    private lastTime?: number;
    /** Where the view has been led to. */
    private place?: Place;
    constructor(private readonly worldScene: any) { }
    to(target: Place): void {
        if (!this.target) {
            this.worldScene.onBeforeCameraUpdate.subscribe(this.onFrame);
        }
        this.target = target;
    }
    stop(): void {
        this.worldScene.onBeforeCameraUpdate.unsubscribe(this.onFrame);
        this.target = this.place = this.lastTime = undefined;
    }
    private readonly onFrame = (time: number): void => {
        const { target, place, worldScene: { cameraPan, rig } } = this, from = cameraPan.getPan();
        if (!target || (place && !pointEquals(from, place))) {
            // Something else has moved the view.
            this.stop();
            return;
        }
        const share = 1 - Math.exp(-Math.min(LONGEST_FRAME, time - (this.lastTime ?? time)) / EASING);
        const isThere = Math.hypot(target.x - from.x, target.y - from.y) < ARRIVED;
        const fromHeight = place?.height ?? rig?.focusHeight ?? target.height, ease = (now: number, then: number) => isThere ? then : now + (then - now) * share;
        const height = ease(fromHeight, target.height);
        cameraPan.setPan({ x: ease(from.x, target.x), y: ease(from.y, target.y), height });
        const reached = cameraPan.getPan();
        if (isThere || (share && pointEquals(reached, from))) {
            // Or at the border of the map, where it cannot get any closer.
            this.stop();
            return;
        }
        this.lastTime = time;
        this.place = { ...reached, height };
    };
}
