import { PIXEL_RISE } from "../../core/SpriteBatch";
import { LYING, Toppling } from "../../wreck/pieces/Toppling";
import type { TreeState } from "../FireState";
/** Seconds that a fire needs for a tree which fell before it was through. */
const REST_OF_FIRE = 7;
/** Seconds that a tree lies there before it crumbles, and that it needs for that. */
const LIE_SECONDS = { green: 80, black: 9 };
const CRUMBLE_SECONDS = 4;
/** Seconds that the ashes glow and smoke. */
const GLOW_SECONDS = 24;
const STUMP_SECONDS = 240;
/** The view follows the steps of the match smoothly, per second. */
const FOLLOW_RATE = 3;
/** How long flames show after they have caught, as a share of the whole time. */
const FULL_FIRE = 0.3;
/** Seconds in which the last flames die when rain or snow puts it out. */
const DOUSE_SECONDS = 2.5;
/** One tree that burns, falls or has become a stump. All of it follows from the match, nothing goes back to it. */
export class BurningTree implements TreeState {
    burnt = 0;
    /** 0 to 1, what of the fallen tree has gone to dust. */
    crumbled = 0;
    fallX = 0;
    fallZ = 0;
    private motion?: Toppling;
    private rest = 0;
    /** Seconds that it lies there when nothing burns any more. */
    private stay?: number;
    private isAlight = false;
    private target = 0;
    /** The share that it reaches at once, and how fast, per second. */
    private flare = 0;
    private haste = 0;
    private isDoused = false;
    /** 1 to 0, what the water has left of the flames. */
    private vigour = 1;
    /**
     * @param x, y, z Foot of the trunk in world units. Breaking ground takes it along
     * @param height In pixels of its picture
     */
    constructor(readonly rx: number, readonly ry: number, readonly x: number, public y: number, readonly z: number, readonly height: number) { }
    /** From upright, in radians. */
    get lean(): number {
        return this.motion?.lean ?? 0;
    }
    /** Lies on the ground. */
    get hasLanded(): boolean {
        return !!this.motion?.hasLanded;
    }
    get burning(): number {
        return this.isAlight && this.burnt < 1 ? Math.min(1, this.burnt / FULL_FIRE, (1 - this.burnt) / 0.12) * this.vigour : 0;
    }
    /** 0 to 1, how much of the fire has gone up in steam. */
    get quenched(): number {
        return 1 - this.vigour;
    }
    /** 1 to 0, embers in what is left after the flames. */
    get glow(): number {
        return this.isAlight && this.hasLanded && this.burnt >= 1 ? Math.max(0, 1 - this.rest / GLOW_SECONDS) : 0;
    }
    /** Its leaves are gone. */
    get isBare(): boolean {
        return this.burnt > 0.6;
    }
    get charred(): number {
        return Math.min(1, this.burnt * 1.25);
    }
    get fall(): number {
        return this.lean / LYING;
    }
    get isFalling(): boolean {
        return this.lean > 0 && !this.hasLanded;
    }
    get isStump(): boolean {
        return this.crumbled >= 1;
    }
    /** Until it hits the ground. */
    get secondsLeft(): number {
        return this.motion?.secondsLeft ?? 0;
    }
    /** Nothing is left to see. */
    get isGone(): boolean {
        return this.rest > STUMP_SECONDS;
    }
    /** @param share Of the burning time that is over in the match */
    burnTo(share: number): void {
        this.isAlight = true;
        this.isDoused = false;
        this.target = Math.max(this.target, share);
    }
    /** The match has put the fire out. The tree goes on standing there as black as it is. */
    douse(): void {
        this.isDoused = true;
    }
    /** It lights up at once, as in the fire of an explosion. @param seconds Until the flames have run up to its top */
    flareUp(share: number, seconds = 0): void {
        this.isAlight = true;
        this.isDoused = false;
        this.vigour = 1;
        if (seconds > 0) {
            this.flare = share;
            this.haste = share / seconds;
        }
        else {
            this.burnt = Math.max(this.burnt, share);
        }
    }
    /**
     * @param dirX, dirZ Unit vector along the ground
     * @param push Radians per second
     * @param stay Seconds until its remains crumble. If left out, it depends on whether it has burnt
     */
    topple(dirX: number, dirZ: number, push: number, stay?: number): void {
        if (!this.motion) {
            this.stay = stay;
            this.fallX = dirX;
            this.fallZ = dirZ;
            this.motion = new Toppling(this.height * PIXEL_RISE, push);
        }
    }
    /** @returns True in the moment in which it hits the ground */
    update(dt: number): boolean {
        const { motion } = this;
        if (!motion) {
            this.burnt += (this.target - this.burnt) * Math.min(1, dt * FOLLOW_RATE);
            this.vigour = this.isDoused ? Math.max(0, this.vigour - dt / DOUSE_SECONDS) : 1;
            this.isAlight &&= this.vigour > 0;
            return false;
        }
        if (this.isAlight) {
            this.burnt = this.burnt < this.flare ? Math.min(this.flare, this.burnt + dt * this.haste) : Math.min(1, this.burnt + dt / REST_OF_FIRE);
        }
        if (!motion.hasLanded) {
            return motion.update(dt);
        }
        if (this.isAlight && this.burnt < 1) {
            return false;
        }
        this.rest += dt;
        this.crumbled = Math.min(1, Math.max(0, (this.rest - (this.stay ?? (this.isAlight ? LIE_SECONDS.black : LIE_SECONDS.green))) / CRUMBLE_SECONDS));
        return false;
    }
}
