/** World units per second squared at which a hull falls when nothing carries it. */
const GRAVITY = 2600;
const STEP = 1 / 120;
/** World units until a spring hits its stop. */
const TRAVEL = 13;
const REBOUND = 0.25;
/** World units per second at which the ground can lift a hull, and at most at which it leaves the ground. */
const MOST_LIFT = 1000;
const HOP = 230;
/** Closer and slower than this counts as standing still. */
const REST_WAY = 0.03;
const REST_SPEED = 3;
/** How soft a hull is carried. */
export interface Springs {
    /** Swings per second. */
    readonly pace: number;
    /** 0 = swings for ages, 1 = does not swing over. */
    readonly damping: number;
}
/**
 * The four corners of a hull. The ground pushes each of them up through a spring, and only its weight pulls it down: so a
 * hull drops over an edge slower and then faster, hits the bottom, and leaves the ground behind a small rim.
 */
export class Suspension {
    /** Heights: front left, front right, back left, back right. */
    readonly at = new Float64Array(4);
    private readonly ground = new Float64Array(4);
    private readonly speed = new Float64Array(4);
    private readonly stiffness: number;
    private readonly friction: number;
    isResting = true;
    constructor({ pace, damping }: Springs) {
        const omega = pace * 2 * Math.PI;
        this.stiffness = omega * omega;
        this.friction = 2 * damping * omega;
    }
    /** Puts it down without any movement. */
    place(ground: ArrayLike<number>): void {
        this.at.set(ground);
        this.ground.set(ground);
        this.speed.fill(0);
        this.isResting = true;
    }
    /** Moves on. `ground` are the heights at which the corners would come to rest. */
    step(dt: number, ground: ArrayLike<number>): void {
        const { at, speed } = this;
        let isMoved = false;
        for (let corner = 0; corner < 4; corner++) {
            isMoved ||= ground[corner] !== this.ground[corner];
        }
        if (dt === 0 || (this.isResting && !isMoved)) {
            return;
        }
        this.isResting = !isMoved;
        const steps = Math.ceil(dt / STEP);
        const part = dt / steps;
        for (let corner = 0; corner < 4; corner++) {
            const from = this.ground[corner];
            const to = Math.min(from + MOST_LIFT * dt, ground[corner]);
            const pace = (to - from) / dt;
            for (let i = 1; i <= steps; i++) {
                const low = from + pace * part * i;
                const push = -this.stiffness * (at[corner] - low) - this.friction * (speed[corner] - pace);
                speed[corner] += Math.max(-GRAVITY, push) * part;
                if (at[corner] > low) {
                    speed[corner] = Math.min(HOP, speed[corner]);
                }
                at[corner] += speed[corner] * part;
                if (at[corner] < low - TRAVEL) {
                    at[corner] = low - TRAVEL;
                    speed[corner] = pace + Math.max(0, pace - speed[corner]) * REBOUND;
                }
            }
            this.ground[corner] = to;
            this.isResting &&= to === ground[corner] && Math.abs(at[corner] - ground[corner]) < REST_WAY && Math.abs(speed[corner]) < REST_SPEED;
        }
        if (this.isResting) {
            this.place(ground);
        }
    }
}
