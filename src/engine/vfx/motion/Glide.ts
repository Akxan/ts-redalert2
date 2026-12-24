import type { MotionStage } from "./MotionStage";
/** Turns further than this are no turns: the unit was put somewhere else. */
const JUMP = 100;
/** A little longer than one step of the match, so that the next one arrives before the movement ends. */
const SPREAD = 1.4;
/** Falling behind further would look late. */
const MOST = 24;
/** The match turns in steps of several degrees, this spreads each step over the frames until the next one. */
export class Glide {
    /** Degrees the picture still has to go back to where it was drawn before the last steps. */
    behind = 0;
    private angle?: number;
    private pace = 0;
    /**
     * @param angle Where the match has it now, in degrees
     * @param spread Steps of the match that a change is spread over
     */
    follow(angle: number, stage: MotionStage, spread: number = SPREAD): void {
        if (angle !== this.angle) {
            const turned = this.angle === undefined ? 0 : getTurn(this.angle, angle);
            this.angle = angle;
            this.behind = Math.abs(turned) > JUMP ? 0 : Math.min(MOST, Math.max(-MOST, this.behind - turned));
            this.pace = Math.abs(this.behind) / (stage.tick * spread);
        }
        if (this.behind !== 0) {
            const way = this.pace * stage.realDt;
            this.behind = Math.abs(this.behind) <= way ? 0 : this.behind - Math.sign(this.behind) * way;
        }
    }
    reset(): void {
        this.behind = 0;
        this.angle = undefined;
    }
}
/** The shorter way from one direction to another, in degrees. */
export function getTurn(from: number, to: number): number {
    return ((((to - from + 180) % 360) + 360) % 360) - 180;
}
