import { ProtocolError } from '@/network/online/ByteStream';
import { turnTiming } from '@/network/online/gameOptions';
import { MatchAuthority, PATIENCE_MILLIS } from '@/network/online/MatchAuthority';
import type { MatchLink } from '@/network/online/MatchLink';
import {
    decodeAuthorityMessage, encodeAuthorityMessage, isGone, MatchOverReason, MAX_MATCH_MESSAGE_BYTES,
} from '@/network/online/matchMessages';
import { TurnLog } from '@/network/online/TurnLog';
import { EventDispatcher, type IEvent } from '@/util/event';
import { startSteadyTimer } from '@/util/steadyTimer';
import { base64StringToUint8Array, uint8ArrayToBase64String } from '@/util/string';

const TIMER_MILLIS = 15;
/** A seat whose computer did not join after a change of the leader is given up after this time. */
const RECONNECT_MILLIS = 15000;
/** Lines that break within this time belong to one event: perhaps it is the own cable. */
const LOSS_REVIEW_MILLIS = 3000;
const MAJORITY_WAIT_MILLIS = 3000;
const HALF_WAIT_MILLIS = 10000;
const GIVE_UP_MILLIS = 15000;
/** A leader whose line is open may stand still for as long as any other. He himself is asked first, so this is a little more. */
const LEADER_SILENCE_MILLIS = PATIENCE_MILLIS + 30000;
/** Without a call of the timer for this long, the whole page stood still. */
const PAUSE_MILLIS = 1000;
/** Turns handed to a new leader; two computers in one network are never further apart. */
const TAIL_TURNS = 600;

type LanMatchMessage =
    /** From a player to the leader and back; the data are messages of a match as over the server. */
    | { type: 'match-up' | 'match-down'; gameId: string; data: string }
    /** The sender has no leader yet or lost him, and wants to follow the receiver. The data are the last turns that arrived. */
    | { type: 'match-join'; gameId: string; data: string }
    /** The new leader runs the match, or does not want to. */
    | { type: 'match-ready' | 'match-decline'; gameId: string };

/** What a match needs from the direct connections between the players. */
export interface LanMatchMesh {
    readonly onSnapshotChange: IEvent<unknown, unknown>;
    readonly onAppMessage: IEvent<unknown, { from: { id: string }; payload: unknown }>;
    isConnected(peerId: string): boolean;
    sendAppMessage(peerId: string, payload: unknown): void;
}

export interface LanMatchSeats {
    gameId: string;
    gameSpeed: number;
    /** Players in the order of their seats. */
    peerIds: readonly string[];
    localSlot: number;
}

/**
 * A match without a server: the player on the first seat leads it, that is he runs the authority for all.
 * Every computer keeps the turns, so when the leader is gone the next one goes on where he stopped. Of two
 * groups that lost each other only the bigger one goes on; two single players both do.
 */
export class LanMatchLink implements MatchLink {
    readonly onOpen = new EventDispatcher<this, void>();
    readonly onBroken = new EventDispatcher<this, void>();
    readonly onMessage = new EventDispatcher<this, Uint8Array>();
    /** The own player is finished. */
    readonly onClosed = new EventDispatcher<this, void>();

    private readonly log = new TurnLog();
    /** Seats that are given up; such a computer may still lead for the others. */
    private readonly finished = new Set<number>();
    private readonly outOfReach = new Set<number>();
    /** Lines that broke a moment ago while this computer leads. */
    private readonly lost = new Map<number, number>();
    private readonly joined = new Set<number>();
    private authority?: MatchAuthority;
    private leader = 0;
    /** Since when this computer has no leader. */
    private searchingSince?: number;
    /** When the leader was last heard. */
    private heardAt: number;
    private updatedAt: number;
    private _isOpen = false;
    private isClosed = false;
    private isDisposed = false;
    private readonly stopTimer: () => void;

    constructor(
        private readonly mesh: LanMatchMesh, private readonly seats: LanMatchSeats,
        private readonly now: () => number = () => performance.now(), startTimer: typeof startSteadyTimer = startSteadyTimer,
    ) {
        this.heardAt = this.updatedAt = this.now();
        this.mesh.onAppMessage.subscribe(this.handleAppMessage);
        this.mesh.onSnapshotChange.subscribe(this.watchLines);
        this.stopTimer = startTimer(TIMER_MILLIS, this.update);
        if (seats.localSlot === this.leader) {
            this.lead();
        }
        else {
            this.searchingSince = this.now();
            this.ask(this.leader);
        }
        this.watchLines();
    }

    get gameId(): string {
        return this.seats.gameId;
    }

    get isOpen(): boolean {
        return this._isOpen;
    }

    send(message: Uint8Array): void {
        if (!this._isOpen) {
            return;
        }
        if (this.authority) {
            queueMicrotask(() => this.receiveFromPlayer(this.seats.localSlot, message));
        }
        else {
            this.tell(this.leader, { type: 'match-up', gameId: this.seats.gameId, data: uint8ArrayToBase64String(message) });
        }
    }

    reset(): void {
        this.breakOff();
        this.open();
    }

    /** A leader goes on leading for the others as long as he is in the room. */
    close(): void {
        if (!this.isClosed) {
            this.isClosed = true;
            this._isOpen = false;
            this.onClosed.dispatch(this);
        }
    }

    /** The room is left or the next match begins. */
    dispose(): void {
        if (!this.isDisposed) {
            this.isDisposed = true;
            this.close();
            this.stopTimer();
            this.mesh.onAppMessage.unsubscribe(this.handleAppMessage);
            this.mesh.onSnapshotChange.unsubscribe(this.watchLines);
        }
    }

    private open(): void {
        if (!this.isClosed) {
            this._isOpen = true;
            this.onOpen.dispatch(this);
        }
    }

    private breakOff(): void {
        if (this._isOpen) {
            this._isOpen = false;
            this.onBroken.dispatch(this);
        }
    }

    private lead(): void {
        const { gameId, peerIds, localSlot, gameSpeed } = this.seats;
        const authority = this.authority = new MatchAuthority({
            timing: turnTiming(gameSpeed), playerCount: peerIds.length, reconnectMillis: RECONNECT_MILLIS, patienceMillis: PATIENCE_MILLIS,
            log: this.log, events: { playerGone: (slot) => this.finished.add(slot) },
        }, this.now());
        this.searchingSince = undefined;
        peerIds.forEach((_, slot) => {
            if (this.outOfReach.has(slot)) {
                authority.remove(slot, MatchOverReason.LineLost);
                return;
            }
            authority.connect(slot, {
                writable: true,
                send: (bytes) => slot === localSlot
                    ? this.receiveFromAuthority(bytes)
                    : this.tell(slot, { type: 'match-down', gameId, data: uint8ArrayToBase64String(bytes) }),
            });
            if (slot !== localSlot) {
                this.tell(slot, { type: 'match-ready', gameId });
            }
        });
        this.open();
    }

    private readonly update = (): void => {
        const now = this.now();
        this.forgivePause(now);
        this.authority?.update(now);
        if (this.lost.size && now - Math.min(...this.lost.values()) >= LOSS_REVIEW_MILLIS) {
            this.reviewLosses();
        }
        if (this.searchingSince !== undefined) {
            this.search(now - this.searchingSince);
        }
        else if (!this.authority && !this.isClosed && now - this.heardAt > LEADER_SILENCE_MILLIS) {
            this.outOfReach.add(this.leader);
            this.followNext();
        }
    };

    /** What came in while this page stood still is only read now, so nobody was silent for that long. */
    private forgivePause(now: number): void {
        const pause = now - this.updatedAt;
        this.updatedAt = now;
        if (pause > PAUSE_MILLIS) {
            const forgive = (since: number) => Math.min(now, since + pause);
            this.heardAt = forgive(this.heardAt);
            this.searchingSince = this.searchingSince === undefined ? undefined : forgive(this.searchingSince);
            this.lost.forEach((since, slot) => this.lost.set(slot, forgive(since)));
        }
    }

    private readonly watchLines = (): void => {
        const { peerIds, localSlot } = this.seats;
        peerIds.forEach((peerId, slot) => {
            if (slot === localSlot || this.outOfReach.has(slot) || this.mesh.isConnected(peerId)) {
                return;
            }
            this.outOfReach.add(slot);
            this.joined.delete(slot);
            if (this.authority && !this.finished.has(slot)) {
                this.authority.disconnect(slot, this.now());
                this.lost.set(slot, this.now());
            }
        });
        if (!this.authority && this.outOfReach.has(this.leader) && !this.isClosed) {
            this.followNext();
        }
    };

    /** The leader himself may be the one whose line is broken. */
    private reviewLosses(): void {
        const present = this.countPresent();
        if (present * 2 < present + this.lost.size) {
            this.authority!.stop(MatchOverReason.LineLost);
        }
        else {
            this.lost.forEach((_, slot) => this.authority!.remove(slot, MatchOverReason.LineLost));
        }
        this.lost.clear();
    }

    private followNext(): void {
        const { peerIds, localSlot } = this.seats;
        this.breakOff();
        this.searchingSince ??= this.now();
        this.leader = peerIds.findIndex((_, slot) => slot === localSlot || this.isPresent(slot));
        this.heardAt = this.now();
        if (this.leader === localSlot) {
            this.joined.add(localSlot);
        }
        else {
            this.ask(this.leader);
        }
    }

    private ask(slot: number): void {
        const firstTurn = Math.max(this.log.firstKept, this.log.length - TAIL_TURNS);
        const turns = this.log.read(firstTurn, MAX_MATCH_MESSAGE_BYTES);
        const tail = encodeAuthorityMessage({ kind: 'turns', firstTurn, turns, pacePercent: 100, closedAt: 0 });
        this.tell(slot, { type: 'match-join', gameId: this.seats.gameId, data: uint8ArrayToBase64String(tail) });
    }

    private search(waited: number): void {
        const present = this.countPresent();
        const joined = [...this.joined].filter((slot) => this.isPresent(slot)).length;
        const before = this.seats.peerIds.length - this.finished.size;
        const isEnough = (joined === present && joined * 2 >= before) ||
            (waited > MAJORITY_WAIT_MILLIS && joined * 2 > before) ||
            (waited > HALF_WAIT_MILLIS && joined * 2 === before);
        if (this.leader === this.seats.localSlot && isEnough) {
            this.lead();
        }
        else if (waited > (this.leader === this.seats.localSlot ? GIVE_UP_MILLIS : LEADER_SILENCE_MILLIS)) {
            // The others go on without this computer, if they still can.
            this.searchingSince = undefined;
            const over = encodeAuthorityMessage({ kind: 'over', reason: MatchOverReason.LineLost });
            // Whoever followed would wait for an answer for as long as the line is open.
            const { gameId, localSlot } = this.seats;
            this.joined.forEach((slot) => slot !== localSlot && this.tell(slot, { type: 'match-down', gameId, data: uint8ArrayToBase64String(over) }));
            this.receiveFromAuthority(over);
        }
    }

    private isPresent(slot: number): boolean {
        return !this.finished.has(slot) && !this.outOfReach.has(slot);
    }

    private countPresent(): number {
        return this.seats.peerIds.filter((_, slot) => this.isPresent(slot)).length;
    }

    private readonly handleAppMessage = ({ from, payload }: { from: { id: string }; payload: unknown }): void => {
        const message = payload as LanMatchMessage;
        const slot = this.seats.peerIds.indexOf(from.id);
        if (slot < 0 || message?.gameId !== this.seats.gameId) {
            return;
        }
        if (slot === this.leader) {
            this.heardAt = this.now();
        }
        try {
            this.handle(slot, message);
        }
        catch (error) {
            console.error('[LanMatchLink]', error);
        }
    };

    private handle(slot: number, message: LanMatchMessage): void {
        switch (message.type) {
            case 'match-up':
                this.receiveFromPlayer(slot, decodeBytes(message.data));
                break;
            case 'match-down':
                if (slot === this.leader) {
                    const bytes = decodeBytes(message.data);
                    this.remember(bytes);
                    this.receiveFromAuthority(bytes);
                }
                break;
            case 'match-join':
                this.handleJoin(slot, decodeBytes(message.data));
                break;
            case 'match-ready':
                if (slot === this.leader && this.searchingSince !== undefined) {
                    this.searchingSince = undefined;
                    this.open();
                }
                break;
            case 'match-decline':
                if (slot === this.leader && this.searchingSince !== undefined) {
                    this.finished.add(slot);
                    this.followNext();
                }
                break;
        }
    }

    private handleJoin(slot: number, tail: Uint8Array): void {
        const { gameId } = this.seats;
        if (this.authority) {
            this.tell(slot, { type: 'match-ready', gameId });
        }
        else if (this.isClosed) {
            this.tell(slot, { type: 'match-decline', gameId });
        }
        else {
            this.remember(tail);
            this.joined.add(slot);
        }
    }

    private receiveFromPlayer(slot: number, bytes: Uint8Array): void {
        try {
            this.authority?.receive(slot, bytes, this.now());
        }
        catch (error) {
            if (!(error instanceof ProtocolError)) {
                throw error;
            }
            console.error('[LanMatchLink] Broken message', error);
            this.authority!.remove(slot, MatchOverReason.BrokenRules);
        }
        this.authority?.update(this.now());
    }

    private receiveFromAuthority(bytes: Uint8Array): void {
        queueMicrotask(() => {
            if (!this.isClosed) {
                this.onMessage.dispatch(this, bytes);
            }
        });
    }

    /** Keeps what this computer needs in case it has to lead. */
    private remember(bytes: Uint8Array): void {
        const message = decodeAuthorityMessage(bytes);
        if (message?.kind === 'turns' && message.firstTurn <= this.log.length) {
            message.turns.slice(this.log.length - message.firstTurn).forEach((turn) => this.log.append(turn));
        }
        else if (message?.kind === 'players') {
            message.players.forEach(({ state }, slot) => isGone(state) && this.finished.add(slot));
        }
    }

    private tell(slot: number, message: LanMatchMessage): void {
        try {
            this.mesh.sendAppMessage(this.seats.peerIds[slot], message);
        }
        catch {
            // The line is gone; watchLines hears of it.
        }
    }
}

function decodeBytes(data: unknown): Uint8Array {
    if (typeof data !== 'string' || data.length > MAX_MATCH_MESSAGE_BYTES * 2) {
        throw new ProtocolError('Not a message of a match');
    }
    return base64StringToUint8Array(data);
}
