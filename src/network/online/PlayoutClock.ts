import type { TurnTiming } from './gameOptions';

const SAMPLES = 150;
/** Share of the turns that shall arrive before they are due. The rest makes the match wait for a moment. */
const IN_TIME_SHARE = 0.95;
const MARGIN_MILLIS = 10;
/** Additional reserve until enough turns were seen to know the line. */
const UNKNOWN_LINE_MILLIS = 40;
const SAMPLES_TO_KNOW_LINE = 30;
/** More turns than this at once are the end of a break and say nothing about the usual line. */
const MAX_SAMPLED_MILLIS = 1000;
/** Longer between two frames, and this computer was busy with something else. */
const MAX_FRAME_MILLIS = 250;
/** How fast the simulation follows its goal, and by how much it may run slower than normal meanwhile. */
const FOLLOW_MILLIS = 500;
const MAX_SLOW_DOWN = 0.1;

export interface TurnsArrival {
    firstTurn: number;
    lastTurn: number;
    /** Time of the authority at which the last of these turns was closed. */
    closedAt: number;
    pacePercent: number;
    arrivedAt: number;
}

/**
 * Turns come in at an uneven pace, the battle shall run evenly. This clock says up to which tick the
 * simulation may run now: just far enough behind the newest turn that the usual delays of the line do not
 * show, a little faster or slower where needed, and as fast as possible after a break.
 */
export class PlayoutClock {
    private readonly delays: number[] = [];
    private delay = 0;
    private position = 0;
    private advancedAt?: number;
    /** End of the last standstill of this computer. */
    private awakeSince = -Infinity;
    private newest?: { turn: number; closedAt: number; tickMillis: number };

    constructor(private readonly timing: TurnTiming) { }

    /** Time between the closing of a turn at the authority and its execution here, except the way itself. */
    get reserveMillis(): number {
        return this.delays.length ? this.delay - Math.min(...this.delays) : 0;
    }

    /** Ticks the simulation is behind the newest turn that arrived. */
    getBacklog(executedTicks: number): number {
        return this.newest ? (this.newest.turn + 1) * this.timing.ticksPerTurn - executedTicks : 0;
    }

    arrive(arrival: TurnsArrival): void {
        const turnMillis = this.timing.turnMillis * arrival.pacePercent / 100;
        this.newest = { turn: arrival.lastTurn, closedAt: arrival.closedAt, tickMillis: turnMillis / this.timing.ticksPerTurn };
        const span = (arrival.lastTurn - arrival.firstTurn) * turnMillis;
        const closedAt = arrival.closedAt - span;
        this.noticeStandstill(arrival.arrivedAt);
        // A turn that may have come during a standstill has waited for this computer, not for the line.
        const hasWaited = closedAt + Math.min(...this.delays) <= this.awakeSince;
        if (span > MAX_SAMPLED_MILLIS || hasWaited) {
            return;
        }
        this.delays.push(arrival.arrivedAt - closedAt);
        if (this.delays.length > SAMPLES) {
            this.delays.shift();
        }
        this.delay = this.usualDelay();
    }

    /** Tick up to which the simulation may run; the fraction is the way to the next tick. */
    advance(now: number, executedTicks: number): number {
        const elapsed = Math.max(0, now - (this.advancedAt ?? now));
        this.noticeStandstill(now);
        this.advancedAt = now;
        // The computer may not have managed everything that was due in the last frame.
        this.position = Math.max(executedTicks, Math.min(this.position, executedTicks + 1));
        if (!this.newest) {
            return this.position;
        }
        const { turn, closedAt, tickMillis } = this.newest;
        const goal = turn * this.timing.ticksPerTurn + (now - this.delay - closedAt) / tickMillis;
        const behindMillis = (goal - this.position) * tickMillis;
        const rate = Math.max(1 - MAX_SLOW_DOWN, 1 + behindMillis / FOLLOW_MILLIS);
        const end = (turn + 1) * this.timing.ticksPerTurn;
        this.position = Math.min(end, this.position + elapsed / tickMillis * rate);
        return this.position;
    }

    private noticeStandstill(now: number): void {
        if (this.advancedAt !== undefined && now - this.advancedAt > MAX_FRAME_MILLIS) {
            this.awakeSince = now;
        }
    }

    private usualDelay(): number {
        const sorted = [...this.delays].sort((a, b) => a - b);
        const inTime = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * IN_TIME_SHARE))];
        return inTime + MARGIN_MILLIS + UNKNOWN_LINE_MILLIS * Math.max(0, 1 - sorted.length / SAMPLES_TO_KNOW_LINE);
    }
}
