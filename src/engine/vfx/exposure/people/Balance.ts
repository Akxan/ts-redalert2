import type { Traits } from "./Traits";
/** Radians he leans against a wind he expects, and is thrown over by the part that surprises him. */
const LEAN = 0.44;
const THROW = 0.75;
const MOST = 0.62;
/** Stiffness and damping of his legs, per second. */
const STIFFNESS = 85;
const DAMPING = 10;
/** Nobody stands still in a storm. */
const WOBBLE = 0.05;
/** How somebody keeps his feet: he leans into the wind that he expects, so a gust pushes him over and its end lets him stumble forward. */
export class Balance {
    /** Radians, positive with the wind. */
    lean = 0;
    /** How much stronger the wind is than he thought. Negative when it stops. */
    surprise = 0;
    private expected = 0;
    private speed = 0;
    private isUsedToIt = false;
    constructor(private readonly traits: Traits) { }
    /**
     * @param pressure Of the wind, 1 = one can hardly stand
     * @param hold 0 to 1, how much of it moves him: little when he kneels
     */
    step(dt: number, time: number, pressure: number, hold: number): void {
        const { traits } = this;
        if (!this.isUsedToIt) {
            this.expected = pressure;
            this.isUsedToIt = true;
        }
        this.expected += (pressure - this.expected) * (1 - Math.exp(-dt / traits.habit));
        this.surprise = pressure - this.expected;
        const wobble = (Math.sin(time * 5.3 + traits.phase * 40) + Math.sin(time * 8.9 + traits.phase * 70)) * WOBBLE * pressure;
        const target = (this.surprise * THROW - this.expected * LEAN + wobble) * traits.give * hold;
        this.speed += ((target - this.lean) * STIFFNESS - this.speed * DAMPING) * dt;
        this.lean = Math.min(MOST, Math.max(-MOST, this.lean + this.speed * dt));
    }
    /** Throws him over, in radians per second. */
    push(speed: number): void {
        this.speed += speed;
    }
}
