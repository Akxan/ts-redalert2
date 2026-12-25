import { viewFrame } from "../core/ViewFrame";
import type { Traction } from "../traction/Traction";
import { approach, PIXEL_DOWN, PIXEL_RIGHT } from "./Motion";
import type { Gait } from "./Stoop";
const RADIANS = Math.PI / 180;
/** Pixels, must be passed before the picture takes the next step. */
const STICKY = 0.65;
/** Effort from which every step costs, and the world units that each of them pushes him ahead. */
const TIRING = 0.45;
const LUNGE = 18;
/** Share of a step in which he pushes himself off, and how fast his legs go then and until the next one. */
const PUSH = 0.35;
const HURRY = 3;
const PAUSE = 0.6;
const PUSH_SECONDS = 0.045;
/**
 * The same for a model, whose feet stay on the spot that they step on: he rests on the first share of every step and is so much
 * slower then. The rest of it is as fast as it takes to keep up with the match.
 */
const REST = 0.2;
const RESTING_PACE = 0.35;
const PUSHING_PACE = (1 - REST) / (1 - REST / RESTING_PACE);
/** How soon he is back at his place after the last heavy step, per second. */
const PULL = 3;
/** Slip at which a foot gives way. */
const SLIPPING = 0.25;
/** Radians per unit of slope that he leans into a wall which he climbs, and back from one which he goes down. */
const UPHILL = 0.38;
const DOWNHILL = 0.26;
const MOST_LEAN = 0.28;
/** Radians that he throws himself forward with every step, and by which he goes over when both feet give way. */
const HEAVE = 0.12;
const TOPPLE = 0.13;
/** Share of his height by which his knees give way then. */
const STUMBLE = 0.18;
/** World units per second at which he counts as walking. */
const WALKING = 90;
const BODY_SECONDS = 0.1;
/** Steepest picture of somebody on four legs or on his belly, and what keeps one that looks to the viewer level. */
const MOST_PITCH = 0.75;
const NARROW = 0.1;
/** Radians and share of his height that make no difference, and world units. */
const TINY = 1e-4;
const NEAR = 0.02;
/** How somebody on foot gets over a slope: he leans into it, falls behind, lunges with every step and slips. */
export class Scramble implements Gait {
    /** Whole pixels. */
    right = 0;
    down = 0;
    up = 0;
    /** World units along x and z between his place in the match and where he is seen. */
    x = 0;
    z = 0;
    leanX = 0;
    leanZ = 0;
    duck = 0;
    pitch = 0;
    /** Nothing about it changes any more, as long as the ground lets him stand. */
    isResting = true;
    /** Speed of his legs relative to the usual one: one heavy step after the other uphill, none while he slides down on his soles. */
    pace = 1;
    /** How far he is with pushing himself off, and the world units that he has gained by it. */
    private push = 0;
    private lunge = 0;
    /**
     * @param direction Degrees as in the match
     * @param stride How far he is with a round of his pictures or his model, 0 to 1. Each of them shows two steps
     * @param isLong His body lies along the ground: he crawls, or he has four legs
     */
    update(traction: Traction | undefined, direction: number, dt: number, stride: number, isLong: boolean): void {
        if (!traction) {
            this.reset();
            return;
        }
        const { slide, drift, effort, slip, trackL, trackR, bed: { slope } } = traction;
        const { isSolid } = viewFrame;
        const dirX = -Math.sin(direction * RADIANS);
        const dirZ = -Math.cos(direction * RADIANS);
        const strain = Math.max(0, (effort - TIRING) / (1 - TIRING)) * (slide < 0 ? 1 : 0);
        this.step(traction, strain, (stride * 2) % 1, dt);
        const way = slide + this.lunge;
        this.x = dirX * way + dirZ * drift;
        this.z = dirZ * way - dirX * drift;
        this.right = follow(this.right, (this.x - this.z) / (2 * PIXEL_RIGHT));
        this.down = follow(this.down, (this.x + this.z) / (2 * PIXEL_DOWN));
        this.up = slip > SLIPPING ? -1 : 0;
        const ease = 1 - Math.exp(-dt / BODY_SECONDS);
        const stumble = Math.max(-1, Math.min(1, slip / (2 * SLIPPING)));
        const walking = Math.min(1, Math.abs(trackL + trackR) / 2 / WALKING);
        const lean = isLong ? (isSolid ? -Math.atan(slope) : 0) : walking * clamp(slope * (slope > 0 ? UPHILL : DOWNHILL), MOST_LEAN) + strain * this.push * HEAVE + stumble * TOPPLE;
        const across = dirX - dirZ;
        const pitch = isLong && !isSolid ? (clamp(slope, MOST_PITCH) * across) / (across * across + NARROW) : 0;
        const toX = dirX * lean + 0, toZ = dirZ * lean + 0, duck = Math.abs(stumble) * STUMBLE;
        this.leanX = approach(this.leanX, toX, ease, TINY);
        this.leanZ = approach(this.leanZ, toZ, ease, TINY);
        this.duck = approach(this.duck, duck, ease, TINY);
        this.pitch = approach(this.pitch, pitch, ease, TINY);
        this.isResting = strain === 0 && this.lunge === 0 && this.leanX === toX && this.leanZ === toZ && this.duck === duck && this.pitch === pitch;
    }
    reset(): void {
        this.isResting = true;
        this.right = this.down = this.up = this.x = this.z = this.leanX = this.leanZ = this.duck = this.pitch = this.push = this.lunge = 0;
        this.pace = 1;
    }
    /** @param done Share of the step that is done */
    private step({ pace, slip }: Traction, strain: number, done: number, dt: number): void {
        const { isSolid } = viewFrame;
        const isPushing = isSolid ? done >= REST : done < PUSH;
        this.push += ((isPushing ? 1 : 0) - this.push) * (1 - Math.exp(-dt / PUSH_SECONDS));
        if (isSolid) {
            const haste = RESTING_PACE + this.push * (PUSHING_PACE - RESTING_PACE) - 1;
            this.lunge += (strain * pace * haste - this.lunge * PULL) * dt;
            if (strain === 0 && Math.abs(this.lunge) < NEAR) {
                this.lunge = 0;
            }
        }
        else {
            this.lunge = strain * LUNGE * (this.push - 0.5);
            this.pace = Math.max(0, 1 + strain * ((isPushing ? HURRY : PAUSE) - 1) + slip);
        }
    }
}
function follow(shown: number, wanted: number): number {
    return Math.abs(wanted - shown) > STICKY ? Math.round(wanted) : shown;
}
function clamp(value: number, most: number): number {
    return Math.min(most, Math.max(-most, value));
}
