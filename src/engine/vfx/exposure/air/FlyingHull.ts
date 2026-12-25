import { GRAVITY } from "@/engine/view3d/things/proportions";
import type { Flow } from "../../air/AirField";
import type { WeatherPose } from "../../core/WeatherPose";
/** How something flies: what the air does to it, and how its pilot answers. */
export interface Flying {
    /** World units per second squared for each unit per second that the air is faster than he expects, over the ground and upwards. */
    readonly give: number;
    readonly giveUp: number;
    /** Radians per second in which the pilot brings it back to its place, and share of a swing that is lost. */
    readonly hold: number;
    readonly holding: number;
    /** The same for how quickly it leans. */
    readonly lean: number;
    readonly leaning: number;
    /** Radians for each unit per second: by which a gust throws it over, by which it lies against a wind that it knows, and by which its tail turns away. */
    readonly thrown: number;
    readonly trim: number;
    readonly turned: number;
    /** Share of all leaning that is left along its length. */
    readonly nod: number;
    /** Seconds until the pilot knows the wind. */
    readonly habit: number;
    /** Whirls in a strong wind as a share of its speed, and swings per second in which they shake it. */
    readonly rough: number;
    readonly shaking: number;
}
export const HELICOPTER: Flying = {
    give: 0.085, giveUp: 0.12, hold: 1.4, holding: 0.55, lean: 5.4, leaning: 0.42, thrown: 1.9e-4, trim: 1.15e-4, turned: 1.3e-4, nod: 0.75, habit: 1.5, rough: 0.2, shaking: 0.55,
};
export const PLANE: Flying = {
    give: 0.05, giveUp: 0.12, hold: 2.6, holding: 0.5, lean: 8, leaning: 0.3, thrown: 1.7e-4, trim: 2e-5, turned: 3e-5, nod: 0.3, habit: 0.7, rough: 0.34, shaking: 1.7,
};
export const AIRSHIP: Flying = {
    give: 0.045, giveUp: 0.03, hold: 0.5, holding: 0.7, lean: 1.3, leaning: 0.4, thrown: 5e-5, trim: 3e-5, turned: 1.6e-4, nod: 0.6, habit: 4, rough: 0.12, shaking: 0.16,
};
/** World units per second from which on a gust pushes more than twice as hard when it is twice as fast. */
const HARD = 1100;
/** It goes no further from its place than this, and leans no further. */
const MOST_WAY = 48;
const MOST_LEAN = 0.42;
const FURTHEST_LEAN = 0.5;
/** The front of an explosion pushes a flat side so many times harder than the air that moves behind it. */
const SHOCK = 14;
/** Somebody who has just taken off finds the wind at once: seconds for that, and how much longer he takes for each second in the air. */
const TAKE_OFF = 0.12;
const SETTLING = 0.5;
/** Speed of the tail, and share of a swing that it loses. */
const TAIL = 2.4;
const TAIL_DAMPING = 0.32;
/** World units per second of the whirls close to the tornado, and of those below a rotor that hangs just above the ground. */
const WILD = 900;
const WALLOW = 170;
/** Seconds in which it is back in its place when it has landed. */
const LANDED = 0.28;
const LONGEST_STEP = 0.034;
const clamp = (value: number, most: number) => Math.min(most, Math.max(-most, value));
/** What moving air does to something that flies. A gust throws it over and carries it along, the pilot notices that, leans against it and comes back, a little too far at first. */
export class FlyingHull {
    private wayX = 0;
    private wayY = 0;
    private wayZ = 0;
    private speedX = 0;
    private speedY = 0;
    private speedZ = 0;
    private leanX = 0;
    private leanZ = 0;
    private leaningX = 0;
    private leaningZ = 0;
    private turn = 0;
    private turning = 0;
    /** The wind that its pilot knows. */
    private knownX = NaN;
    private knownY = 0;
    private knownZ = 0;
    /** Seconds in the air. */
    private age = 0;
    /**
     * @param heft 0 = a light one, 1 = a heavy one that minds the wind less
     * @param phase So that neighbours do not sway in step
     */
    constructor(private readonly kind: Flying, heft: number, private readonly phase: number) {
        this.share = 1 - 0.45 * heft;
    }
    private readonly share: number;
    get isAtRest(): boolean {
        return !this.wayX && !this.wayY && !this.wayZ && !this.leanX && !this.leanZ && !this.turn;
    }
    /**
     * @param air What blows there, world units per second
     * @param shock 0 to 1, the front of an explosion that passes right now
     * @param whirl 0 to 1, how close the tornado is
     * @param low 0 to 1, how much of its own air it meets again because the ground is close
     * @param aheadX Unit vector to its front
     * @param isSteady Somebody wants less movement on the screen
     */
    step(dt: number, time: number, air: Readonly<Flow>, shock: number, whirl: number, low: number, aheadX: number, aheadZ: number, isSteady: boolean): void {
        if (Number.isNaN(this.knownX)) {
            this.knownX = air.x;
            this.knownY = air.y;
            this.knownZ = air.z;
        }
        const { kind, phase, share } = this, near = 1 - Math.exp(-dt / Math.min(kind.habit, TAKE_OFF + this.age * SETTLING));
        this.age += dt;
        this.knownX += (air.x - this.knownX) * near;
        this.knownY += (air.y - this.knownY) * near;
        this.knownZ += (air.z - this.knownZ) * near;
        const wind = Math.sqrt(this.knownX * this.knownX + this.knownZ * this.knownZ), pace = kind.shaking * Math.PI * 2;
        const wild = isSteady ? 0 : wind * kind.rough + WILD * whirl * whirl + WALLOW * low;
        let gustX = air.x - this.knownX + wild * (Math.sin(time * pace + phase) + 0.6 * Math.sin(time * pace * 2.3 + phase * 3));
        let gustY = air.y - this.knownY + wild * 0.6 * (Math.sin(time * pace * 1.3 + phase * 2) + 0.6 * Math.sin(time * pace * 2.9 + phase * 5));
        let gustZ = air.z - this.knownZ + wild * (Math.sin(time * pace * 0.9 + phase * 4) + 0.6 * Math.sin(time * pace * 2.1 + phase * 6));
        const hard = (1 + Math.sqrt(gustX * gustX + gustY * gustY + gustZ * gustZ) / HARD) * (1 + SHOCK * shock) * share;
        gustX *= hard;
        gustY *= hard;
        gustZ *= hard;
        const count = Math.min(6, Math.ceil(dt / LONGEST_STEP)), part = dt / count;
        for (let i = 0; i < count; i++) {
            this.fly(part, gustX, gustY, gustZ, aheadX, aheadZ);
        }
    }
    /** It has landed: what is left of its flight goes away. */
    settle(dt: number): void {
        const keep = this.isAtRest ? 0 : Math.exp(-dt / LANDED);
        const isOver = keep * (Math.abs(this.wayX) + Math.abs(this.wayY) + Math.abs(this.wayZ) + 60 * (Math.abs(this.leanX) + Math.abs(this.leanZ) + Math.abs(this.turn))) < 0.05;
        const left = isOver ? 0 : keep;
        this.wayX *= left;
        this.wayY *= left;
        this.wayZ *= left;
        this.leanX *= left;
        this.leanZ *= left;
        this.turn *= left;
        this.speedX = this.speedY = this.speedZ = this.leaningX = this.leaningZ = this.turning = 0;
        this.knownX = NaN;
        this.age = 0;
    }
    /** Adds its movement to that of the hull. */
    add(pose: WeatherPose): void {
        pose.leanX += this.leanX;
        pose.leanZ += this.leanZ;
        pose.wayX += this.wayX;
        pose.wayZ += this.wayZ;
        pose.lift += this.wayY;
        pose.turn += this.turn;
    }
    private fly(dt: number, gustX: number, gustY: number, gustZ: number, aheadX: number, aheadZ: number): void {
        const { kind } = this, { hold, holding, lean, leaning, thrown, trim, nod } = kind;
        // It leans against the wind that the pilot knows, and towards the place to which he wants to return.
        const trimX = -this.knownX * trim * this.share, trimZ = -this.knownZ * trim * this.share;
        const wantX = -(this.wayX * hold * hold + this.speedX * 2 * holding * hold) / GRAVITY, wantZ = -(this.wayZ * hold * hold + this.speedZ * 2 * holding * hold) / GRAVITY;
        let toX = trimX + wantX + gustX * thrown, toZ = trimZ + wantZ + gustZ * thrown;
        const along = (toX * aheadX + toZ * aheadZ) * (1 - nod);
        toX = clamp(toX - along * aheadX, MOST_LEAN);
        toZ = clamp(toZ - along * aheadZ, MOST_LEAN);
        this.leaningX += ((toX - this.leanX) * lean * lean - this.leaningX * 2 * leaning * lean) * dt;
        this.leaningZ += ((toZ - this.leanZ) * lean * lean - this.leaningZ * 2 * leaning * lean) * dt;
        this.leanX += this.leaningX * dt;
        this.leanZ += this.leaningZ * dt;
        const size = Math.sqrt(this.leanX * this.leanX + this.leanZ * this.leanZ);
        if (size > FURTHEST_LEAN) {
            this.leanX *= FURTHEST_LEAN / size;
            this.leanZ *= FURTHEST_LEAN / size;
            this.leaningX *= 0.5;
            this.leaningZ *= 0.5;
        }
        this.speedX += (gustX * kind.give + (wantX + (this.leanX - trimX - wantX) * 0.5) * GRAVITY) * dt;
        this.speedZ += (gustZ * kind.give + (wantZ + (this.leanZ - trimZ - wantZ) * 0.5) * GRAVITY) * dt;
        const climb = hold * 1.25;
        this.speedY += (gustY * kind.giveUp - this.wayY * climb * climb - this.speedY * 2 * holding * climb) * dt;
        this.wayX = this.go(this.wayX, this.speedX, dt);
        this.wayY = this.go(this.wayY, this.speedY, dt);
        this.wayZ = this.go(this.wayZ, this.speedZ, dt);
        const across = gustZ * aheadX - gustX * aheadZ;
        this.turning += ((-across * kind.turned - this.turn) * TAIL * TAIL - this.turning * 2 * TAIL_DAMPING * TAIL) * dt;
        this.turn = clamp(this.turn + this.turning * dt, 0.35);
    }
    /** The further away it is the slower it gets there: nothing stops it at once. */
    private go(way: number, speed: number, dt: number): number {
        const room = way * speed > 0 ? Math.max(0, 1 - (way / MOST_WAY) ** 2) : 1;
        return way + speed * room * dt;
    }
}
