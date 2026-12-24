import type { VfxRandom } from "../core/VfxRandom";
/** Seconds the wind takes to follow a change of the weather. */
const FOLLOW_SECONDS = 3;
/** Radians between the main direction of a match and straight left or right. Wind towards the viewer could not be seen. */
const MAIN_SPREAD = 0.95;
/** Radians the direction wanders around it. */
const WANDER = 0.5;
const TURN_SECONDS = 25;
const GUST_PAUSE = [2.5, 9] as const;
const GUST_SECONDS = [1.4, 4] as const;
/** The weakest gusts in light wind, and what the gusts of a gale have on top of that. */
const GUST_POWER = [0.45, 0.35] as const;
/** Share of its time a gust needs to build up. It comes fast and goes slowly. */
const GUST_RISE = 0.25;
/** Share of the pauses that is left between the gusts of a gale. */
const SHORT_PAUSE = 0.35;
/** Wind with gusts. It keeps its main direction for a whole match. All speeds are world units per second. */
export class WindModel {
    x = 0;
    z = 0;
    /** The same without gusts, for heavy slow things: clouds and banks of fog. */
    steadyX = 0;
    steadyZ = 0;
    /** How much stronger or weaker than the steady wind it is right now. */
    force = 1;
    /** 0 to 1, how far the current gust has built up where the wind comes from. */
    gust = 0;
    /** How much stronger the wind gets in a gust, 0 to 1. */
    gusts = 0;
    /** Radians, where it blows during the whole match. */
    readonly direction: number;
    private turn = 0;
    private turnTarget = 0;
    private turnClock = 0;
    private gustAge = 0;
    private gustSeconds = 1;
    private gustPower = 0;
    private pause: number;
    constructor(private random: VfxRandom, private speed: number) {
        this.direction = random.pick([-0.25, 0.75]) * Math.PI + random.spread(MAIN_SPREAD);
        this.pause = random.range(...GUST_PAUSE);
        this.turnTo(0);
    }
    get strength(): number {
        return Math.hypot(this.x, this.z);
    }
    /**
     * @param speed What the wind goes over to
     * @param gusts How much stronger it gets in a gust, 0 to 1
     */
    update(seconds: number, speed: number, gusts: number): void {
        if (seconds <= 0) {
            return;
        }
        this.speed += (speed - this.speed) * (1 - Math.exp(-seconds / FOLLOW_SECONDS));
        this.turnClock -= seconds;
        if (this.turnClock <= 0) {
            this.turnClock = this.random.range(0.4, 1) * TURN_SECONDS;
            this.turnTarget = this.random.spread(WANDER);
        }
        this.turn += (this.turnTarget - this.turn) * (1 - Math.exp((-seconds * 2) / TURN_SECONDS));
        this.gusts = gusts;
        this.updateGust(seconds);
        this.turnTo(this.turn);
    }
    /** Becomes the wind of a place where a gust has this strength. @param gust 0 to 1 */
    blow(gust: number): void {
        this.force = 1 + this.gusts * (gust - 0.2);
        this.x = this.steadyX * this.force;
        this.z = this.steadyZ * this.force;
    }
    private updateGust(seconds: number): void {
        if (this.pause > 0) {
            this.pause -= seconds;
            if (this.pause <= 0) {
                this.gustAge = 0;
                this.gustSeconds = this.random.range(...GUST_SECONDS);
                this.gustPower = this.random.range(GUST_POWER[0] + GUST_POWER[1] * this.gusts, 1);
            }
            return;
        }
        this.gustAge += seconds;
        const progress = Math.min(1, this.gustAge / this.gustSeconds);
        const shape = progress < GUST_RISE ? progress / GUST_RISE : (1 - progress) / (1 - GUST_RISE);
        this.gust = this.gustPower * shape * shape * (3 - 2 * shape);
        if (progress === 1) {
            this.pause = this.random.range(...GUST_PAUSE) * (1 - this.gusts * (1 - SHORT_PAUSE));
        }
    }
    private turnTo(turn: number): void {
        this.steadyX = Math.cos(this.direction + turn) * this.speed;
        this.steadyZ = Math.sin(this.direction + turn) * this.speed;
        this.blow(this.gust);
    }
}
