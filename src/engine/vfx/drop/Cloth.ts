import { Vector3 } from "three";
/** Cords of a canopy, and rings of points in its cloth from the vent in the crown down to the hem. */
export const CORDS = 16;
export const RINGS = 8;
export const POINTS = CORDS * RINGS;
/** World units: how wide it is when it is full of air, and from the hem to where its cords come together. */
const RADIUS = 116;
export const CORD = 172;
/** Share of a half ball that the crown is high, and how far around it the cloth goes, in radians from the top. */
const HIGH = 0.8;
const VENT = 0.075;
const HEM = 1.84;
/** Cloth is a little wider than the way from cord to cord: that is what lets it bulge between them. */
const FULLNESS = 1.07;
/** So near two points of crumpled cloth come at most, as a share of their distance when it is stretched. */
const CRUMPLED = 0.24;
/** World units per second squared, and how fast slack cloth takes on the speed of the air. */
const GRAVITY = 500;
const DRAG = 4.2;
/** Longest step in seconds, and the most of them in a frame. */
const STEP = 1 / 40;
const MOST_STEPS = 3;
/** World units above the ground at which cloth lies, and the thickness of its folds. */
const LYING = 2.5;
const FOLDS = 9;
/** Share of its speed that lying cloth loses in a second, as an exponent. */
const FRICTION = 9;
/** From this height above the ground on it is asked where that is. */
const NEAR = 60;
const radii = new Float32Array(RINGS), lengths = new Float32Array(RINGS), chords = new Float32Array(RINGS), unevenness = new Float32Array(POINTS);
const cosines = new Float32Array(CORDS), sines = new Float32Array(CORDS);
{
    let lastRadius = 0, lastHeight = 0;
    for (let ring = 0; ring < RINGS; ring++) {
        const angle = VENT + (HEM - VENT) * ring / (RINGS - 1), radius = RADIUS * Math.sin(angle), height = RADIUS * HIGH * Math.cos(angle);
        radii[ring] = radius;
        lengths[ring] = ring ? Math.hypot(radius - lastRadius, height - lastHeight) : 0;
        chords[ring] = 2 * radius * Math.sin(Math.PI / CORDS) * FULLNESS;
        lastRadius = radius;
        lastHeight = height;
    }
    for (let cord = 0; cord < CORDS; cord++) {
        cosines[cord] = Math.cos(cord / CORDS * Math.PI * 2);
        sines[cord] = Math.sin(cord / CORDS * Math.PI * 2);
    }
    for (let i = 0; i < POINTS; i++) {
        unevenness[i] = Math.abs(Math.sin(i * 78.233 + 1.3) * 43758.5) % 1;
    }
}
/** Distance of the cloth along the hem from one cord to the next, when it is stretched. */
export function widthOf(ring: number): number {
    return chords[ring];
}
/** What moves the cloth. */
export interface Air {
    x: number;
    z: number;
    /** Height of the ground below a place. */
    floor(x: number, z: number, y: number): number;
}
const shape = { radius: new Float32Array(RINGS), height: new Float32Array(RINGS) };
/**
 * The cloth of a parachute: points that hold each other as threads do, air that blows it up into a dome, and ground on
 * which it comes to lie. As long as air is in it, it strives for the shape of a dome; without it, it is a rag.
 */
export class Cloth {
    readonly at = new Float32Array(POINTS * 3);
    private readonly speed = new Float32Array(POINTS * 3);
    private readonly last = new Float32Array(POINTS * 3);
    private readonly floors = new Float32Array(POINTS).fill(-Infinity);
    /** Where the cords come together above his shoulders. */
    readonly knot = new Vector3();
    /** Direction from there to the crown, unit length. */
    readonly up = new Vector3(0, 1, 0);
    /** Turn around that direction, in radians. */
    turn = 0;
    /** How far the cords are pulled out of the pack, 0..1. */
    stretch = 0;
    /** How far the air has got from the crown to the hem, 0..1. */
    open = 0;
    /** Seconds since it is open: it springs back and forth before it is calm. */
    age = 0;
    /** Share of the air that is still in it once nobody hangs on it any more. */
    fill = 1;
    /** Differs from canopy to canopy, 0..1. */
    constructor(private readonly seed: number) { }
    /** Lays it where it has to be, without any movement. */
    settle(): void {
        this.form();
        for (let i = 0; i < POINTS; i++) {
            this.aim(i);
            this.at[i * 3] = goal.x;
            this.at[i * 3 + 1] = goal.y;
            this.at[i * 3 + 2] = goal.z;
        }
        this.speed.fill(0);
    }
    update(dt: number, air: Air, time: number): void {
        if (dt <= 0) {
            return;
        }
        this.age += dt * (this.open >= 1 ? 1 : 0);
        this.form();
        const steps = Math.min(MOST_STEPS, Math.ceil(dt / STEP)), h = Math.min(STEP, dt / steps);
        for (let step = 0; step < steps; step++) {
            this.move(h, air, time + step * h);
        }
    }
    /** Radius and height above the knot of every ring as the air shapes it now. Its threads do not get longer: what is narrow is high. */
    private form(): void {
        const { open, stretch, age } = this, { radius, height } = shape;
        const spring = 1 + 0.17 * Math.exp(-age * 2.7) * Math.sin(age * 8.5) + 0.018 * Math.sin(age * 5.1 + this.seed * 6);
        for (let ring = 0; ring < RINGS; ring++) {
            const begin = 0.55 * ring / (RINGS - 1), full = smooth((open - begin) / 0.45);
            // Before the air has got there it is a rope of cloth, no thicker than an arm.
            radius[ring] = mix(3 + 2.5 * ring / RINGS, radii[ring] * (ring > 2 ? spring : 1), full);
        }
        const cord = CORD * mix(0.12, 1, stretch), hem = radius[RINGS - 1];
        height[RINGS - 1] = Math.sqrt(Math.max(0, cord * cord - hem * hem));
        for (let ring = RINGS - 1; ring > 0; ring--) {
            const across = radius[ring] - radius[ring - 1], length = lengths[ring] * mix(0.08, 1, stretch);
            height[ring - 1] = height[ring] + Math.sqrt(Math.max(1, length * length - across * across));
        }
    }
    /** Where a point has to be in the shape of this moment. */
    private aim(i: number): void {
        const ring = Math.floor(i / CORDS), cord = i % CORDS, { up, knot, turn } = this, radius = shape.radius[ring];
        const cos = Math.cos(turn), sin = Math.sin(turn), a = cosines[cord], b = sines[cord];
        const x = (a * cos - b * sin) * radius, z = (a * sin + b * cos) * radius, y = shape.height[ring];
        // Leans over with its cords, around the axis that lies across.
        const along = (x * up.z - z * up.x) / (1 + up.y);
        goal.x = knot.x + x * up.y + y * up.x + up.z * along;
        goal.y = knot.y + y * up.y - x * up.x - z * up.z;
        goal.z = knot.z + z * up.y + y * up.z - up.x * along;
    }
    private move(h: number, air: Air, time: number): void {
        const { at, last, speed, fill, floors, open, stretch } = this;
        const isTaut = fill > 0.98, pull = 1 - Math.exp(-h * (open < 1 ? 48 : 34) * fill * fill), slip = 1 - Math.exp(-h * DRAG), rub = 1 - Math.exp(-h * FRICTION);
        const wild = (0.35 + 0.65 * (1 - fill)) * stretch;
        last.set(at);
        for (let i = 0, p = 0; i < POINTS; i++, p += 3) {
            const ring = Math.floor(i / CORDS), loose = (ring + 1) / RINGS;
            // The wind runs along the cloth in waves.
            const wave = Math.sin(time * 7.3 + i * 2.4 + this.seed * 9) * Math.sin(time * 3.1 + ring * 1.7 + i) * 90 * wild * loose * loose;
            speed[p] += (air.x - speed[p]) * slip + wave * cosines[i % CORDS] * h * 8;
            speed[p + 1] += -GRAVITY * h - speed[p + 1] * slip;
            speed[p + 2] += (air.z - speed[p + 2]) * slip + wave * sines[i % CORDS] * h * 8;
            at[p] += speed[p] * h;
            at[p + 1] += speed[p + 1] * h;
            at[p + 2] += speed[p + 2] * h;
            if (pull > 0.001) {
                this.aim(i);
                at[p] += (goal.x - at[p]) * pull;
                at[p + 1] += (goal.y - at[p + 1]) * pull;
                at[p + 2] += (goal.z - at[p + 2]) * pull;
            }
        }
        this.hold(isTaut ? 1 : 3);
        for (let i = 0, p = 0; i < POINTS; i++, p += 3) {
            if (!isTaut) {
                // Only where cloth may touch the ground, and a quarter of the points at a time: the ground does not move.
                if (floors[i] === -Infinity || (this.turnOf(i) && at[p + 1] < floors[i] + NEAR)) {
                    floors[i] = air.floor(at[p], at[p + 2], at[p + 1] + NEAR);
                }
                const floor = floors[i] + LYING + unevenness[i] * FOLDS;
                if (at[p + 1] < floor) {
                    at[p + 1] = floor;
                    at[p] += (last[p] - at[p]) * rub * 4 * (1 - 0.7 * Math.min(1, fill * 2));
                    at[p + 2] += (last[p + 2] - at[p + 2]) * rub * 4 * (1 - 0.7 * Math.min(1, fill * 2));
                }
            }
            for (let axis = p; axis < p + 3; axis++) {
                speed[axis] = (at[axis] - last[axis]) / h;
            }
        }
        this.round = (this.round + 1) % 4;
    }
    private round = 0;
    private turnOf(i: number): boolean {
        return i % 4 === this.round;
    }
    /** Threads give way when they are pushed, but not when they are pulled. */
    private hold(times: number): void {
        const { at, knot, stretch, fill } = this, cord = CORD * mix(0.12, 1, stretch) * 1.02, loose = fill < 0.98;
        for (let time = 0; time < times; time++) {
            for (let ring = 0; ring < RINGS; ring++) {
                const first = ring * CORDS, around = chords[ring], along = lengths[ring] * 1.02;
                for (let i = 0; i < CORDS; i++) {
                    const p = (first + i) * 3;
                    keep(at, p, (first + (i + 1) % CORDS) * 3, around, loose ? around * CRUMPLED : 0);
                    if (ring) {
                        keep(at, p, p - CORDS * 3, along, loose ? along * CRUMPLED : 0);
                    }
                }
            }
            // The cords end at his shoulders, which are heavier than all of the cloth.
            for (let p = (POINTS - CORDS) * 3; p < POINTS * 3; p += 3) {
                const x = at[p] - knot.x, y = at[p + 1] - knot.y, z = at[p + 2] - knot.z, far = Math.sqrt(x * x + y * y + z * z);
                if (far > cord) {
                    const share = cord / far;
                    at[p] = knot.x + x * share;
                    at[p + 1] = knot.y + y * share;
                    at[p + 2] = knot.z + z * share;
                }
            }
        }
    }
    /** Is all of it lying still? */
    get isAtRest(): boolean {
        const { speed } = this;
        for (let p = 0; p < speed.length; p += 3) {
            if (Math.abs(speed[p]) + Math.abs(speed[p + 1]) + Math.abs(speed[p + 2]) > 5) {
                return false;
            }
        }
        return true;
    }
}
const goal = { x: 0, y: 0, z: 0 };
/** Keeps two points at a distance between `least` and `most`. */
function keep(at: Float32Array, p: number, q: number, most: number, least: number): void {
    const x = at[q] - at[p], y = at[q + 1] - at[p + 1], z = at[q + 2] - at[p + 2], square = x * x + y * y + z * z;
    if (square <= most * most && square >= least * least) {
        return;
    }
    const far = Math.sqrt(square) || 0.001, half = (far - (far > most ? most : least)) / far / 2;
    at[p] += x * half;
    at[p + 1] += y * half;
    at[p + 2] += z * half;
    at[q] -= x * half;
    at[q + 1] -= y * half;
    at[q + 2] -= z * half;
}
function mix(from: number, to: number, share: number): number {
    return from + (to - from) * share;
}
function smooth(share: number): number {
    const t = Math.min(1, Math.max(0, share));
    return t * t * (3 - 2 * t);
}
