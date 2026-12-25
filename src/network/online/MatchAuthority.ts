import { ActionType } from '@/game/action/ActionType';
import { ProtocolError } from './ByteStream';
import type { TurnTiming } from './gameOptions';
import {
    ChatScope, decodePlayerMessage, encodeAuthorityMessage, isGone, isTaunt, MatchOverReason, MAX_MATCH_MESSAGE_BYTES, PlayerState,
    TAUNT_GAP_MILLIS, TURNS_PER_CHECKSUM,
    type AuthorityMessage, type Checksum, type Order, type PlayerMessage, type PlayerStatus, type Turn, type TurnOrder,
} from './matchMessages';
import { RateLimit } from './RateLimit';
import { TurnLog } from './TurnLog';

/** Rough memory of an order besides its payload. */
const ORDER_OVERHEAD_BYTES = 256;
/** Of all turns in one message, and so of a single turn too. */
const MAX_TURN_BYTES = MAX_MATCH_MESSAGE_BYTES / 2;
const START_DELAY_MILLIS = 500;
const REVIEW_MILLIS = 500;
const SPLIT_REPORT_MILLIS = 3000;
/** After a pause of the whole process the match goes on from here instead of closing all missed turns at once. */
const MAX_LATE_MILLIS = 1000;
/** While the others load, they hear at least so often that this computer is there. */
const LOADING_NEWS_MILLIS = 5000;
/** How long everybody waits for a computer whose line is open. A page can stand still for minutes while its graphics card gets ready. */
export const PATIENCE_MILLIS = 600000;

export const MAX_PACE_PERCENT = 135;
const PACE_STEP_DOWN = 3;
const PACE_STEP_UP = 1;
/** A computer this far behind slows everybody down a little, and they are told whose it is. */
export const SLOW_LAG_MILLIS = 1500;
const GOOD_LAG_MILLIS = 700;
/** This far behind the match no longer slows down; the computer has to catch up on its own. */
const LOST_LAG_MILLIS = 15000;
const MIN_CATCH_UP_MILLIS = 5000;
/** A smaller change of a line is not worth a message to everybody. */
const DELAY_STEP_MILLIS = 20;

/** Way to one player. */
export interface PlayerLine {
    send(message: Uint8Array): void;
    /** False while earlier messages still wait; new turns then stay in the log and follow in one piece. */
    readonly writable: boolean;
}

export interface MatchAuthorityEvents {
    started?(): void;
    playerGone?(slot: number, reason: MatchOverReason | 'left'): void;
    split?(turn: number): void;
    paceChanged?(percent: number): void;
}

export interface MatchAuthorityOptions {
    timing: TurnTiming;
    playerCount: number;
    /** How long a seat is kept after its line broke. */
    reconnectMillis: number;
    /** How long a computer with an open line may take to get ready, and later may be far behind without catching up. */
    patienceMillis: number;
    events?: MatchAuthorityEvents;
    /** Set when this authority takes over from another one: the turns closed so far. */
    log?: TurnLog;
}

interface Seat {
    state: PlayerState;
    line?: PlayerLine;
    attached: boolean;
    /** Next turn to send to this player. */
    nextTurn: number;
    loadPercent: number;
    startChecksum?: Checksum;
    acceptedOrders: number;
    executedTurns: number;
    resigned: boolean;
    /** When the line was lost, or when the computer last got nearer to the match while it is far behind. */
    since: number;
    /** The furthest it was behind since then. */
    lagAtCheck: number;
    isSlow: boolean;
    delayMillis: number;
    readonly orderLimit: RateLimit;
    readonly chatLimit: RateLimit;
    readonly tauntLimit: RateLimit;
}

/**
 * The one place that decides about a match: it closes the turns at a fixed pace, puts the orders into one
 * agreed order, and decides who left. It calculates nothing of the game itself. The owner calls update()
 * in time and hands over what arrives; the server runs one per match, in the direct mode one of the
 * players does.
 */
export class MatchAuthority {
    private readonly seats: Seat[];
    private readonly log: TurnLog;
    private readonly pending: TurnOrder[] = [];
    private readonly checksums = new Map<number, Map<number, Checksum>>();
    private phase: 'loading' | 'running' | 'over' = 'loading';
    private pacePercent = 100;
    private startedAt = 0;
    private nextCloseAt = 0;
    private lastClosedAt = 0;
    private nextReviewAt: number;
    private updatedAt: number;
    private toldAt = 0;
    private statusChanged = true;
    private split?: { turn: number; reportAt: number; reported: boolean };

    constructor(private readonly options: MatchAuthorityOptions, private beganAt: number) {
        this.log = options.log ?? new TurnLog();
        this.seats = Array.from({ length: options.playerCount }, () => this.createSeat(beganAt));
        this.nextReviewAt = beganAt + REVIEW_MILLIS;
        this.updatedAt = beganAt;
        if (options.log?.length) {
            this.continueFrom(options.log, beganAt);
        }
    }

    get isOver(): boolean {
        return this.phase === 'over';
    }

    get isRunning(): boolean {
        return this.phase === 'running';
    }

    get closedTurns(): number {
        return this.log.length;
    }

    getState(slot: number): PlayerState {
        return this.seats[slot].state;
    }

    /** A line to the player is open. Nothing is sent before the player says how many turns he has. */
    connect(slot: number, line: PlayerLine): void {
        const seat = this.seats[slot];
        seat.line = line;
        seat.attached = false;
    }

    disconnect(slot: number, now: number): void {
        const seat = this.seats[slot];
        seat.line = undefined;
        seat.attached = false;
        if (!isGone(seat.state)) {
            this.setState(seat, PlayerState.Away);
            seat.since = now;
        }
    }

    /** Throws a ProtocolError for anything a sound client does not send; the caller then cuts the line. */
    receive(slot: number, bytes: Uint8Array, now: number): void {
        if (bytes.length > MAX_MATCH_MESSAGE_BYTES) {
            throw new ProtocolError('Message too long');
        }
        const message = decodePlayerMessage(bytes);
        const seat = this.seats[slot];
        if (!message) {
            return;
        }
        if (message.kind === 'attach') {
            this.attach(slot, message.receivedTurns, now);
            return;
        }
        if (message.kind === 'leave') {
            this.leave(slot);
            return;
        }
        if (isGone(seat.state)) {
            // Was still under way when the seat was given up.
            return;
        }
        if (!seat.attached) {
            throw new ProtocolError('Not attached yet');
        }
        this.handle(slot, seat, message, now);
    }

    /** Takes a player out of the match; the others learn it in the next turn. */
    remove(slot: number, reason: MatchOverReason): void {
        const seat = this.seats[slot];
        if (isGone(seat.state)) {
            return;
        }
        this.sendTo(seat, { kind: 'over', reason });
        this.giveUpSeat(slot, seat, PlayerState.Dropped);
        this.options.events?.playerGone?.(slot, reason);
    }

    /** The player goes by his own will. */
    leave(slot: number): void {
        const seat = this.seats[slot];
        if (!isGone(seat.state)) {
            this.giveUpSeat(slot, seat, PlayerState.Left);
            this.options.events?.playerGone?.(slot, 'left');
        }
    }

    /** Ends the match for everybody. */
    stop(reason: MatchOverReason): void {
        this.phase = 'over';
        this.seats.forEach((seat) => this.sendTo(seat, { kind: 'over', reason }));
    }

    /** Does whatever is due and returns the time of the next call. */
    update(now: number): number {
        if (this.phase === 'over') {
            return Infinity;
        }
        this.forgivePause(now);
        this.giveUpMissing(now);
        if (this.phase === 'loading') {
            this.startWhenLoaded(now);
        }
        if (this.phase === 'running') {
            this.closeDueTurns(now);
        }
        if (this.split && !this.split.reported && now >= this.split.reportAt) {
            this.reportSplit();
        }
        if (now >= this.nextReviewAt) {
            this.review(now);
            this.nextReviewAt = now + REVIEW_MILLIS;
        }
        if (this.seats.every((seat) => isGone(seat.state))) {
            this.phase = 'over';
        }
        return this.phase === 'running' && this.hasPlayers()
            ? Math.min(this.nextCloseAt, this.nextReviewAt)
            : this.nextReviewAt;
    }

    /** Sends turns that had to wait for a slow line. */
    flush(slot: number): void {
        const seat = this.seats[slot];
        if (seat.attached && seat.nextTurn < this.log.firstKept) {
            this.remove(slot, MatchOverReason.TooLate);
        }
        while (seat.attached && seat.line?.writable && seat.nextTurn < this.log.length) {
            const turns = this.log.read(seat.nextTurn, MAX_TURN_BYTES);
            const firstTurn = seat.nextTurn;
            seat.nextTurn += turns.length;
            const missing = this.log.length - seat.nextTurn;
            this.sendTo(seat, {
                kind: 'turns', firstTurn, turns, pacePercent: this.pacePercent,
                closedAt: Math.max(0, Math.round(this.lastClosedAt - missing * this.options.timing.turnMillis)),
            });
        }
    }

    private createSeat(now: number): Seat {
        return {
            state: PlayerState.Loading, attached: false, nextTurn: 0, loadPercent: 0, acceptedOrders: 0, executedTurns: 0,
            resigned: false, since: now, lagAtCheck: Infinity, isSlow: false, delayMillis: 0,
            orderLimit: new RateLimit(256 * 1024, 24 * 1024), chatLimit: new RateLimit(8, 1),
            tauntLimit: new RateLimit(1, 1000 / TAUNT_GAP_MILLIS),
        };
    }

    private continueFrom(log: TurnLog, now: number): void {
        this.phase = 'running';
        this.lastClosedAt = log.length * this.options.timing.turnMillis;
        this.startedAt = now - this.lastClosedAt;
        this.nextCloseAt = now;
        for (const turn of log.entries()) {
            for (const order of turn) {
                const seat = this.seats[order.slot];
                if (order.type === ActionType.DropPlayer) {
                    seat.state = PlayerState.Dropped;
                    continue;
                }
                seat.acceptedOrders++;
                seat.resigned ||= order.type === ActionType.ResignGame;
            }
        }
        this.seats.filter((seat) => !isGone(seat.state)).forEach((seat) => seat.state = PlayerState.Away);
    }

    private attach(slot: number, receivedTurns: number, now: number): void {
        const seat = this.seats[slot];
        if (isGone(seat.state)) {
            this.sendTo(seat, { kind: 'over', reason: MatchOverReason.Dropped });
            return;
        }
        if (receivedTurns > this.log.length) {
            throw new ProtocolError('Turns that were never closed');
        }
        if (receivedTurns < this.log.firstKept) {
            this.remove(slot, MatchOverReason.TooLate);
            return;
        }
        seat.attached = true;
        seat.nextTurn = receivedTurns;
        seat.executedTurns = Math.min(seat.executedTurns, receivedTurns);
        // The page may be a new one that has to load. If it is not, it says at once how far it is.
        seat.loadPercent = 0;
        seat.since = now;
        seat.lagAtCheck = Infinity;
        if (this.phase === 'running') {
            this.setState(seat, PlayerState.CatchingUp);
        }
        else {
            seat.startChecksum = undefined;
            this.setState(seat, PlayerState.Loading);
        }
        if (!this.hasPlayers(slot)) {
            this.nextCloseAt = Math.max(this.nextCloseAt, now + this.options.timing.turnMillis);
        }
        this.sendTo(seat, { kind: 'attached', acceptedOrders: seat.acceptedOrders, closedTurns: this.log.length });
        this.sendTo(seat, this.describePlayers(now));
        this.flush(slot);
    }

    private handle(slot: number, seat: Seat, message: Exclude<PlayerMessage, { kind: 'attach' | 'leave' }>, now: number): void {
        switch (message.kind) {
            case 'progress':
                if (message.percent > seat.loadPercent) {
                    seat.loadPercent = message.percent;
                    this.statusChanged = true;
                }
                break;
            case 'loaded':
                this.handleLoaded(slot, seat, message.checksum);
                break;
            case 'orders':
                this.handleOrders(slot, seat, message.firstIndex, message.orders, now);
                break;
            case 'confirm':
                if (message.executedTurns > this.log.length) {
                    throw new ProtocolError('Confirms a turn that was never closed');
                }
                seat.executedTurns = message.executedTurns;
                break;
            case 'checksum':
                this.handleChecksum(slot, message.turn, message.checksum, now);
                break;
            case 'chat':
                if (seat.chatLimit.take(1, now)) {
                    this.passOnChat(slot, message.scope, message.slots, message.text);
                }
                break;
            case 'taunt':
                if (isTaunt(message.tauntNo) && seat.tauntLimit.take(1, now)) {
                    // A line that is behind has turns to carry.
                    this.seats.filter(({ line }) => line?.writable).forEach((other) => this.sendTo(other, { kind: 'taunt', from: slot, tauntNo: message.tauntNo }));
                }
                break;
            case 'ping':
                this.sendTo(seat, { kind: 'pong', time: message.time });
                if (Math.abs(message.delayMillis - seat.delayMillis) >= DELAY_STEP_MILLIS) {
                    seat.delayMillis = message.delayMillis;
                    this.statusChanged = true;
                }
                break;
        }
    }

    private handleLoaded(slot: number, seat: Seat, checksum: Checksum): void {
        const other = this.seats.find((candidate) => candidate !== seat && candidate.startChecksum);
        seat.startChecksum = checksum;
        seat.loadPercent = 100;
        if (this.phase === 'loading') {
            this.setState(seat, PlayerState.Ready);
        }
        else if (other && !sameChecksum(other.startChecksum!, checksum)) {
            this.remove(slot, MatchOverReason.FilesDiffer);
        }
    }

    private handleOrders(slot: number, seat: Seat, firstIndex: number, orders: Order[], now: number): void {
        if (firstIndex > seat.acceptedOrders) {
            throw new ProtocolError('Orders are missing in between');
        }
        // After a break of the line the client repeats what it did not see confirmed.
        const fresh = orders.slice(seat.acceptedOrders - firstIndex);
        const cost = fresh.reduce((sum, order) => sum + orderBytes(order), 0);
        // Before the first turn no time passes for the limit: whatever comes then waits here.
        if (!seat.orderLimit.take(cost, this.phase === 'running' ? now : 0)) {
            throw new ProtocolError('Too many orders');
        }
        seat.acceptedOrders += fresh.length;
        seat.resigned ||= fresh.some((order) => order.type === ActionType.ResignGame);
        this.pending.push(...fresh.map((order) => ({ slot, ...order })));
    }

    private handleChecksum(slot: number, turn: number, checksum: Checksum, now: number): void {
        if (turn > this.log.length || turn % TURNS_PER_CHECKSUM) {
            throw new ProtocolError('Checksum of a wrong turn');
        }
        let reports = this.checksums.get(turn);
        if (!reports) {
            this.checksums.set(turn, reports = new Map());
        }
        reports.set(slot, checksum);
        if (!this.split && [...reports.values()].some((other) => !sameChecksum(other, checksum))) {
            this.split = { turn, reportAt: now + SPLIT_REPORT_MILLIS, reported: false };
        }
    }

    private passOnChat(from: number, scope: ChatScope, slots: number, text: string): void {
        this.seats.forEach((seat, slot) => {
            if (scope === ChatScope.All || slot === from || slots & (1 << slot)) {
                this.sendTo(seat, { kind: 'chat', from, scope, text });
            }
        });
    }

    private startWhenLoaded(now: number): void {
        const present = this.seats.filter((seat) => !isGone(seat.state));
        if (!present.length || present.some((seat) => seat.state !== PlayerState.Ready)) {
            return;
        }
        if (present.some((seat) => !sameChecksum(seat.startChecksum!, present[0].startChecksum!))) {
            this.broadcast({ kind: 'split', turn: 0, reports: this.collect((seat) => seat.startChecksum) });
            this.options.events?.split?.(0);
            this.stop(MatchOverReason.FilesDiffer);
            return;
        }
        this.phase = 'running';
        this.startedAt = now;
        this.nextCloseAt = now + START_DELAY_MILLIS;
        present.forEach((seat) => this.setState(seat, PlayerState.Playing));
        this.options.events?.started?.();
    }

    private closeDueTurns(now: number): void {
        if (!this.hasPlayers()) {
            return;
        }
        if (now - this.nextCloseAt > MAX_LATE_MILLIS) {
            this.nextCloseAt = now;
        }
        let closed = false;
        while (now >= this.nextCloseAt) {
            this.log.append(this.takePending());
            this.lastClosedAt = this.nextCloseAt - this.startedAt;
            this.nextCloseAt += this.options.timing.turnMillis * this.pacePercent / 100;
            closed = true;
        }
        if (closed) {
            this.seats.forEach((_, slot) => this.flush(slot));
        }
    }

    /** What does not fit into one turn follows in the next ones. */
    private takePending(): Turn {
        let bytes = 0;
        const end = this.pending.findIndex((order) => (bytes += orderBytes(order)) > MAX_TURN_BYTES);
        return this.pending.splice(0, end < 0 ? this.pending.length : end);
    }

    /** While this process stood still nobody could be heard: the time does not count against the others. */
    private forgivePause(now: number): void {
        const pause = now - this.updatedAt;
        this.updatedAt = now;
        if (pause > MAX_LATE_MILLIS) {
            this.beganAt += pause;
            this.seats.forEach((seat) => seat.since = Math.min(now, seat.since + pause));
        }
    }

    /** Silence alone is no reason: while a page prepares its pictures it cannot say anything, but its line stays open. */
    private giveUpMissing(now: number): void {
        const { reconnectMillis, patienceMillis } = this.options;
        this.seats.forEach((seat, slot) => {
            const isMissing = seat.state === PlayerState.Away || (seat.state === PlayerState.Loading && !seat.line);
            if (isMissing && now - seat.since > reconnectMillis) {
                this.remove(slot, MatchOverReason.LineLost);
            }
            else if (this.phase === 'loading' && seat.state === PlayerState.Loading && now - this.beganAt > patienceMillis) {
                this.remove(slot, MatchOverReason.NotReady);
            }
        });
    }

    /** Watches how far each computer is behind, adapts the pace and tells everybody. */
    private review(now: number): void {
        if (this.phase === 'running') {
            const worst = this.seats.reduce((lag, seat, slot) => Math.max(lag, this.reviewSeat(slot, seat, now)), 0);
            this.adaptPace(worst);
        }
        const isNewsDue = this.phase === 'loading' && now - this.toldAt >= LOADING_NEWS_MILLIS;
        if (this.statusChanged || isNewsDue || this.seats.some((seat) => seat.state === PlayerState.Away || seat.state === PlayerState.CatchingUp)) {
            this.statusChanged = false;
            this.toldAt = now;
            this.broadcast(this.describePlayers(now));
        }
    }

    /** Returns by how much this computer holds up the others. */
    private reviewSeat(slot: number, seat: Seat, now: number): number {
        const lag = this.lagMillis(seat);
        if (seat.state === PlayerState.Playing) {
            if (seat.isSlow ? lag < GOOD_LAG_MILLIS : lag > SLOW_LAG_MILLIS) {
                seat.isSlow = !seat.isSlow;
                this.statusChanged = true;
            }
            if (lag <= LOST_LAG_MILLIS) {
                return lag;
            }
            this.setState(seat, PlayerState.CatchingUp);
            seat.since = now;
            seat.lagAtCheck = lag;
        }
        else if (seat.state === PlayerState.CatchingUp) {
            if (lag < GOOD_LAG_MILLIS) {
                this.setState(seat, PlayerState.Playing);
            }
            else if (lag < seat.lagAtCheck - MIN_CATCH_UP_MILLIS) {
                seat.since = now;
                seat.lagAtCheck = lag;
            }
            else if (now - seat.since > this.options.patienceMillis) {
                this.remove(slot, MatchOverReason.TooSlow);
            }
            else {
                // Compared with the furthest: a page that stood still for minutes begins to catch up from there.
                seat.lagAtCheck = Math.max(seat.lagAtCheck, lag);
            }
        }
        return 0;
    }

    private adaptPace(worstLag: number): void {
        const before = this.pacePercent;
        if (worstLag > SLOW_LAG_MILLIS) {
            this.pacePercent = Math.min(MAX_PACE_PERCENT, before + PACE_STEP_DOWN);
        }
        else if (worstLag < GOOD_LAG_MILLIS) {
            this.pacePercent = Math.max(100, before - PACE_STEP_UP);
        }
        if (before !== this.pacePercent && (before === 100 || this.pacePercent === 100)) {
            this.options.events?.paceChanged?.(this.pacePercent);
        }
    }

    private reportSplit(): void {
        const { turn } = this.split!;
        this.split!.reported = true;
        const reports = this.checksums.get(turn)!;
        this.broadcast({ kind: 'split', turn, reports: [...reports].map(([slot, checksum]) => ({ slot, checksum })) });
        this.options.events?.split?.(turn);
    }

    private giveUpSeat(slot: number, seat: Seat, state: PlayerState.Left | PlayerState.Dropped): void {
        this.setState(seat, state);
        seat.line = undefined;
        seat.attached = false;
        if (!seat.resigned) {
            this.pending.push({ slot, type: ActionType.DropPlayer, payload: new Uint8Array() });
        }
    }

    private collect(read: (seat: Seat) => Checksum | undefined): { slot: number; checksum: Checksum }[] {
        return this.seats.flatMap((seat, slot) => {
            const checksum = read(seat);
            return checksum ? [{ slot, checksum }] : [];
        });
    }

    private describePlayers(now: number): AuthorityMessage {
        return {
            kind: 'players',
            players: this.seats.map((seat): PlayerStatus => ({
                state: seat.state,
                loadPercent: seat.loadPercent,
                lagMillis: this.phase === 'running' && !isGone(seat.state) ? Math.round(this.lagMillis(seat)) : 0,
                secondsLeft: seat.state === PlayerState.Away
                    ? Math.max(0, Math.ceil((seat.since + this.options.reconnectMillis - now) / 1000))
                    : 0,
                delayMillis: seat.delayMillis,
            })),
        };
    }

    /** How far the computer is behind; what its line takes is not its fault. */
    private lagMillis(seat: Seat): number {
        return Math.max(0, (this.log.length - seat.executedTurns) * this.options.timing.turnMillis - seat.delayMillis);
    }

    private hasPlayers(except?: number): boolean {
        return this.seats.some((seat, slot) => seat.attached && slot !== except);
    }

    private setState(seat: Seat, state: PlayerState): void {
        if (seat.state !== state) {
            seat.state = state;
            this.statusChanged = true;
        }
    }

    private broadcast(message: AuthorityMessage): void {
        const bytes = encodeAuthorityMessage(message);
        this.seats.filter((seat) => seat.attached).forEach((seat) => seat.line?.send(bytes));
    }

    private sendTo(seat: Seat, message: AuthorityMessage): void {
        seat.line?.send(encodeAuthorityMessage(message));
    }
}

function orderBytes(order: Order): number {
    return order.payload.length + ORDER_OVERHEAD_BYTES;
}

function sameChecksum(one: Checksum, other: Checksum): boolean {
    return one.length === other.length && one.every((part, index) => part === other[index]);
}
