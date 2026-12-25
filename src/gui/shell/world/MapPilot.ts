import { clamp, toU, toV } from './geo';
import { Glides } from './Glides';
import { MapCamera, type CameraPose } from './MapCamera';
import type { Box, MapView, Point } from './WorldMap';
/** Another part of the window is free: the camera slides over. */
const SLIDE_MS = 300;
/** A flight in the middle of which the window changes takes at least so long to its end. */
const RESUME_MS = 500;
/** The longest way takes so much more time than a short one. */
const LONGER = 0.6;
/** The page is laid out anew after the window has changed. Until then nothing slides. */
const SETTLE_MS = 250;
/** So far the camera leans over to the pointer, in parts of the width, and how fast. Narrow windows have no room for it. */
const LEAN = 0.006, LEAN_MS = 130, NARROW = 1.5;
/**
 * Map pixels in the height of the window for which the sizes of the countries were chosen: windows with more of them show a country a little
 * larger. It is shown as if at least so many of them were free, and may reach under the plates then.
 */
const USUAL_HEIGHT = 430, LEAST_FREE = 180;
/** The world on a ready picture, that can only be looked at from straight above: pixels round it, and its ends in the north and south. */
export interface FlatWorld {
    readonly width: number;
    readonly top: number;
    readonly bottom: number;
}
/** Views of so little of the world are twice as large on the ready picture. */
const NEAR_SPAN = 0.2;
/** Moves the camera: on flights to another view, into the part of the window that is free, and a little towards the pointer. */
export class MapPilot {
    readonly camera = new MapCamera();
    view?: MapView;
    free?: Box;
    pointer?: Point;
    private flat?: FlatWorld;
    /** Jumps instead of flights. */
    isStill = false;
    /** Page pixels per picture pixel, and the size of the window in page pixels. */
    private unit = 2;
    private width = 1;
    private height = 1;
    private readonly glides = new Glides();
    private target?: CameraPose;
    private lean = 0;
    private isLeaning = false;
    private isAimOld = false;
    /** It has jumped since the last picture. */
    private hasJumped = true;
    private isSeen = false;
    private settledAt = 0;
    constructor(private readonly now: () => number = () => performance.now()) { }
    /** Does the camera move, or will it with the next picture? */
    get isFlying(): boolean {
        return this.isAimOld || this.isLeaning || this.glides.isBusy;
    }
    resize(width: number, height: number, unit: number): void {
        const { camera } = this;
        Object.assign(this, { width, height, unit });
        camera.width = Math.ceil(width / unit);
        camera.height = Math.ceil(height / unit);
        this.settledAt = this.now() + SETTLE_MS;
        if (this.view) {
            // The first click opens the full screen in the middle of a flight.
            const rest = this.glides.timeLeft(camera.pose);
            this.fly(rest && Math.max(rest, RESUME_MS));
        }
        this.jump();
    }
    flyTo(view: MapView, ms: number): void {
        const isKnown = this.view && isSame(this.view, view);
        this.view = view;
        if (isKnown) {
            // At most another part of the window is free.
            this.isAimOld = true;
        }
        else {
            this.fly(ms, true);
        }
    }
    setFreePart(free?: Box): void {
        this.isAimOld ||= !isSame(this.free, free);
        this.free = free;
    }
    /**
     * @param isSeen Is there a picture of the map? Without one there is nobody who could follow a flight
     * @returns Whether the camera is no longer where it was at the last picture
     */
    advance(millis: number, isSeen = true): boolean {
        const { glides, camera } = this;
        if (this.isAimOld && this.view) {
            this.catchUp();
        }
        this.isSeen = isSeen;
        const wasFlying = glides.isBusy, hasJumped = this.hasJumped;
        this.hasJumped = false;
        glides.advance(millis);
        if (this.leanOver(millis) || wasFlying || hasJumped) {
            camera.aim();
            return true;
        }
        return false;
    }
    settle(): void {
        this.glides.finish();
        this.jump();
    }
    /** Another painter: the views may lie elsewhere for it. */
    setFlat(flat?: FlatWorld): void {
        if (flat !== this.flat) {
            this.flat = flat;
            if (this.view) {
                this.fly(0);
            }
        }
    }
    /** Where the camera has to stand for a view in this window. */
    private poseOf(view: MapView): CameraPose {
        const { width, height, camera, unit, flat } = this, free = this.free ?? { x: 0, y: 0, width, height };
        const at = view.at ?? { x: (free.x + free.width / 2) / width, y: (free.y + free.height / 2) / height };
        const span = view.span ?? (view.freeSpan !== undefined ? view.freeSpan * USUAL_HEIGHT / Math.max(LEAST_FREE, free.height / unit) : Math.max(view.minSpan ?? 0, camera.spanFor(view.width, free.width / unit)));
        const pose = { lon: camera.nearest(view.lon), lat: view.lat, span: clamp(span, 0.02, 1.6), tilt: view.tilt ?? 36, x: at.x, y: at.y };
        if (flat) {
            pose.tilt = 0;
            pose.span = camera.height / (flat.width * (pose.span < NEAR_SPAN ? 2 : 1));
            const v = toV(pose.lat), top = clamp(v - pose.y * pose.span, flat.top, Math.max(flat.top, flat.bottom - pose.span));
            pose.y = (v - top) / pose.span;
        }
        return pose;
    }
    /** @param isNew No if the camera is on its way there already */
    private fly(ms: number, isNew = false): void {
        const { camera: { pose }, glides, flat } = this, target = this.target = this.poseOf(this.view!);
        // A long way is flown higher up and takes a little longer.
        const way = Math.hypot(toU(target.lon) - toU(pose.lon), toV(target.lat) - toV(pose.lat)), hop = flat ? 0 : Math.min(0.5, way * 1.1);
        glides.start(pose, target, this.isStill || !this.isSeen ? 0 : ms * (isNew ? 1 + Math.min(LONGER, way * 1.6) : 1), (values, progress) => { values.span *= 1 + hop * Math.sin(progress * Math.PI); });
        this.isAimOld = false;
        if (!glides.isBusy) {
            this.jump();
        }
    }
    /** What lies where is asked for at once, the picture comes later. */
    private jump(): void {
        this.camera.aim();
        this.hasJumped = true;
    }
    /** The free part of the window has changed, perhaps several times. */
    private catchUp(): void {
        const { target, camera, glides } = this, next = this.poseOf(this.view!), rest = glides.timeLeft(camera.pose);
        this.isAimOld = false;
        if (!target || Math.abs(next.x - target.x) + Math.abs(next.y - target.y) + Math.abs(next.span - target.span) + Math.abs(next.lat - target.lat) > 1e-4) {
            this.fly(rest ? Math.max(rest, SLIDE_MS) : this.now() < this.settledAt ? 0 : SLIDE_MS);
        }
    }
    /** In whole pixels: the picture is only pushed aside, it does not shimmer. */
    private leanOver(millis: number): boolean {
        const { pointer, camera, width, height } = this;
        const goal = pointer && !this.isStill && width / height >= NARROW ? (1 - pointer.x / width * 2) * LEAN * camera.width : 0;
        this.isLeaning = Math.abs(goal - this.lean) > 0.5;
        if (this.isLeaning) {
            this.lean += (goal - this.lean) * (1 - Math.exp(-millis / LEAN_MS));
        }
        const lean = Math.round(this.lean);
        if (lean === camera.lean) {
            return false;
        }
        camera.lean = lean;
        return true;
    }
}
/** Are two descriptions the same, down to their parts? */
export function isSame(a: unknown, b: unknown): boolean {
    return a === b || JSON.stringify(a) === JSON.stringify(b);
}
