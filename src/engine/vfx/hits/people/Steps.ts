/** World units between a foot and the place where it should be from which on it makes a step, and at which it stays where it is. */
const LONG = 9;
const CLOSE = 2.5;
/** Seconds of a step: a hasty one, and more for a long one. */
const QUICK = 0.1;
const SLOW = 0.17;
/** Seconds by which a foot is put ahead of a body on the move, and how high it is lifted, as a share of the way. */
const AHEAD = 0.09;
const LIFT = 0.28;
const MOST_LIFT = 12;
/** Nobody is dragged further than this from where his feet stood. */
const LOST = 90;
interface Foot {
    /** World units. */
    x: number;
    z: number;
    lift: number;
    /** Where the step began and where it goes. */
    fromX: number;
    fromZ: number;
    toX: number;
    toZ: number;
    /** Radians to which it points, and pointed before the step. */
    heading: number;
    fromHeading: number;
    /** 0 to 1, 1 while it stands. */
    done: number;
    seconds: number;
    way: number;
}
/** Feet that stay where they stand until the body has gone too far, then they follow it one after the other. */
export class Steps {
    readonly feet: readonly [Foot, Foot] = [createFoot(), createFoot()];
    private isStanding = false;
    /** Both feet are where the match wants them. */
    isAtRest = true;
    leave(): void {
        this.isStanding = false;
        this.isAtRest = true;
    }
    /**
     * @param goals World places x, z of the left and of the right foot if he stood still now
     * @param heading Radians to which the feet point then
     * @param vx, vz World units per second that the body moves
     */
    update(goals: Float32Array, heading: number, vx: number, vz: number, dt: number): void {
        const { feet } = this, pace = Math.hypot(vx, vz);
        if (!this.isStanding || Math.hypot(feet[0].x - goals[0], feet[0].z - goals[1]) > LOST) {
            this.isStanding = true;
            for (let i = 0; i < 2; i++) {
                put(feet[i], goals[i * 2], goals[i * 2 + 1], heading);
            }
        }
        let worst = -1, most = 0;
        this.isAtRest = true;
        for (let i = 0; i < 2; i++) {
            const foot = feet[i];
            if (foot.done < 1) {
                foot.toX = goals[i * 2] + vx * AHEAD;
                foot.toZ = goals[i * 2 + 1] + vz * AHEAD;
                foot.done = Math.min(1, foot.done + dt / foot.seconds);
                const s = foot.done * foot.done * (3 - 2 * foot.done);
                foot.x = foot.fromX + (foot.toX - foot.fromX) * s;
                foot.z = foot.fromZ + (foot.toZ - foot.fromZ) * s;
                foot.heading = foot.fromHeading + (heading - foot.fromHeading) * s;
                foot.lift = Math.sin(foot.done * Math.PI) * Math.min(MOST_LIFT, 3 + foot.way * LIFT);
                this.isAtRest = false;
                continue;
            }
            const way = Math.hypot(foot.x - goals[i * 2], foot.z - goals[i * 2 + 1]) + Math.abs(foot.heading - heading) * 14;
            if (way > CLOSE) {
                this.isAtRest = false;
            }
            if (way > most) {
                most = way;
                worst = i;
            }
        }
        // One foot stays on the ground, only in a hurry the next one goes before the last one is down.
        const other = worst < 0 ? undefined : feet[1 - worst];
        if (other && most > (pace > 12 ? LONG : CLOSE * 1.6) && (other.done >= 1 || (pace > 130 && other.done > 0.6))) {
            const foot = feet[worst];
            foot.fromX = foot.x;
            foot.fromZ = foot.z;
            foot.fromHeading = foot.heading;
            foot.done = 0;
            foot.way = most;
            foot.seconds = Math.max(QUICK, SLOW - pace * 0.0004) + most * 0.0006;
        }
    }
}
function createFoot(): Foot {
    return { x: 0, z: 0, lift: 0, fromX: 0, fromZ: 0, toX: 0, toZ: 0, heading: 0, fromHeading: 0, done: 1, seconds: 1, way: 0 };
}
function put(foot: Foot, x: number, z: number, heading: number): void {
    foot.x = x;
    foot.z = z;
    foot.heading = foot.fromHeading = heading;
    foot.lift = 0;
    foot.done = 1;
}
