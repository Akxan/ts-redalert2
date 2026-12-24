import { GameSpeed } from "@/game/GameSpeed";
import type { BoxedVar } from "@/util/BoxedVar";
import { EventDispatcher } from "@/util/event";
/** Why a match stands still. Several reasons can hold it at the same time. */
export enum PauseReason {
    /** The menu is open. */
    Menu = 0,
    /** The player wants to look around and give orders in peace. */
    Key = 1,
    /** The player has gone to another window or tab. */
    Away = 2
}
interface PaceGame {
    readonly speed: BoxedVar<number>;
    readonly desiredSpeed: BoxedVar<number>;
    /** Milliseconds at the basic speed. */
    readonly currentTime: number;
}
interface TurnManager {
    /** The desired speed counts from now on. */
    applySpeed(): void;
    /** Carries out what the player has ordered without playing a turn. */
    takeOrders(): void;
}
/** From slow to fast, the same as in the lobby. */
export const PACE_STEPS: readonly number[] = Array.from({ length: 7 }, (_, step) => GameSpeed.computeGameSpeed(step));
/** The world takes this for a standstill. */
const STANDSTILL = Number.EPSILON;
/**
 * How fast a match without other people runs, and whether it stands still.
 * Only the time between two turns changes, never what happens in them, so recordings stay valid.
 */
export class MatchPace {
    /** Changes with everything that is to be seen of it. */
    version = 0;
    /** Counts the changes of the speed that the player has asked for. */
    speedChanges = 0;
    private readonly reasons = new Set<PauseReason>();
    /** What the match goes on with after a pause. */
    private speed = 1;
    private playedMillis = 0;
    private countedUntil: number;
    private countedSpeed: number;
    private readonly _onPause = new EventDispatcher<MatchPace, boolean>();
    /** Tells whether the match stands still when that changes. */
    get onPause() {
        return this._onPause.asEvent();
    }
    constructor(private readonly game: PaceGame, private readonly turns: TurnManager) {
        this.countedUntil = game.currentTime;
        this.countedSpeed = game.speed.value;
        game.speed.onChange.subscribe(this.countTime);
    }
    dispose(): void {
        this.game.speed.onChange.unsubscribe(this.countTime);
    }
    get isPaused(): boolean {
        return this.reasons.size > 0;
    }
    isPausedBy(reason: PauseReason): boolean {
        return this.reasons.has(reason);
    }
    setPaused(reason: PauseReason, isPaused: boolean): void {
        if (this.reasons.has(reason) === isPaused) {
            return;
        }
        const wasPaused = this.isPaused;
        if (isPaused) {
            this.reasons.add(reason);
        }
        else {
            this.reasons.delete(reason);
        }
        this.version++;
        if (this.isPaused !== wasPaused) {
            if (this.isPaused) {
                this.speed = this.game.desiredSpeed.value;
            }
            this.setSpeed(this.isPaused ? STANDSTILL : this.speed);
            this._onPause.dispatch(this, this.isPaused);
        }
    }
    /** Index of the speed in `PACE_STEPS`, of the next one if it lies between two. */
    get step(): number {
        const speed = this.isPaused ? this.speed : this.game.desiredSpeed.value;
        return PACE_STEPS.reduce((best, value, i) => Math.abs(value - speed) < Math.abs(PACE_STEPS[best] - speed) ? i : best, 0);
    }
    /**
     * @param by 1 for the next faster speed, -1 for the next slower one
     * @returns False if there is none
     */
    changeStep(by: number): boolean {
        const { step } = this, next = Math.min(PACE_STEPS.length - 1, Math.max(0, step + by));
        this.version++;
        this.speedChanges++;
        this.speed = PACE_STEPS[next];
        if (!this.isPaused) {
            this.setSpeed(this.speed);
        }
        return next !== step;
    }
    /** For every picture: orders that are given during a pause show at once. */
    update(): void {
        if (this.isPaused) {
            this.turns.takeOrders();
        }
    }
    /** Seconds on the clock of the player since the beginning, pauses not counted. */
    get playedSeconds(): number {
        this.countTime();
        return this.playedMillis / 1000;
    }
    private setSpeed(speed: number): void {
        this.game.desiredSpeed.value = speed;
        this.turns.applySpeed();
    }
    private readonly countTime = (): void => {
        const { currentTime, speed } = this.game;
        if (this.countedSpeed > STANDSTILL) {
            this.playedMillis += (currentTime - this.countedUntil) / this.countedSpeed;
        }
        this.countedUntil = currentTime;
        this.countedSpeed = speed.value;
    };
}
/** The pace of the match on the screen. There is none with other people in it. */
export const currentPace: { value?: MatchPace } = {};
