import type { VfxRandom } from "../../core/VfxRandom";
import type { Elements } from "../Elements";
import type { Traits } from "./Traits";
/** What somebody does because of the weather, one thing at a time. */
export enum Act {
    None = 0,
    HoldHat = 1,
    /** An arm before the eyes. */
    ShieldFace = 2,
    /** Both arms over the head, bent. */
    Cover = 3,
    WipeBrow = 4,
    Drink = 5,
    /** The feet slide away and he catches himself. */
    Slip = 6,
    /** They slide away and he does not. */
    Fall = 7,
    /** Presses himself to the ground until the tornado is gone. */
    PressDown = 8,
    /** A dog gets rid of the water in its coat. */
    Shake = 9
}
/** What an act depends on, apart from the weather. */
export interface Situation {
    /** Of the wind right there, 1 = one can hardly stand. */
    pressure: number;
    /** How much stronger the wind has just become. */
    surprise: number;
    /** How close the tornado is, 0 to 1. */
    whirl: number;
    isMoving: boolean;
    hasHat: boolean;
    isAnimal: boolean;
    /** 0 to 1, water or snow in the coat of a dog. */
    burden: number;
    /** Seconds he has been standing around. */
    idle: number;
}
/** Shortest and longest time in seconds. */
const SECONDS: Record<Act, readonly [number, number]> = {
    [Act.None]: [0, 0], [Act.HoldHat]: [0.9, 3.4], [Act.ShieldFace]: [0.8, 2.6], [Act.Cover]: [1.2, 4], [Act.WipeBrow]: [1, 1.5],
    [Act.Drink]: [2.2, 3.2], [Act.Slip]: [0.55, 0.8], [Act.Fall]: [1.5, 2.6], [Act.PressDown]: [1.6, 4], [Act.Shake]: [0.6, 0.95],
};
/** Seconds until the next one, or arms would go up and down all the time. */
const PAUSE = [0.3, 2.6] as const;
/** So close to the tornado people lie down, 0 = its edge and 1 = its wall. */
const NEAR_WHIRL = 0.3;
/** How often per second somebody slips who walks on bare ice, and the share of it that ends on the ground. */
const SLIPS = 0.035;
const FALLS = 0.08;
/** Idle seconds before somebody opens his bottle. */
const BREAK_SECONDS = 2.5;
/** Chooses the acts of one soldier or dog. */
export class Acts {
    current = Act.None;
    age = 0;
    seconds = 0;
    private pause: number;
    constructor(private readonly random: VfxRandom, private readonly traits: Traits) {
        this.pause = random.range(...PAUSE);
    }
    /** 0 to 1 */
    get progress(): number {
        return this.seconds ? Math.min(1, this.age / this.seconds) : 0;
    }
    /** Returns whether something new starts. */
    step(dt: number, elements: Elements, situation: Situation): boolean {
        if (this.current !== Act.None) {
            this.age += dt;
            if (this.age >= this.seconds && !(this.current === Act.PressDown && situation.whirl > NEAR_WHIRL * 0.7)) {
                this.stop();
            }
            return false;
        }
        this.pause -= dt;
        if (this.pause > 0 || dt === 0) {
            return false;
        }
        const next = this.choose(dt, elements, situation);
        if (next === Act.None) {
            return false;
        }
        this.start(next);
        return true;
    }
    start(act: Act): void {
        this.current = act;
        this.age = 0;
        this.seconds = this.random.range(...SECONDS[act]);
    }
    stop(): void {
        this.current = Act.None;
        this.pause = this.random.range(...PAUSE);
    }
    private choose(dt: number, { hail, ice, heat, snowfall, sand }: Elements, situation: Situation): Act {
        const { pressure, surprise, whirl, isMoving, hasHat, isAnimal, burden, idle } = situation;
        if (isAnimal) {
            return this.dares(dt, burden > 0.3 ? 0.09 * burden : 0) ? Act.Shake : this.slips(dt, ice, isMoving, 0.5);
        }
        if (whirl > NEAR_WHIRL && !isMoving && this.dares(dt, 1.4 * whirl)) {
            return Act.PressDown;
        }
        const slip = this.slips(dt, ice, isMoving, 1);
        if (slip !== Act.None) {
            return slip;
        }
        if (hail > 0.1 && this.dares(dt, 1.5 * hail + 0.1)) {
            return Act.Cover;
        }
        if (hasHat && pressure > 0.3 && this.dares(dt, Math.max(0, surprise) * 5 + (pressure - 0.3) * 0.5)) {
            return Act.HoldHat;
        }
        if (pressure > 0.25 && this.dares(dt, (0.1 + snowfall * 0.35 + sand * 0.5) * pressure)) {
            return Act.ShieldFace;
        }
        if (heat > 0.25 && !isMoving && this.dares(dt, 0.09 * heat)) {
            return idle > BREAK_SECONDS && this.random.chance(0.35) ? Act.Drink : Act.WipeBrow;
        }
        return Act.None;
    }
    private slips(dt: number, ice: number, isMoving: boolean, care: number): Act {
        if (!isMoving || ice < 0.25 || !this.random.chance(SLIPS * ice * care * dt)) {
            return Act.None;
        }
        return this.random.chance(FALLS) ? Act.Fall : Act.Slip;
    }
    /** @param rate How often per second somebody of average care does it */
    private dares(dt: number, rate: number): boolean {
        return this.random.chance(rate * this.traits.care * dt);
    }
}
