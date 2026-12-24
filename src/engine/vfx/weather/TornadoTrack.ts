import type { VfxRandom } from "../core/VfxRandom";
import type { Place } from "./places";
import { mix } from "./ranges";
/** Seconds until the rope has reached the ground, until it is a full funnel, and how long it thins and lifts at the end. */
const DESCENT = 8;
const GROWTH = 22;
const THINNING = 24;
const LIFT = 7;
/** Seconds before its end at which it is thin again. */
const THIN = LIFT * 0.6;
/** Seconds it lives, two to three minutes. */
const LIFE = [125, 170] as const;
/** Strength of the thin rope at both ends. */
const ROPE = 0.16;
/** World units per second. */
const SPEED = [150, 270] as const;
/** Seconds it holds a turn, and radians per second it turns by itself and to get out of the way. */
const TURN_PAUSE = [4, 10] as const;
const WANDER = 0.24;
const STEERING = 0.5;
/** Units around the middle of the base in which it turns away, and units it looks ahead for the edge of the map. */
const SHUNNED = 15 * 256;
const LOOK_AHEAD = 9 * 256;
export interface TrackWorld {
    /** The middle of the map. */
    readonly center: Place;
    contains(x: number, z: number): boolean;
}
/** Life of a tornado: a rope comes down from the cloud, grows, wanders over the map in curves, gets thin and lifts. */
export class TornadoTrack {
    x: number;
    z: number;
    /** Units per second. */
    speedX = 0;
    speedZ = 0;
    /** 0 to 1, how far it has come down from the cloud. */
    reach = 0;
    /** 0 to 1, how wide and strong it is. */
    strength = 0;
    /** Seconds. */
    age = 0;
    private life: number;
    private speed: number;
    private turn = 0;
    private pause = 0;
    /** @param heading Radians */
    constructor(private random: VfxRandom, private world: TrackWorld, { x, z }: Place, private heading: number) {
        this.x = x;
        this.z = z;
        this.life = random.range(...LIFE);
        this.speed = random.range(...SPEED);
    }
    get isOver(): boolean {
        return this.age >= this.life;
    }
    /** The weather changes: it gets thin right away. */
    release(): void {
        this.life = Math.min(this.life, Math.max(this.age, DESCENT) + THINNING + THIN);
    }
    /** @param shunned The middle of the player's base */
    update(seconds: number, shunned: Place | undefined): void {
        this.age += seconds;
        const { age, life } = this;
        const left = life - age;
        this.reach = ease(Math.min(1, age / DESCENT, Math.max(0, left) / LIFT));
        const growth = ease(Math.min(1, Math.max(0, (age - DESCENT * 0.7) / GROWTH), Math.max(0, (left - THIN) / THINNING)));
        this.strength = this.reach * mix([ROPE, 1], growth) * (0.93 + 0.07 * Math.sin(age * 0.7));
        this.steer(seconds, shunned);
        // It hardly moves while it comes down.
        const speed = this.speed * mix([0.35, 1], growth);
        this.speedX = Math.cos(this.heading) * speed;
        this.speedZ = Math.sin(this.heading) * speed;
        this.x += this.speedX * seconds;
        this.z += this.speedZ * seconds;
    }
    private steer(seconds: number, shunned: Place | undefined): void {
        const { random, world, x, z } = this;
        this.pause -= seconds;
        if (this.pause <= 0) {
            this.pause = random.range(...TURN_PAUSE);
            this.turn = random.spread(WANDER);
        }
        let wantedX = 0;
        let wantedZ = 0;
        if (!world.contains(x + Math.cos(this.heading) * LOOK_AHEAD, z + Math.sin(this.heading) * LOOK_AHEAD)) {
            const far = Math.hypot(world.center.x - x, world.center.z - z) || 1;
            wantedX += (world.center.x - x) / far;
            wantedZ += (world.center.z - z) / far;
        }
        if (shunned) {
            const far = Math.hypot(x - shunned.x, z - shunned.z) || 1;
            const push = 2 * Math.max(0, 1 - far / SHUNNED);
            wantedX += ((x - shunned.x) / far) * push;
            wantedZ += ((z - shunned.z) / far) * push;
        }
        const need = Math.min(1, Math.hypot(wantedX, wantedZ));
        const off = need ? wrap(Math.atan2(wantedZ, wantedX) - this.heading) : 0;
        this.heading += (this.turn * (1 - need) + Math.sign(off) * Math.min(1, Math.abs(off)) * STEERING * need) * seconds;
    }
}
function ease(t: number): number {
    return t * t * (3 - 2 * t);
}
/** The same angle between -PI and PI. */
function wrap(angle: number): number {
    return Math.atan2(Math.sin(angle), Math.cos(angle));
}
