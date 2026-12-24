import type { VfxRandom } from "../../core/VfxRandom";
import type { Traits } from "../people/Traits";
import { FLASH, LOUD, USED_TO, type Duty, type Feeling } from "./Feeling";
/** What somebody does with his arms because of the air. */
export enum Arms {
    None = 0,
    /** One hand holds the helmet or the hat. */
    Hat = 1,
    /** A forearm before the eyes. */
    Shield = 2,
    /** Both arms over the head. */
    Cover = 3,
    /** Wipes dust and water out of his eyes. */
    Wipe = 4,
    /** Both hands hold the skirt down. */
    Skirt = 5
}
/** How somebody gets away from an explosion that has not hurt him. */
enum Plan { None, Duck, Crouch, Dive, Tumble }
/** Shortest and longest time in seconds. */
const ARM_SECONDS: Record<Arms, readonly [number, number]> = {
    [Arms.None]: [0.4, 2.4], [Arms.Hat]: [1.2, 3.6], [Arms.Shield]: [1, 3], [Arms.Cover]: [0.9, 2.2], [Arms.Wipe]: [0.8, 1.3], [Arms.Skirt]: [1.4, 3.4],
};
const PLAN_SECONDS: Record<Plan, readonly [number, number]> = {
    [Plan.None]: [0, 0], [Plan.Duck]: [0.35, 0.8], [Plan.Crouch]: [0.9, 2.1], [Plan.Dive]: [1.3, 3.2], [Plan.Tumble]: [0.7, 1.5],
};
/** Pressure from which on anybody does anything about it. */
const NOTICED = 0.1;
/** Wind that lets somebody reach for his hat, and that makes him look for hold. */
const GRABBING = 0.24;
const CLINGING = 1.05;
/** A blast weaker than this is only heard. */
const FELT = 0.06;
/** How strong it is for those who duck, crouch and throw themselves down. */
const LEVELS = [0.1, 0.3, 0.56] as const;
/** Civilians are more frightened. */
const TIMID = 1.3;
/** Pressure times seconds after which nobody is on his feet any more. */
const OVERTHROWN = 0.2;
/** So close to the tornado people lie down, 0 = its edge and 1 = its wall. */
const NEAR_WHIRL = 0.36;
/** Heat in the face that one feels, and that nobody stands. */
const WARM = 0.12;
const HOT = 0.7;
/** How much the flash of a bomb frightens, and a jet right above. */
const FLASH_FRIGHT = 0.6;
const ROAR_FRIGHT = 0.42;
/** Seconds until everybody has understood that something has blown up: the quickest and the slowest. */
const WITS: readonly [number, number] = [0.05, 0.3];
/** Radians that somebody turns at most while he throws himself down. */
const MOST_TURN = 1.5;
/** Seconds in a storm that is too strong to stand in before somebody goes down. */
const ENDURANCE: readonly [number, number] = [0.5, 3];
const smooth = (from: number, to: number, value: number) => {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
};
/**
 * Decides what one person does about the air around him: ducks, holds his helmet, turns his face away, braces himself, throws
 * himself down and gets up again. The numbers are what he wants, `AirBody` gets him there. No two people do the same at the same moment.
 */
export class Nerves {
    /** All 0 to 1: how far his knees give way, how far his feet are apart, how low he holds his head. */
    crouch = 0;
    brace = 0;
    nod = 0;
    /** Radians: how far he bends forward, turns his head and his whole body to the left. */
    bow = 0;
    away = 0;
    turn = 0;
    arms = Arms.None;
    /** 1 = the right hand, -1 = the left one. */
    hand: 1 | -1 = -1;
    /** He lies flat on the ground, or has been thrown on his backside. */
    isDown = false;
    isSitting = false;
    /** Seconds in which all that is done: a fright is faster than the wind. */
    haste = 0.35;
    /** Place that he looks at, as a direction from him, while `gazing` is more than 0. */
    gazeX = 0;
    gazeZ = 0;
    gazeUp = 0;
    gazing = 0;
    private armsLeft: number;
    private plan = Plan.None;
    private planLeft = 0;
    /** Of the last explosion: strength, direction in which it pushes, seconds until he answers. */
    private fright = 0;
    private frightX = 0;
    private frightZ = 0;
    private frightUp = 0;
    /** The same direction as he sees it. */
    private shockAhead = 0;
    private shockRight = 0;
    private wits = 0;
    /** Radians by which he turns his back to it before he goes down. */
    private flight = 0;
    private sinceShock = 9;
    private lastShock = 0;
    private lastGlow = 0;
    private sinceRoar = USED_TO;
    /** What the last blasts have pushed him, and for how long a storm has been too strong for him. */
    private load = 0;
    private strain = 0;
    private endurance: number;
    /** 1 = turns his face to the left. */
    private side: 1 | -1;
    private hadWind = 0;
    constructor(private readonly random: VfxRandom, private readonly traits: Traits) {
        this.side = random.chance(0.5) ? 1 : -1;
        this.armsLeft = random.range(...ARM_SECONDS[Arms.None]);
        this.endurance = random.range(...ENDURANCE);
        this.hand = traits.isLeftHanded ? 1 : -1;
    }
    /** Does he do anything at all? */
    get isCalm(): boolean {
        return this.plan === Plan.None && this.wits <= 0 && this.arms === Arms.None && !this.isDown && !this.isSitting && !this.crouch && !this.brace && !this.nod && !this.bow &&
            !this.away && !this.turn && this.gazing <= 0;
    }
    /** Looks at something for a while. (x, z) is the way there, `up` how much higher it is than his eyes. */
    look(x: number, z: number, up: number, seconds: number): void {
        this.gazeX = x;
        this.gazeZ = z;
        this.gazeUp = up;
        this.gazing = seconds;
    }
    /**
     * @param angle Radians to which he looks, see `Figure.face`
     * @param shove How much stronger the wind has just become
     */
    step(dt: number, feeling: Readonly<Feeling>, duty: Readonly<Duty>, angle: number, shove: number): void {
        const { traits } = this, { pressure, blades, grit, whirl, shock, hail } = feeling, cos = Math.cos(angle), sin = Math.sin(angle);
        // The air as he sees it: 1 ahead = it blows into his back.
        const ahead = feeling.x * cos - feeling.z * sin, right = feeling.x * sin + feeling.z * cos;
        this.gazing = Math.max(0, this.gazing - dt);
        this.sinceShock += dt;
        this.sinceRoar += dt;
        this.feelShock(feeling, duty);
        this.feelRoar(feeling, duty);
        this.load = Math.max(0, this.load + (shock > 0 ? pressure * dt : 0) - this.load * dt * 1.6);
        this.follow(dt, duty, cos, sin);
        const wind = smooth(NOTICED, 0.9, pressure), front = Math.max(0, -ahead), { plan } = this;
        // How much of a fire he has in his face, and on which side it is: that burns more than the wind.
        const fireAhead = feeling.glowX * cos - feeling.glowZ * sin, fireRight = feeling.glowX * sin + feeling.glowZ * cos;
        const heat = smooth(WARM, HOT, feeling.glow) * Math.max(0, 0.25 - fireAhead) / 1.25;
        // Whoever has the wind in his back need not turn away.
        const aside = heat > 0.2 ? fireRight : right;
        if (Math.abs(aside) > 0.35) {
            this.side = aside > 0 ? -1 : 1;
        }
        const isStill = duty.isFree && !duty.isMoving;
        // Half of them go down on a knee beside a helicopter, all of them duck below its blades.
        const kneels = isStill && traits.care > 0.95 ? feeling.wash * smooth(0.55, 1, pressure) * 1.25 : 0, low = Math.max(blades, 0.8 * feeling.down * wind, kneels);
        const isStung = Math.max(grit, 0.4) * wind;
        this.haste = plan !== Plan.None ? 0.16 : shove > 0.25 ? 0.22 : 0.4;
        this.brace = isStill ? Math.max(smooth(0.15, 0.7, pressure), low * 0.7) : 0;
        this.crouch = duty.isMoving ? 0.12 * wind + 0.34 * low : 0.2 * wind * traits.give + 0.62 * low * (0.75 + 0.35 * traits.care);
        this.bow = duty.isMoving ? (0.1 + 0.32 * front) * wind + 0.42 * low : 0.08 * wind + 0.4 * low;
        this.nod = Math.min(1, (0.3 + 0.6 * front) * isStung + 0.55 * low + 0.35 * wind * Math.min(1, grit * 2));
        this.away = this.side * Math.max((0.95 * front + 0.35 * Math.abs(right)) * smooth(0.12, 0.6, pressure), 0.9 * heat) * (duty.isMoving ? 0.45 : 1) * (0.7 + 0.3 * traits.care);
        // Some turn their whole body, others only the head.
        this.turn = isStill ? this.side * Math.max(front * smooth(0.3, 0.8, pressure), 0.8 * heat) * (traits.phase > 0.45 ? 1.15 : 0.35) : 0;
        if (hail > 0.05) {
            // Heads down and shoulders up, lumps of ice hurt.
            const hurt = Math.min(1, hail * 1.6);
            this.nod = Math.max(this.nod, 0.62 * hurt);
            this.bow = Math.max(this.bow, 0.2 * hurt);
            this.crouch = Math.max(this.crouch, (duty.isMoving ? 0.12 : 0.24) * hurt * traits.care);
        }
        if (plan === Plan.Duck || plan === Plan.Crouch) {
            const deep = plan === Plan.Duck ? 0.38 : duty.isMoving ? 0.5 : 0.85;
            this.crouch = Math.max(this.crouch, deep * traits.give);
            this.bow = Math.max(this.bow, plan === Plan.Duck ? 0.28 : 0.55);
            this.nod = Math.max(this.nod, plan === Plan.Duck ? 0.5 : 0.8);
            this.brace = isStill ? Math.max(this.brace, 0.5) : 0;
        }
        this.lie(dt, feeling, duty);
        this.moveArms(dt, feeling, duty, front, heat, shove);
        this.hadWind += (wind - this.hadWind) * (1 - Math.exp(-dt / 0.7));
        if (this.gazing > 0 && plan === Plan.None && whirl <= 0) {
            this.nod *= 0.4;
        }
    }
    /** Notices that the front of an explosion arrives, or its light, which is there long before. */
    private feelShock({ x, z, shock, glow, glowX, glowZ }: Readonly<Feeling>, duty: Readonly<Duty>): void {
        const isFlash = glow > this.lastGlow + FLASH;
        if (isFlash) {
            this.start(FLASH_FRIGHT * glow, glowX, glowZ, duty, 0.15);
        }
        else if (shock > FELT && (this.sinceShock > 0.35 ? shock > this.lastShock : shock > this.fright / TIMID + 0.12)) {
            this.start(shock, x, z, duty);
        }
        this.lastShock = shock;
        this.lastGlow = glow;
    }
    /** Something roars past right above his head. */
    private feelRoar({ roar, roarX, roarZ }: Readonly<Feeling>, duty: Readonly<Duty>): void {
        if (roar > LOUD && this.sinceRoar > USED_TO && this.plan === Plan.None) {
            this.sinceRoar = 0;
            this.start(ROAR_FRIGHT * roar, -roarX, -roarZ, duty, 0.5);
        }
    }
    /** (x, z) is the way that it pushes him, `up` how high he looks for it afterwards. */
    private start(shock: number, x: number, z: number, { isCivilian }: Readonly<Duty>, up = 0): void {
        const { random, traits } = this;
        this.fright = shock * (isCivilian ? TIMID : 1);
        this.frightX = x;
        this.frightZ = z;
        this.frightUp = up;
        this.wits = random.range(...WITS) * (1.25 - 0.6 * shock) * (1.5 - 0.4 * traits.care);
        this.sinceShock = 0;
    }
    private follow(dt: number, duty: Readonly<Duty>, cos: number, sin: number): void {
        const { random } = this;
        if (this.wits > 0) {
            if (this.sinceShock === 0) {
                this.shockAhead = this.frightX * cos - this.frightZ * sin;
                this.shockRight = this.frightX * sin + this.frightZ * cos;
            }
            this.wits -= dt;
            if (this.wits <= 0) {
                this.choose(duty);
            }
        }
        if (this.plan === Plan.None) {
            return;
        }
        this.planLeft -= dt;
        if (this.planLeft > 0) {
            return;
        }
        const wasLow = this.plan;
        this.plan = Plan.None;
        this.isSitting = false;
        this.load = 0;
        // He wants to know what it was.
        if (wasLow !== Plan.Duck || random.chance(0.6)) {
            this.look(-this.frightX, -this.frightZ, this.frightUp, random.range(0.9, 2.4));
        }
        if (wasLow !== Plan.Duck && this.arms === Arms.Cover) {
            this.hold(random.chance(0.35) ? Arms.Wipe : Arms.None);
        }
    }
    private choose(duty: Readonly<Duty>): void {
        const { random, traits, shockAhead: ahead, shockRight: right } = this, level = this.fright * (0.72 + 0.28 * traits.care) + random.spread(0.09);
        let plan = level < LEVELS[0] ? Plan.None : level < LEVELS[1] ? Plan.Duck : level < LEVELS[2] ? Plan.Crouch : Plan.Dive;
        if (this.load > OVERTHROWN && duty.isFree) {
            // Thrown over: backwards he lands on his backside, forwards on his belly.
            plan = ahead < -0.3 ? Plan.Tumble : Plan.Dive;
        }
        if (!duty.isFree || duty.isMoving) {
            plan = Math.min(plan, duty.isShooting ? Plan.Duck : Plan.Crouch);
        }
        if (plan === Plan.None) {
            if (random.chance(0.7)) {
                this.look(-this.frightX, -this.frightZ, this.frightUp, random.range(0.8, 2));
            }
            return;
        }
        const seconds = random.range(...PLAN_SECONDS[plan]) * (duty.isCivilian ? 1.3 : 1);
        if (plan < this.plan) {
            // Down already: he only stays there longer.
            this.planLeft = Math.max(this.planLeft, seconds);
            return;
        }
        this.plan = plan;
        this.planLeft = seconds;
        this.gazing = 0;
        this.isSitting = plan === Plan.Tumble;
        this.flight = duty.isFree && !duty.isMoving ? Math.max(-MOST_TURN, Math.min(MOST_TURN, Math.atan2(-right, ahead))) * (plan === Plan.Dive ? 1 : traits.phase * 0.8) : 0;
        if (plan === Plan.Duck) {
            this.hold(random.chance(0.6) ? Arms.Shield : duty.hasHat ? Arms.Hat : Arms.Cover, seconds);
        }
        else if (plan !== Plan.Tumble) {
            this.hold(random.chance(duty.hasHat ? 0.65 : 0.85) ? Arms.Cover : Arms.Hat, seconds + 0.2);
        }
    }
    /** Presses himself to the ground: because of an explosion, or because he could not stand in this wind. */
    private lie(dt: number, { pressure, whirl, shock, wash }: Readonly<Feeling>, duty: Readonly<Duty>): void {
        const canLie = duty.isFree && !duty.isMoving;
        // Below a rotor nobody lies down, he goes on his knee and waits.
        const isTooMuch = whirl > NEAR_WHIRL || pressure > CLINGING && shock <= 0 && wash < 0.5;
        this.strain = isTooMuch ? this.strain + dt * (whirl > NEAR_WHIRL ? 1 + 3 * whirl : 1) : Math.max(0, this.strain - dt * 0.6);
        if (this.isDown && !canLie) {
            this.isDown = false;
        }
        else if (canLie) {
            const isClinging = this.isDown ? this.strain > 0 : this.strain > this.endurance;
            if (isClinging && this.strain > this.endurance + 1.5) {
                this.strain = this.endurance + 1.5;
            }
            this.isDown = this.plan === Plan.Dive || isClinging;
        }
        if (this.isDown) {
            this.crouch = this.bow = this.brace = this.away = 0;
        }
        if (this.plan === Plan.Dive || this.plan === Plan.Crouch) {
            this.turn = this.flight;
        }
        else if (this.isDown) {
            this.turn = 0;
        }
    }
    private moveArms(dt: number, { pressure, blades, grit, down, whirl, hail }: Readonly<Feeling>, duty: Readonly<Duty>, front: number, heat: number, shove: number): void {
        const { random, traits } = this, isAble = duty.isFree || duty.isMoving && !duty.isShooting;
        if (!isAble) {
            this.arms = Arms.None;
            return;
        }
        if (this.isDown && this.arms !== Arms.Cover && this.arms !== Arms.Hat) {
            this.hold(random.chance(0.75) ? Arms.Cover : Arms.Hat, 1.5);
        }
        const wind = Math.max(0, pressure - GRABBING) * 2.2 + Math.max(blades, down) * 0.8 + whirl, need = Math.max(wind, 1.2 * heat, 0.7 * hail);
        this.armsLeft -= dt * (this.arms === Arms.None ? 1 + 3 * need + 5 * Math.max(0, shove) : 1);
        if (this.armsLeft > 0) {
            return;
        }
        if (this.arms !== Arms.None) {
            // As long as it blows he holds on, now and then with the other hand or in another way.
            if (this.arms !== Arms.Wipe && need > 0.15 && random.chance(0.45 + 0.3 * Math.min(1, need))) {
                this.armsLeft = random.range(...ARM_SECONDS[this.arms]);
                return;
            }
            this.hold(Arms.None);
            return;
        }
        const wants: readonly [Arms, number][] = [
            [Arms.Hat, duty.hasHat ? wind * 1.5 + 0.2 * hail : 0], [Arms.Skirt, duty.hasSkirt && !duty.isMoving ? wind * 2.4 : 0],
            [Arms.Shield, (wind > 0 ? wind * (0.25 + 0.6 * front) + grit * front * pressure * 2.6 + grit * blades : grit * pressure) + 3 * heat], [Arms.None, 0.32 / traits.care],
            [Arms.Cover, hail * (duty.hasHat ? 0.7 : 2.4)], [Arms.Wipe, this.hadWind > 0.35 && pressure < GRABBING ? 0.7 : grit * 0.12],
        ];
        let left = random.next() * wants.reduce((sum, [, want]) => sum + want, 0);
        for (const [arms, want] of wants) {
            left -= want;
            if (left <= 0) {
                this.hold(arms);
                return;
            }
        }
    }
    private hold(arms: Arms, seconds = this.random.range(...ARM_SECONDS[arms])): void {
        if (arms !== this.arms && arms !== Arms.None && this.arms === Arms.None) {
            this.hand = this.traits.isLeftHanded === this.random.chance(0.8) ? 1 : -1;
        }
        this.arms = arms;
        this.armsLeft = seconds;
    }
}
