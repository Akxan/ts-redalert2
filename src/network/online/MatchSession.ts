import { EventDispatcher } from '@/util/event';
import { ActionType } from '@/game/action/ActionType';
import { ProtocolError } from './ByteStream';
import { turnTiming, type TurnTiming } from './gameOptions';
import type { MatchLink } from './MatchLink';
import {
    decodeAuthorityMessage, encodePlayerMessage, MAX_DELAY_MILLIS, MAX_ORDERS_PER_MESSAGE, MatchOverReason, PlayerState,
    type AuthorityMessage, type ChatScope, type Checksum, type Order, type PlayerMessage, type PlayerStatus, type Turn,
} from './matchMessages';
import type { TurnsArrival } from './PlayoutClock';
import type { MatchDescriptor } from './protocol';

const CONFIRM_MILLIS = 250;
const PING_MILLIS = 2000;

export interface MatchChat {
    from: number;
    scope: ChatScope;
    text: string;
}

export interface MatchTaunt {
    from: number;
    tauntNo: number;
}

export interface MatchSplit {
    turn: number;
    reports: { slot: number; checksum: Checksum }[];
}

/**
 * One player's side of a match: keeps the turns that arrived until the simulation takes them, repeats
 * orders that were lost with a broken line, and tells the display who is there. It works the same over
 * the server and over the direct mode.
 */
export class MatchSession {
    readonly timing: TurnTiming;
    readonly onTurns = new EventDispatcher<this, TurnsArrival>();
    readonly onPlayersChange = new EventDispatcher<this, readonly PlayerStatus[]>();
    readonly onLineChange = new EventDispatcher<this, boolean>();
    readonly onSplit = new EventDispatcher<this, MatchSplit>();
    readonly onChat = new EventDispatcher<this, MatchChat>();
    readonly onTaunt = new EventDispatcher<this, MatchTaunt>();
    readonly onOver = new EventDispatcher<this, MatchOverReason>();

    private readonly arrived: (Turn | undefined)[] = [];
    private takenTurns = 0;
    private closedTurns = 0;
    /** Own orders that did not come back in a turn yet. An order is known by its number since the start of the match. */
    private readonly unconfirmed: { index: number; order: Order }[] = [];
    private confirmedOrders = 0;
    private nextOrderIndex = 0;
    private attached = false;
    private started = false;
    private disposed = false;
    private loadPercent = 0;
    private startChecksum?: Checksum;
    private confirmedAt = -Infinity;
    private pingedAt = -Infinity;
    private _players: readonly PlayerStatus[];
    private _over?: MatchOverReason;
    private _roundTripMillis?: number;
    private _speedPercent = 100;

    constructor(readonly descriptor: MatchDescriptor, private readonly link: MatchLink, private readonly now: () => number = () => performance.now()) {
        this.timing = turnTiming(descriptor.gameOpts.gameSpeed);
        this._players = descriptor.gameOpts.humanPlayers.map(() => ({
            state: PlayerState.Loading, loadPercent: 0, lagMillis: 0, secondsLeft: 0, delayMillis: 0,
        }));
        // The match may be over before the screen for it is open.
        link.onMessage.subscribe(this.handleMessage);
    }

    get localSlot(): number {
        return this.descriptor.localSlot;
    }

    get players(): readonly PlayerStatus[] {
        return this._players;
    }

    get over(): MatchOverReason | undefined {
        return this._over;
    }

    /** The line to the others is there and orders reach them. */
    get isOnline(): boolean {
        return this.attached;
    }

    get roundTripMillis(): number | undefined {
        return this._roundTripMillis;
    }

    /** Less than 100 while the match waits a little for a slow computer. */
    get speedPercent(): number {
        return this._speedPercent;
    }

    /** Number of turns that arrived so far without a gap. */
    get receivedTurns(): number {
        return this.takenTurns + this.arrived.length;
    }

    /** Turns closed by the authority when this computer joined or came back; more than it has while it catches up. */
    get knownTurns(): number {
        return Math.max(this.closedTurns, this.receivedTurns);
    }

    start(): void {
        if (this.started) {
            return;
        }
        this.started = true;
        this.link.onOpen.subscribe(this.handleOpen);
        this.link.onBroken.subscribe(this.handleBroken);
        if (this.link.isOpen) {
            this.handleOpen();
        }
    }

    /** Hands over the orders of a turn, or nothing if it has not arrived yet. Turns are taken one after the other. */
    takeTurn(turn: number): Turn | undefined {
        if (turn !== this.takenTurns) {
            throw new Error(`Turn ${turn} taken, but ${this.takenTurns} is next`);
        }
        const orders = this.arrived.shift();
        if (orders) {
            this.takenTurns++;
        }
        return orders;
    }

    /** Orders are executed when they come back in a turn. While the line is broken nothing can be ordered. */
    giveOrders(orders: Order[]): boolean {
        if (!this.attached || this._over !== undefined) {
            return false;
        }
        const firstIndex = this.nextOrderIndex;
        orders.forEach((order) => this.unconfirmed.push({ index: this.nextOrderIndex++, order }));
        this.sendOrders(firstIndex, orders);
        return true;
    }

    reportProgress(percent: number): void {
        this.loadPercent = percent;
        this.sendWhenAttached({ kind: 'progress', percent });
    }

    /** The simulation stands ready; its checksum must be the same on all computers. */
    reportLoaded(checksum: Checksum): void {
        this.startChecksum = checksum;
        this.sendWhenAttached({ kind: 'loaded', checksum });
    }

    confirm(executedTurns: number): void {
        const now = this.now();
        if (now - this.confirmedAt >= CONFIRM_MILLIS) {
            this.confirmedAt = now;
            this.sendWhenAttached({ kind: 'confirm', executedTurns });
        }
        if (now - this.pingedAt >= PING_MILLIS) {
            this.pingedAt = now;
            this.sendWhenAttached({
                kind: 'ping', time: Math.floor(now) >>> 0, delayMillis: Math.min(MAX_DELAY_MILLIS, this._roundTripMillis ?? 0),
            });
        }
    }

    reportChecksum(turn: number, checksum: Checksum): void {
        this.sendWhenAttached({ kind: 'checksum', turn, checksum });
    }

    sendChat(scope: ChatScope, slots: readonly number[], text: string): void {
        this.sendWhenAttached({ kind: 'chat', scope, slots: slots.reduce((mask, slot) => mask | (1 << slot), 0), text });
    }

    /** Comes back like a line of the chat if it was passed on. */
    sendTaunt(tauntNo: number): void {
        if (this.descriptor.taunts) {
            this.sendWhenAttached({ kind: 'taunt', tauntNo });
        }
    }

    /** Leaves for good; the seat is given up at once. */
    leave(): void {
        if (this._over === undefined && !this.disposed) {
            this.link.send(encodePlayerMessage({ kind: 'leave' }));
        }
        this.dispose();
    }

    dispose(): void {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        this.attached = false;
        this.link.onOpen.unsubscribe(this.handleOpen);
        this.link.onBroken.unsubscribe(this.handleBroken);
        this.link.onMessage.unsubscribe(this.handleMessage);
        this.link.close();
    }

    private readonly handleOpen = (): void => {
        this.link.send(encodePlayerMessage({ kind: 'attach', receivedTurns: this.receivedTurns }));
    };

    private readonly handleBroken = (): void => {
        if (this.attached) {
            this.attached = false;
            this.onLineChange.dispatch(this, false);
        }
    };

    private readonly handleMessage = (bytes: Uint8Array): void => {
        let message: AuthorityMessage | undefined;
        try {
            message = decodeAuthorityMessage(bytes);
            if (message?.kind === 'turns' && message.firstTurn > this.receivedTurns) {
                throw new ProtocolError('Turns are missing in between');
            }
        }
        catch (error) {
            console.error('[MatchSession]', error);
            this.link.reset();
            return;
        }
        if (message) {
            this.handle(message);
        }
    };

    private handle(message: AuthorityMessage): void {
        switch (message.kind) {
            case 'attached':
                this.handleAttached(message.acceptedOrders, message.closedTurns);
                break;
            case 'players':
                this._players = message.players;
                this.onPlayersChange.dispatch(this, message.players);
                break;
            case 'turns':
                this.handleTurns(message);
                break;
            case 'split':
                this.onSplit.dispatch(this, message);
                break;
            case 'chat':
                this.onChat.dispatch(this, message);
                break;
            case 'taunt':
                this.onTaunt.dispatch(this, message);
                break;
            case 'pong':
                this._roundTripMillis = ((Math.floor(this.now()) >>> 0) - message.time) >>> 0;
                break;
            case 'over':
                if (this._over === undefined) {
                    this._over = message.reason;
                    this.onOver.dispatch(this, message.reason);
                }
                break;
        }
    }

    private handleAttached(acceptedOrders: number, closedTurns: number): void {
        this.attached = true;
        this.closedTurns = closedTurns;
        if (this.loadPercent) {
            this.reportProgress(this.loadPercent);
        }
        if (this.startChecksum) {
            this.reportLoaded(this.startChecksum);
        }
        if (this.nextOrderIndex < acceptedOrders) {
            // After a reload of the page the numbers go on where they stood before.
            this.nextOrderIndex = acceptedOrders;
        }
        const lost = this.unconfirmed.filter(({ index }) => index >= acceptedOrders);
        if (lost.length) {
            this.sendOrders(lost[0].index, lost.map(({ order }) => order));
        }
        this.onLineChange.dispatch(this, true);
    }

    private handleTurns(message: Extract<AuthorityMessage, { kind: 'turns' }>): void {
        const fresh = message.turns.slice(this.receivedTurns - message.firstTurn);
        if (!fresh.length) {
            return;
        }
        const firstTurn = this.receivedTurns;
        for (const turn of fresh) {
            this.arrived.push(turn);
            for (const order of turn) {
                if (order.slot === this.localSlot && order.type !== ActionType.DropPlayer) {
                    this.confirmedOrders++;
                }
            }
        }
        this._speedPercent = Math.round(10000 / message.pacePercent);
        while (this.unconfirmed.length && this.unconfirmed[0].index < this.confirmedOrders) {
            this.unconfirmed.shift();
        }
        this.onTurns.dispatch(this, {
            firstTurn, lastTurn: this.receivedTurns - 1, closedAt: message.closedAt, pacePercent: message.pacePercent,
            arrivedAt: this.now(),
        });
    }

    private sendOrders(firstIndex: number, orders: Order[]): void {
        for (let start = 0; start < orders.length; start += MAX_ORDERS_PER_MESSAGE) {
            this.sendWhenAttached({
                kind: 'orders', firstIndex: firstIndex + start, orders: orders.slice(start, start + MAX_ORDERS_PER_MESSAGE),
            });
        }
    }

    private sendWhenAttached(message: PlayerMessage): void {
        if (this.attached) {
            this.link.send(encodePlayerMessage(message));
        }
    }
}
