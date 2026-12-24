import { GRAVITY } from "@/engine/view3d/things/proportions";
/** How a hull goes down. Angles are radians, lengths world units. */
export interface Course {
    /** Seconds until water comes in, and from then on until it is full. */
    delay: number;
    fill: number;
    /** What it is pulled to while it fills up: bow up, and over to the right. */
    pitch: number;
    roll: number;
    /** It does not find a new balance but rolls over until its bottom is up. */
    capsizes?: boolean;
    /** How much deeper it lies when it is full. */
    settle: number;
    /** Seconds after which the last air is gone and nothing holds it any more. */
    holds: number;
    /** Speed at which it goes down in the end. */
    dive: number;
}
/** Swings per second of a ship of usual size, and how fast they calm down. */
const SWING = 1.15;
const CALM = 0.42;
const HEAVE = 1.9;
/** Seconds until it goes down at its full speed. */
const DIVE_SECONDS = 1.6;
const MOST_STEP = 1 / 30;
/** Higher above the water than this it swims no more but falls. */
const LIFTED = 34;
/** Movement of a hull that fills with water. Knows nothing of pictures. */
export class Foundering {
    pitch = 0;
    roll = 0;
    /** Height above the place where it swam. */
    heave = 0;
    pitchSpeed = 0;
    rollSpeed = 0;
    heaveSpeed = 0;
    age = 0;
    /** @param pace 1 = a destroyer. Smaller hulls are quicker */
    constructor(readonly course: Course, private pace: number) { }
    /** Share of the hull that is full of water. */
    get flood(): number {
        const share = Math.min(1, Math.max(0, (this.age - this.course.delay) / this.course.fill));
        return share * share * (3 - 2 * share);
    }
    get isGoingDown(): boolean {
        return this.age > this.course.holds;
    }
    get isInAir(): boolean {
        return this.heave > LIFTED;
    }
    update(dt: number): void {
        for (let left = dt; left > 0; left -= MOST_STEP) {
            this.step(Math.min(left, MOST_STEP));
        }
    }
    private step(dt: number): void {
        const { course, flood } = this;
        this.age += dt;
        if (this.isInAir) {
            this.heaveSpeed -= GRAVITY * dt;
            this.move(dt);
            if (!this.isInAir) {
                // The water takes most of its speed.
                this.heaveSpeed *= 0.16;
                this.pitchSpeed *= 0.4;
                this.rollSpeed *= 0.4;
            }
            return;
        }
        const swing = SWING * this.pace;
        const spring = swing * swing;
        const drag = 2 * CALM * swing;
        this.pitchSpeed += ((course.pitch * flood - this.pitch) * spring - this.pitchSpeed * drag) * dt;
        const roll = course.capsizes
            // Its own weight brings it back until there is too much water in it, then turns it over.
            ? -Math.sin(this.roll) * (1 - 2.1 * flood) + Math.sign(course.roll) * 0.22 * flood
            : course.roll * flood - this.roll;
        this.rollSpeed += (roll * spring - this.rollSpeed * drag * (course.capsizes ? 1.1 : 1)) * dt;
        if (this.isGoingDown) {
            this.heaveSpeed += ((-course.dive - this.heaveSpeed) / DIVE_SECONDS) * dt;
        }
        else {
            this.heaveSpeed += ((-course.settle * flood - this.heave) * HEAVE * HEAVE - this.heaveSpeed * 2 * 0.3 * HEAVE) * dt;
        }
        this.move(dt);
    }
    private move(dt: number): void {
        this.pitch += this.pitchSpeed * dt;
        this.roll += this.rollSpeed * dt;
        this.heave += this.heaveSpeed * dt;
    }
}
