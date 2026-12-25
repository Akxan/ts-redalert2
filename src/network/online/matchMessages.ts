import { ActionType } from '@/game/action/ActionType';
import { ByteReader, ByteWriter, ProtocolError } from './ByteStream';

export const MAX_PLAYERS = 8;
export const MAX_ORDER_BYTES = 8192;
export const MAX_ORDERS_PER_MESSAGE = 256;
export const MAX_TURNS_PER_MESSAGE = 20000;
export const MAX_MATCH_MESSAGE_BYTES = 64 * 1024;
export const MAX_CHAT_BYTES = 800;
/** Every country has this many taunts, numbered from 1. */
const TAUNTS = 8;
/** Nobody is heard more often than this. */
export const TAUNT_GAP_MILLIS = 4000;
/** Every computer reports its state before the orders of each turn whose number is a multiple of this. */
export const TURNS_PER_CHECKSUM = 60;
const MAX_CHECKSUM_PARTS = 16;
const MAX_TURN = 0xffffffff;
/** A line that takes longer is told as if it took this. */
export const MAX_DELAY_MILLIS = 60000;

/** Parts of the state in the order their values stand in a checksum; "map" only counts before the first turn. */
export const CHECKSUM_PARTS = ['random', 'ids', 'objects', 'players', 'alliances', 'traits', 'map'] as const;
export type Checksum = readonly number[];

export interface Order {
    type: ActionType;
    payload: Uint8Array;
}

export interface TurnOrder extends Order {
    slot: number;
}

/** Orders of one turn in the order in which every computer executes them. */
export type Turn = readonly TurnOrder[];
export const EMPTY_TURN: Turn = Object.freeze([]);

const PLAYER_ORDERS: ReadonlySet<number> = new Set([
    ActionType.ObserveGame, ActionType.ResignGame, ActionType.PlaceBuilding, ActionType.SellObject,
    ActionType.ToggleRepair, ActionType.SelectUnits, ActionType.OrderUnits, ActionType.UpdateQueue,
    ActionType.ToggleAlliance, ActionType.ActivateSuperWeapon, ActionType.PingLocation,
]);

export enum PlayerState {
    Loading = 0,
    Ready = 1,
    Playing = 2,
    CatchingUp = 3,
    /** The line is broken, the seat is kept for a while. */
    Away = 4,
    Left = 5,
    Dropped = 6,
}

export function isGone(state: PlayerState): boolean {
    return state === PlayerState.Left || state === PlayerState.Dropped;
}

export interface PlayerStatus {
    state: PlayerState;
    loadPercent: number;
    /** How far this computer is behind the newest turn. */
    lagMillis: number;
    /** While the player is away: time left until the seat is given up. */
    secondsLeft: number;
    /** Length of his line, there and back; 0 as long as it is not known. */
    delayMillis: number;
}

export enum MatchOverReason {
    Dropped = 1,
    TooSlow = 2,
    BrokenRules = 3,
    ServerStopped = 4,
    /** The computers did not even start from the same state. */
    FilesDiffer = 5,
    /** The orders missing here are no longer kept. */
    TooLate = 6,
    /** The other computers went on without this one. */
    LineLost = 7,
    /** The computer did not get ready to begin in all the time the others can wait. */
    NotReady = 8,
}

export enum ChatScope {
    All = 0,
    Allies = 1,
    Private = 2,
}

/** From a player to the authority of the match. */
export type PlayerMessage =
    | { kind: 'attach'; receivedTurns: number }
    | { kind: 'progress'; percent: number }
    | { kind: 'loaded'; checksum: Checksum }
    | { kind: 'orders'; firstIndex: number; orders: Order[] }
    | { kind: 'confirm'; executedTurns: number }
    | { kind: 'checksum'; turn: number; checksum: Checksum }
    | { kind: 'chat'; scope: ChatScope; slots: number; text: string }
    /** Also tells what the one before took. */
    | { kind: 'ping'; time: number; delayMillis: number }
    | { kind: 'leave' }
    /** No order: it goes past the turns and only makes a sound. Only to a side that knows it, see MatchDescriptor. */
    | { kind: 'taunt'; tauntNo: number };

/** From the authority of the match to a player. */
export type AuthorityMessage =
    | { kind: 'attached'; acceptedOrders: number; closedTurns: number }
    | { kind: 'players'; players: PlayerStatus[] }
    | { kind: 'turns'; firstTurn: number; pacePercent: number; closedAt: number; turns: Turn[] }
    | { kind: 'split'; turn: number; reports: { slot: number; checksum: Checksum }[] }
    | { kind: 'chat'; from: number; scope: ChatScope; text: string }
    | { kind: 'pong'; time: number }
    | { kind: 'over'; reason: MatchOverReason }
    | { kind: 'taunt'; from: number; tauntNo: number };

const PLAYER_KINDS = ['attach', 'progress', 'loaded', 'orders', 'confirm', 'checksum', 'chat', 'ping', 'leave', 'taunt'] as const;
const AUTHORITY_KINDS = ['attached', 'players', 'turns', 'split', 'chat', 'pong', 'over', 'taunt'] as const;
/** Message numbers of the two directions do not overlap, so a mixed-up line is noticed at once. */
const FIRST_AUTHORITY_KIND = 32;
const AFTER_AUTHORITY_KINDS = 64;

export function encodePlayerMessage(message: PlayerMessage): Uint8Array {
    const out = new ByteWriter().u8(PLAYER_KINDS.indexOf(message.kind) + 1);
    switch (message.kind) {
        case 'attach':
            out.varint(message.receivedTurns);
            break;
        case 'progress':
            out.u8(message.percent);
            break;
        case 'loaded':
            writeChecksum(out, message.checksum);
            break;
        case 'orders':
            out.varint(message.firstIndex).varint(message.orders.length);
            message.orders.forEach((order) => out.u8(order.type).block(order.payload));
            break;
        case 'confirm':
            out.varint(message.executedTurns);
            break;
        case 'checksum':
            writeChecksum(out.varint(message.turn), message.checksum);
            break;
        case 'chat':
            out.u8(message.scope).u8(message.slots).text(message.text);
            break;
        case 'ping':
            out.u32(message.time).varint(message.delayMillis);
            break;
        case 'taunt':
            out.u8(message.tauntNo);
            break;
    }
    return out.finish();
}

/** Nothing for a kind that only a newer version knows. */
export function decodePlayerMessage(bytes: Uint8Array): PlayerMessage | undefined {
    const input = new ByteReader(bytes);
    const number = input.u8();
    if (number > PLAYER_KINDS.length && number < FIRST_AUTHORITY_KIND) {
        return undefined;
    }
    const message = readPlayerMessage(input, PLAYER_KINDS[number - 1]);
    input.end();
    return message;
}

function readPlayerMessage(input: ByteReader, kind: typeof PLAYER_KINDS[number] | undefined): PlayerMessage {
    switch (kind) {
        case 'attach':
            return { kind, receivedTurns: input.varint(MAX_TURN) };
        case 'progress':
            return { kind, percent: Math.min(100, input.u8()) };
        case 'loaded':
            return { kind, checksum: readChecksum(input) };
        case 'orders': {
            const firstIndex = input.varint();
            const count = input.varint(MAX_ORDERS_PER_MESSAGE);
            return { kind, firstIndex, orders: Array.from({ length: count }, () => readPlayerOrder(input)) };
        }
        case 'confirm':
            return { kind, executedTurns: input.varint(MAX_TURN) };
        case 'checksum':
            return { kind, turn: input.varint(MAX_TURN), checksum: readChecksum(input) };
        case 'chat':
            return { kind, scope: readChatScope(input), slots: input.u8(), text: input.text(MAX_CHAT_BYTES) };
        case 'ping':
            return { kind, time: input.u32(), delayMillis: input.varint(MAX_DELAY_MILLIS) };
        case 'leave':
            return { kind };
        case 'taunt':
            return { kind, tauntNo: input.u8() };
        default:
            throw new ProtocolError('Unknown message of a player');
    }
}

export function encodeAuthorityMessage(message: AuthorityMessage): Uint8Array {
    const out = new ByteWriter().u8(AUTHORITY_KINDS.indexOf(message.kind) + FIRST_AUTHORITY_KIND);
    switch (message.kind) {
        case 'attached':
            out.varint(message.acceptedOrders).varint(message.closedTurns);
            break;
        case 'players':
            out.u8(message.players.length);
            message.players.forEach((player) => out.u8(player.state).u8(player.loadPercent)
                .varint(player.lagMillis).varint(player.secondsLeft).varint(player.delayMillis));
            break;
        case 'turns':
            out.varint(message.firstTurn).u8(message.pacePercent).varint(message.closedAt);
            writeTurns(out, message.turns);
            break;
        case 'split':
            out.varint(message.turn).u8(message.reports.length);
            message.reports.forEach((report) => writeChecksum(out.u8(report.slot), report.checksum));
            break;
        case 'chat':
            out.u8(message.from).u8(message.scope).text(message.text);
            break;
        case 'pong':
            out.u32(message.time);
            break;
        case 'over':
            out.u8(message.reason);
            break;
        case 'taunt':
            out.u8(message.from).u8(message.tauntNo);
            break;
    }
    return out.finish();
}

/** Nothing for a kind that only a newer version knows. */
export function decodeAuthorityMessage(bytes: Uint8Array): AuthorityMessage | undefined {
    const input = new ByteReader(bytes);
    const number = input.u8();
    if (number >= FIRST_AUTHORITY_KIND + AUTHORITY_KINDS.length && number < AFTER_AUTHORITY_KINDS) {
        return undefined;
    }
    const message = readAuthorityMessage(input, AUTHORITY_KINDS[number - FIRST_AUTHORITY_KIND]);
    input.end();
    return message;
}

function readAuthorityMessage(input: ByteReader, kind: typeof AUTHORITY_KINDS[number] | undefined): AuthorityMessage {
    switch (kind) {
        case 'attached':
            return { kind, acceptedOrders: input.varint(), closedTurns: input.varint(MAX_TURN) };
        case 'players':
            return { kind, players: Array.from({ length: readPlayerCount(input) }, () => readPlayerStatus(input)) };
        case 'turns':
            return {
                kind, firstTurn: input.varint(MAX_TURN), pacePercent: Math.max(100, input.u8()), closedAt: input.varint(),
                turns: readTurns(input),
            };
        case 'split':
            return {
                kind, turn: input.varint(MAX_TURN),
                reports: Array.from({ length: readPlayerCount(input) }, () => ({ slot: readSlot(input), checksum: readChecksum(input) })),
            };
        case 'chat':
            return { kind, from: readSlot(input), scope: readChatScope(input), text: input.text(MAX_CHAT_BYTES) };
        case 'pong':
            return { kind, time: input.u32() };
        case 'over':
            return { kind, reason: input.u8() };
        case 'taunt':
            return { kind, from: readSlot(input), tauntNo: input.u8() };
        default:
            throw new ProtocolError('Unknown message of the authority');
    }
}

export function isTaunt(tauntNo: number): boolean {
    return Number.isInteger(tauntNo) && tauntNo >= 1 && tauntNo <= TAUNTS;
}

export function encodeTurns(turns: readonly Turn[]): Uint8Array {
    const out = new ByteWriter();
    writeTurns(out, turns);
    return out.finish();
}

export function decodeTurns(bytes: Uint8Array): Turn[] {
    return readTurns(new ByteReader(bytes));
}

/** A turn is the number of its orders and the orders; turns without any follow each other as one zero and their number. */
function writeTurns(out: ByteWriter, turns: readonly Turn[]): void {
    let empty = 0;
    for (const turn of turns) {
        if (!turn.length) {
            empty++;
            continue;
        }
        writeEmptyTurns(out, empty);
        empty = 0;
        out.varint(turn.length);
        turn.forEach((order) => out.u8(order.slot).u8(order.type).block(order.payload));
    }
    writeEmptyTurns(out, empty);
}

function writeEmptyTurns(out: ByteWriter, count: number): void {
    if (count) {
        out.varint(0).varint(count);
    }
}

function readTurns(input: ByteReader): Turn[] {
    const turns: Turn[] = [];
    while (input.remaining) {
        const orderCount = input.varint(MAX_ORDERS_PER_MESSAGE * MAX_PLAYERS);
        if (orderCount) {
            turns.push(Array.from({ length: orderCount }, () => readTurnOrder(input)));
        }
        else {
            for (let empty = input.varint(MAX_TURNS_PER_MESSAGE); empty > 0; empty--) {
                turns.push(EMPTY_TURN);
            }
        }
        if (turns.length > MAX_TURNS_PER_MESSAGE) {
            throw new ProtocolError(`More than ${MAX_TURNS_PER_MESSAGE} turns at once`);
        }
    }
    return turns;
}

function readTurnOrder(input: ByteReader): TurnOrder {
    const slot = readSlot(input);
    const order = readOrder(input);
    if (order.type !== ActionType.DropPlayer && !PLAYER_ORDERS.has(order.type)) {
        throw new ProtocolError(`Order ${order.type} does not belong into a turn`);
    }
    return { slot, ...order };
}

function readPlayerOrder(input: ByteReader): Order {
    const order = readOrder(input);
    if (!PLAYER_ORDERS.has(order.type)) {
        throw new ProtocolError(`Players cannot give order ${order.type}`);
    }
    return order;
}

function readOrder(input: ByteReader): Order {
    return { type: input.u8(), payload: input.block(MAX_ORDER_BYTES) };
}

function readPlayerCount(input: ByteReader): number {
    const count = input.u8();
    if (count > MAX_PLAYERS) {
        throw new ProtocolError(`${count} players`);
    }
    return count;
}

function readSlot(input: ByteReader): number {
    const slot = input.u8();
    if (slot >= MAX_PLAYERS) {
        throw new ProtocolError(`No seat ${slot}`);
    }
    return slot;
}

function readPlayerStatus(input: ByteReader): PlayerStatus {
    const state = input.u8();
    if (state > PlayerState.Dropped) {
        throw new ProtocolError(`No player state ${state}`);
    }
    return { state, loadPercent: input.u8(), lagMillis: input.varint(), secondsLeft: input.varint(), delayMillis: input.varint() };
}

function readChatScope(input: ByteReader): ChatScope {
    const scope = input.u8();
    if (scope > ChatScope.Private) {
        throw new ProtocolError(`No chat scope ${scope}`);
    }
    return scope;
}

function writeChecksum(out: ByteWriter, checksum: Checksum): void {
    out.u8(checksum.length);
    checksum.forEach((part) => out.u32(part));
}

function readChecksum(input: ByteReader): Checksum {
    const count = input.u8();
    if (!count || count > MAX_CHECKSUM_PARTS) {
        throw new ProtocolError(`Checksum of ${count} parts`);
    }
    return Array.from({ length: count }, () => input.u32());
}
