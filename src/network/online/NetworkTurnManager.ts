import { GameStatus, type Game } from '@/game/Game';
import type { Player } from '@/game/Player';
import type { FrameSchedule } from '@/engine/GameAnimationLoop';
import { executeAction } from '@/network/gamestate/executeAction';
import { EventDispatcher } from '@/util/event';
import { isGone, TURNS_PER_CHECKSUM, type Checksum, type Turn } from './matchMessages';
import type { MatchSession } from './MatchSession';
import { PlayoutClock, type TurnsArrival } from './PlayoutClock';
import { computeChecksum } from './stateChecksum';

/** Time for the simulation in one frame: usually, when it hangs behind, and when it has a lot to catch up. */
const FRAME_BUDGET_MILLIS = 8;
const LATE_BUDGET_MILLIS = 24;
const CATCH_UP_BUDGET_MILLIS = 120;
const LATE_MILLIS = 1000;
const CATCH_UP_MILLIS = 5000;
/** After this time without a new turn the display says so. */
const STUCK_MILLIS = 1500;

export interface CatchUpState {
    executedTurns: number;
    knownTurns: number;
}

/**
 * Runs the simulation of a network match. A tick only runs when its turn has arrived, the clock spreads
 * the ticks evenly, and own orders leave at once instead of waiting for a tick.
 */
export class NetworkTurnManager {
    /** New turns are there; a hidden page has no frames that would notice them. */
    readonly onTurnsReady = new EventDispatcher<this, void>();
    /** True while the simulation has to wait for the line. */
    readonly onLagStateChange = new EventDispatcher<this, boolean>();
    /** While a lot is missing, how far it got; undefined when the present is reached. */
    readonly onCatchUp = new EventDispatcher<this, CatchUpState | undefined>();
    /** By turn; kept for the report in case the computers calculate different things. */
    readonly checksums = new Map<number, Checksum>();

    private readonly clock: PlayoutClock;
    private readonly ticksPerTurn: number;
    private players: Player[] = [];
    private position = 0;
    private arrivedAt = 0;
    private hidden = false;
    private errorState = false;
    private waiting = false;
    private catchingUp = false;

    constructor(
        private readonly game: Game,
        private readonly inputActions: { dequeueAll(): any[] },
        private readonly actionFactory: any,
        private readonly session: MatchSession,
        private readonly actionLogger?: { debug(message: string): void },
        private readonly replayRecorder?: { recordActions(tick: number, actions: any[]): void; recordTick(tick: number): void },
    ) {
        this.ticksPerTurn = session.timing.ticksPerTurn;
        this.clock = new PlayoutClock(session.timing);
    }

    init(): void {
        this.players = this.session.descriptor.gameOpts.humanPlayers.map((info) => this.game.getPlayerByName(info.name));
        this.session.onTurns.subscribe(this.handleTurns);
    }

    getTurnMillis(): number {
        return this.session.timing.tickMillis;
    }

    setPassiveMode(hidden: boolean): void {
        this.hidden = hidden;
    }

    setErrorState(): void {
        this.errorState = true;
    }

    getErrorState(): boolean {
        return this.errorState;
    }

    scheduleFrame(timestamp: number): FrameSchedule {
        this.sendInput();
        const executed = this.game.currentTick;
        this.position = this.clock.advance(timestamp, executed);
        const backlog = this.clock.getBacklog(executed);
        const lateMillis = (backlog - this.ticksPerTurn) * this.getTurnMillis();
        this.watchLine(timestamp, backlog);
        this.watchCatchUp(lateMillis);
        if (this.hidden) {
            return { ticks: backlog, budgetMillis: CATCH_UP_BUDGET_MILLIS };
        }
        return {
            ticks: Math.floor(this.position) - executed,
            budgetMillis: lateMillis > CATCH_UP_MILLIS ? CATCH_UP_BUDGET_MILLIS
                : lateMillis > LATE_MILLIS ? LATE_BUDGET_MILLIS
                : FRAME_BUDGET_MILLIS,
        };
    }

    /** Part of the way to the next tick that has already passed, for smooth movement. */
    getTickFraction(): number {
        return Math.min(1, Math.max(0, this.position - this.game.currentTick));
    }

    /** Milliseconds of an order to the match and back, and the longest of all who still play; undefined while nothing has been measured. */
    getDelay(): { roundTrip?: number; slowest?: number } {
        const { players, localSlot, roundTripMillis } = this.session;
        const others = players.filter(({ state, delayMillis }, slot) => slot !== localSlot && !isGone(state) && delayMillis > 0)
            .map(({ delayMillis }) => delayMillis);
        return {
            roundTrip: roundTripMillis === undefined ? undefined : Math.round(roundTripMillis),
            slowest: others.length ? Math.round(Math.max(roundTripMillis ?? 0, ...others)) : undefined,
        };
    }

    /** Runs one tick, or nothing when its turn has not arrived. */
    doGameTurn(_timestamp: number): boolean {
        if (this.errorState) {
            return false;
        }
        const tick = this.game.currentTick;
        if (tick % this.ticksPerTurn === 0) {
            const turn = tick / this.ticksPerTurn;
            const orders = this.session.takeTurn(turn);
            if (!orders) {
                return false;
            }
            this.beginTurn(turn, tick, orders);
        }
        this.game.update();
        this.replayRecorder?.recordTick(tick);
        return true;
    }

    dispose(): void {
        this.session.onTurns.unsubscribe(this.handleTurns);
    }

    private readonly handleTurns = (arrival: TurnsArrival): void => {
        this.clock.arrive(arrival);
        this.arrivedAt = arrival.arrivedAt;
        this.onTurnsReady.dispatch(this);
    };

    private beginTurn(turn: number, tick: number, orders: Turn): void {
        this.session.confirm(turn);
        if (this.game.status === GameStatus.Ended) {
            return;
        }
        if (turn > 0 && turn % TURNS_PER_CHECKSUM === 0) {
            const checksum = computeChecksum(this.game);
            this.checksums.set(turn, checksum);
            this.session.reportChecksum(turn, checksum);
        }
        if (orders.length) {
            this.replayRecorder?.recordActions(tick, orders.map((order) => ({
                actionType: order.type, player: this.players[order.slot], serialize: () => order.payload,
            })));
        }
        for (const order of orders) {
            const player = this.players[order.slot];
            const action = executeAction(this.actionFactory, order.type, order.payload, player);
            const printable = action?.print();
            if (printable) {
                this.actionLogger?.debug(`(${player.name})@${tick}: ${printable}`);
            }
        }
    }

    private sendInput(): void {
        const actions = this.inputActions.dequeueAll();
        if (actions.length && this.game.status !== GameStatus.Ended) {
            this.session.giveOrders(actions.map((action) => ({ type: action.actionType, payload: action.serialize() })));
        }
    }

    private watchLine(timestamp: number, backlog: number): void {
        const waiting = backlog <= 0 && timestamp - this.arrivedAt > STUCK_MILLIS;
        if (waiting !== this.waiting) {
            this.waiting = waiting;
            this.onLagStateChange.dispatch(this, waiting);
        }
    }

    private watchCatchUp(lateMillis: number): void {
        if (lateMillis > CATCH_UP_MILLIS || (this.catchingUp && lateMillis > LATE_MILLIS)) {
            this.catchingUp = true;
            this.onCatchUp.dispatch(this, {
                executedTurns: Math.floor(this.game.currentTick / this.ticksPerTurn), knownTurns: this.session.knownTurns,
            });
        }
        else if (this.catchingUp) {
            this.catchingUp = false;
            this.onCatchUp.dispatch(this, undefined);
        }
    }
}
