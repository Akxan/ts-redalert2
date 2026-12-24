import { BoxedVar } from '../../util/BoxedVar';
import { EventDispatcher } from '../../util/event';
interface Point {
    x: number;
    y: number;
}
/** Magnifications the view comes to rest at. Whole numbers show every pixel in the same size. */
const LEVELS = [0.5, 0.6, 0.75, 0.85, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4];
/** Every doubling has four levels. */
const LEVEL_WAY = Math.LN2 / 4;
/**
 * How strongly the view is drawn to a new magnification, per second. It starts and stops softly like on a damped spring,
 * and several notches of the wheel become one movement.
 */
const PULL = 15;
/** Closer than this counts as arrived, for the way and for the speed. */
const ARRIVED = 0.0005;
const RESTING_SPEED = 0.03;
/** Seconds without a movement of the fingers after which the view goes on to a magnification with clean pixels. */
const SETTLE_AFTER = 0.16;
/** Share of the way to the next level from which on the view does not return to where it came from. */
const NO_RETURN = 0.25;
/** Frames of a tab in the background do not count in full. */
const LONGEST_FRAME = 100;
/** Pixels of the map that a match shows from top to bottom at least, unless the window is smaller. */
const LEAST_START_VIEW = 540;
/** The 3D view shows people in their real size, which is less than in the pictures. */
const LEAST_START_VIEW_3D = 470;
const CLOSEST_START = 2;
/** Largest denominator among the levels. */
const FINEST_FRACTION = 20;
/**
 * How far the view has to move so that no pixel of the screen lies exactly on the border of two pixels of the map.
 * There the rounding decides which one is drawn, and dark seams show up between the tiles of the ground.
 * @param size Width or height of the view in pixels of the screen
 * @param offset How far the map is moved already
 * @returns A fraction of a pixel of the map, 0 while the view glides from one magnification to the next
 */
export function avoidPixelBorders(zoom: number, size: number, offset: number = 0): number {
    if (zoom === 1 && size % 2 === 0) {
        return 0;
    }
    for (let lower = 1; lower <= FINEST_FRACTION; lower++) {
        const upper = Math.round(zoom * lower);
        if (Math.abs(zoom * lower - upper) < 1e-6) {
            // The pixels of the screen hit the pixels of the map at this many places. Pictures of odd size start at half a pixel.
            const spacing = 1 / upper;
            const wanted = spacing / (upper % 2 ? 4 : 2);
            const shift = wanted - ((1 - size) / 2) * lower * spacing - offset;
            return shift - Math.round(shift / spacing) * spacing;
        }
    }
    return 0;
}
/**
 * The magnification a match starts with. Large windows would show soldiers tiny, so they get closer to the ground.
 * @param height Height of the view in game pixels
 * @param outputScale Pixels of the screen per game pixel. Every pixel of a picture covers a whole number of them.
 * @param is3D Whether the battlefield consists of models, which look the same at any magnification
 */
export function findStartZoom(height: number, outputScale: number, is3D: boolean = false): number {
    return LEVELS.filter((level) => level >= 1 && level <= CLOSEST_START && (is3D || Number.isInteger(level * outputScale)) &&
        height / level >= (is3D ? LEAST_START_VIEW_3D : LEAST_START_VIEW)).pop() ?? 1;
}
/** Magnification of the battlefield, 1 = one pixel of the map per pixel of the screen. */
export class CameraZoom {
    /** The magnification a match starts with. */
    home = 1;
    private zoom = 1;
    private target = 1;
    /** Change of the logarithm of the magnification per second. */
    private speed = 0;
    private min = LEVELS[0];
    private max = LEVELS[LEVELS.length - 1];
    private anchor: Point = { x: 0, y: 0 };
    private lastTime?: number;
    /** While fingers on a touchpad hold the view between two levels. */
    private hold?: { direction: number; rest: number };
    private readonly _onChange = new EventDispatcher<CameraZoom, number>();
    constructor(private readonly freeCamera: BoxedVar<boolean>) { }
    /** Tells the new magnification, also for every step in between. */
    get onChange() {
        return this._onChange.asEvent();
    }
    getZoom(): number {
        return this.zoom;
    }
    isGliding(): boolean {
        return this.zoom !== this.target;
    }
    /** @param min Below this the view would reach beyond the map */
    setLimits(min: number, max: number = LEVELS[LEVELS.length - 1]): void {
        this.min = Math.min(min, max);
        this.max = max;
        this.target = this.clamp(this.target);
        if (this.zoom !== this.clamp(this.zoom)) {
            this.setZoom(this.zoom);
        }
    }
    /** Jumps to a magnification. */
    setZoom(zoom: number): void {
        this.target = this.clamp(zoom);
        this.speed = 0;
        this.hold = undefined;
        this.apply(this.target);
    }
    /**
     * Glides back to the magnification of the beginning.
     * @returns False if it is there already
     */
    returnHome(): boolean {
        const home = this.clamp(this.home);
        if (this.target === home) {
            return false;
        }
        this.anchor = { x: 0, y: 0 };
        this.hold = undefined;
        this.target = home;
        return true;
    }
    /**
     * Goes to the next magnification.
     * @param steps Positive to come closer
     * @param anchor What is seen here stays in its place. Pixels of the screen, counted from the middle of the view.
     */
    step(steps: number, anchor: Point = { x: 0, y: 0 }): void {
        this.anchor = { ...anchor };
        this.hold = undefined;
        for (let i = Math.abs(steps); i > 0; i--) {
            const next = steps > 0
                ? LEVELS.find((level) => level > this.target * (1 + ARRIVED))
                : [...LEVELS].reverse().find((level) => level < this.target * (1 - ARRIVED));
            this.target = this.clamp(next ?? this.target);
        }
    }
    /**
     * Follows the fingers on a touchpad, also to places between two levels.
     * @param way Share of the way from one level to the next, positive to come closer
     */
    follow(way: number, anchor: Point = { x: 0, y: 0 }): void {
        this.anchor = { ...anchor };
        this.target = this.clamp(this.target * Math.exp(way * LEVEL_WAY));
        this.hold = { direction: Math.sign(way), rest: 0 };
    }
    /**
     * Comes closer to the chosen magnification.
     * @param time Milliseconds
     * @returns How far the view has to move so that the anchor stays in its place, in pixels of the map. Undefined if nothing changed.
     */
    update(time: number): Point | undefined {
        const seconds = Math.min(LONGEST_FRAME, Math.max(0, time - (this.lastTime ?? time))) / 1000;
        this.lastTime = time;
        if (this.hold && (this.hold.rest += seconds) >= SETTLE_AFTER) {
            this.target = this.clamp(findLevel(this.target, this.hold.direction));
            this.hold = undefined;
        }
        if (this.zoom === this.target) {
            this.speed = 0;
            return undefined;
        }
        const last = this.zoom;
        const distance = Math.log(last / this.target);
        const pull = this.speed + PULL * distance;
        const fading = Math.exp(-PULL * seconds);
        const rest = (distance + pull * seconds) * fading;
        this.speed = (this.speed - PULL * pull * seconds) * fading;
        const next = this.clamp(this.target * Math.exp(rest));
        if (Math.abs(rest) < ARRIVED && Math.abs(this.speed) < RESTING_SPEED) {
            this.speed = 0;
            this.apply(this.target);
        }
        else {
            this.apply(next);
        }
        const shift = 1 / last - 1 / this.zoom;
        return { x: this.anchor.x * shift, y: this.anchor.y * shift };
    }
    private apply(zoom: number): void {
        if (this.zoom !== zoom) {
            this.zoom = zoom;
            this._onChange.dispatch(this, zoom);
        }
    }
    private clamp(zoom: number): number {
        return this.freeCamera.value ? Math.max(0.1, zoom) : Math.min(this.max, Math.max(this.min, zoom));
    }
}
/** The closest level, or the next one if a good part of the way there is done. */
function findLevel(zoom: number, direction: number): number {
    const distanceTo = (level: number) => Math.abs(Math.log(level / zoom) / LEVEL_WAY - direction * NO_RETURN);
    return LEVELS.reduce((best, level) => distanceTo(level) < distanceTo(best) ? level : best);
}
