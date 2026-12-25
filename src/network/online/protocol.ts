import { OBS_COUNTRY_ID } from '@/game/gameopts/constants';
import type { AiDifficulty, GameOpts } from '@/game/gameopts/GameOpts';
import type { ZombieOpts } from '@/game/horde/zombieOpts';
import { ProtocolError } from './ByteStream';
import {
    asInteger, asList, asRecord, asText, cleanAiDifficulty, cleanGameOpts, cleanPlayerName, cleanRoomOptions, cleanSeatChoice,
    cleanTitle, type RoomOptions, type SeatChoice,
} from './gameOptions';
import { MAX_PLAYERS } from './matchMessages';

/** Raised whenever a client and a server of different age would misunderstand each other. */
export const PROTOCOL_VERSION = 1;
export const SOCKET_PATH = '/online';
export const MAX_LOBBY_MESSAGE_BYTES = 16 * 1024;
export const MAX_CHAT_LENGTH = 200;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_ROOM_MEMBERS = MAX_PLAYERS;
/** Close code of the server for "do not come back by yourself"; the reason is an OnlineErrorCode. */
export const CLOSE_REFUSED = 4000;
export const CLOSE_BROKEN_RULES = 4001;
/** A sign of life of the client; the server returns it. A silent line is noticed much sooner this way. */
export const HEARTBEAT = new Uint8Array([0]);

/** What must be the same on all computers of a match. Short digests, never the files themselves. */
export const FINGERPRINT_PARTS = ['program', 'rules', 'art', 'ai', 'modes', 'terrain'] as const;
export type FingerprintPart = typeof FINGERPRINT_PARTS[number];
export type Fingerprint = Record<FingerprintPart, string>;

const SEAT_KINDS = ['open', 'closed', 'player', 'ai'] as const;
export type SeatKind = typeof SEAT_KINDS[number];

export interface RoomSeat extends SeatChoice {
    kind: SeatKind;
    /** Closed because the map has no place for another fighter. A guest may still sit here and watch. */
    spare: boolean;
    memberId?: string;
    difficulty?: AiDifficulty;
}

export interface RoomMember {
    id: string;
    name: string;
    ready: boolean;
    /** False while the line is broken; the seat is kept for a while. */
    online: boolean;
    /** Still in the match of this room. */
    playing: boolean;
    /** Nothing as long as this computer has not looked for it. */
    hasMap?: boolean;
    /** How far a custom map has come on its way to this member. */
    mapPercent?: number;
    /** Time a message takes to the server and back. */
    delayMillis?: number;
    /** Parts of the game that are not the same as at the host's. */
    differences: FingerprintPart[];
}

export interface RoomState {
    id: string;
    title: string;
    /** Asks for a password. */
    locked?: boolean;
    hostId: string;
    phase: 'lobby' | 'match';
    options: RoomOptions;
    seats: RoomSeat[];
    members: RoomMember[];
}

export interface RoomSummary {
    id: string;
    title: string;
    hostName: string;
    /** File of the map: every player sees its title in his own language. A server from before does not tell it. */
    mapName?: string;
    mapTitle: string;
    players: number;
    seats: number;
    phase: RoomState['phase'];
    /** Asks for a password. */
    locked: boolean;
    /** Of the slowest line in the room. */
    delayMillis?: number;
    /** All together against the dead. */
    zombies?: ZombieOpts;
}

/** All a computer needs to calculate the same match as the others. */
export interface MatchDescriptor {
    /** Both feed the random numbers of the simulation. */
    gameId: string;
    timestamp: number;
    gameOpts: GameOpts;
    /** Seat of the receiver: index into gameOpts.humanPlayers. */
    localSlot: number;
    /** The authority passes taunts on. One from before cuts the line at a message it does not know. */
    taunts?: boolean;
}

export type ClientMessage =
    | { type: 'hello'; protocol: number; name: string; fingerprint: Fingerprint; token?: string; password?: string }
    | { type: 'rename'; name: string }
    | { type: 'create-room'; title: string; password?: string; options: RoomOptions }
    | { type: 'join-room'; roomId: string; password?: string }
    | { type: 'leave-room' }
    | { type: 'set-options'; options: RoomOptions }
    | { type: 'set-seat-kind'; seat: number; kind: 'open' | 'closed' | 'ai'; difficulty?: AiDifficulty }
    | { type: 'set-choice'; seat: number; choice: SeatChoice }
    | { type: 'take-seat'; seat: number }
    | { type: 'kick'; memberId: string }
    | { type: 'give-host'; memberId: string }
    | { type: 'ready'; ready: boolean }
    | { type: 'map-status'; digest: string; present: boolean }
    | { type: 'chat'; text: string }
    | { type: 'start' };

export const ONLINE_ERROR_CODES = [
    'protocol', 'password', 'server-full', 'replaced', 'server-stopping', 'broken-rules',
    'no-room', 'room-password', 'room-full', 'room-playing', 'rooms-full', 'kicked', 'not-allowed', 'cannot-start', 'map-rejected',
] as const;
export type OnlineErrorCode = typeof ONLINE_ERROR_CODES[number];

export type RoomLeftReason = 'left' | 'kicked' | 'timeout';

export type ServerMessage =
    | { type: 'welcome'; memberId: string; token: string; name: string; reconnectSeconds: number }
    | { type: 'rooms'; rooms: RoomSummary[] }
    | { type: 'room'; room: RoomState }
    | { type: 'room-left'; reason: RoomLeftReason }
    | { type: 'chat'; fromId: string; name: string; text: string }
    /** Begins a match; after a reload of the page it is sent again and the match goes on. */
    | { type: 'match'; match: MatchDescriptor }
    /** The server lacks the custom map of the room and asks a member who has it. */
    | { type: 'send-map'; digest: string }
    | { type: 'error'; code: OnlineErrorCode };

export function parseClientMessage(text: string): ClientMessage {
    return cleanClientMessage(parseJson(text));
}

export function cleanClientMessage(raw: unknown): ClientMessage {
    const from = asRecord(raw);
    switch (from.type) {
        case 'hello':
            return {
                type: from.type,
                protocol: asInteger(from.protocol, 0, 0xffff, 'protocol'),
                name: cleanPlayerName(from.name),
                fingerprint: cleanFingerprint(from.fingerprint),
                token: from.token === undefined ? undefined : asText(from.token, 64, 'token'),
                password: cleanPassword(from.password),
            };
        case 'rename':
            return { type: from.type, name: cleanPlayerName(from.name) };
        case 'create-room':
            return {
                type: from.type, title: cleanTitle(from.title), password: cleanPassword(from.password), options: cleanRoomOptions(from.options),
            };
        case 'join-room':
            return { type: from.type, roomId: asText(from.roomId, 32, 'roomId'), password: cleanPassword(from.password) };
        case 'leave-room':
        case 'start':
            return { type: from.type };
        case 'set-options':
            return { type: from.type, options: cleanRoomOptions(from.options) };
        case 'set-seat-kind':
            return cleanSeatKind(from);
        case 'set-choice':
            return { type: from.type, seat: asSeat(from.seat), choice: cleanSeatChoice(from.choice) };
        case 'take-seat':
            return { type: from.type, seat: asSeat(from.seat) };
        case 'kick':
        case 'give-host':
            return { type: from.type, memberId: asText(from.memberId, 32, 'memberId') };
        case 'ready':
            return { type: from.type, ready: from.ready === true };
        case 'map-status':
            return { type: from.type, digest: asText(from.digest, 8, 'digest'), present: from.present === true };
        case 'chat':
            return { type: from.type, text: cleanChat(from.text) };
        default:
            throw new ProtocolError('Unknown message of a client');
    }
}

/** The client trusts its server with the form of a message, but nothing reaches the simulation unchecked. */
export function parseServerMessage(text: string): ServerMessage {
    const message = asRecord(parseJson(text));
    if (message.type === 'match') {
        return { type: message.type, match: cleanMatchDescriptor(message.match) };
    }
    return message as unknown as ServerMessage;
}

export function cleanMatchDescriptor(raw: unknown): MatchDescriptor {
    const from = asRecord(raw);
    const gameId = asText(from.gameId, 64, 'gameId');
    // The replay file only takes these characters, and a name that reads as a number would seed differently.
    if (!/^[a-zA-Z0-9-]+$/.test(gameId) || !Number.isNaN(Number(gameId))) {
        throw new ProtocolError('gameId is not an identifier');
    }
    const gameOpts = cleanGameOpts(from.gameOpts);
    return {
        gameId,
        timestamp: asInteger(from.timestamp, 0, Number.MAX_SAFE_INTEGER, 'timestamp'),
        gameOpts,
        localSlot: asInteger(from.localSlot, 0, gameOpts.humanPlayers.length - 1, 'localSlot'),
        taunts: from.taunts === true || undefined,
    };
}

export function cleanChat(raw: unknown): string {
    const text = asText(raw, MAX_CHAT_LENGTH * 2, 'text').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ').trim();
    return [...text].slice(0, MAX_CHAT_LENGTH).join('');
}

/** Parts in which two computers differ, in a fixed order. */
export function compareFingerprints(one: Fingerprint, other: Fingerprint): FingerprintPart[] {
    return FINGERPRINT_PARTS.filter((part) => one[part] !== other[part]);
}

export type StartObstacle = 'not-host' | 'playing' | 'away' | 'not-ready' | 'differs' | 'map-missing' | 'too-few' | 'too-many' | 'one-team';

/** Why the room cannot start yet; the button of the host and the server use the same rules. */
export function findStartObstacles(room: RoomState, memberId: string): StartObstacle[] {
    const obstacles: StartObstacle[] = [];
    const seated = room.members.filter((member) => room.seats.some((seat) => seat.memberId === member.id));
    const others = seated.filter((member) => member.id !== room.hostId);
    const fighters = room.seats.filter(isFighter);
    if (memberId !== room.hostId) {
        obstacles.push('not-host');
    }
    if (room.phase === 'match') {
        obstacles.push('playing');
    }
    if (seated.some((member) => !member.online)) {
        obstacles.push('away');
    }
    if (others.some((member) => !member.ready)) {
        obstacles.push('not-ready');
    }
    if (seated.some((member) => member.differences.length)) {
        obstacles.push('differs');
    }
    if (seated.some((member) => !member.hasMap)) {
        obstacles.push('map-missing');
    }
    // Against the dead one is enough, and all are one team.
    if (fighters.length < (room.options.zombies ? 1 : 2)) {
        obstacles.push('too-few');
    }
    else if (!room.options.zombies && fighters[0].teamId >= 0 && fighters.every((seat) => seat.teamId === fighters[0].teamId)) {
        obstacles.push('one-team');
    }
    if (fighters.length > room.options.maxSlots) {
        obstacles.push('too-many');
    }
    return obstacles;
}

/** What a host without a server says about his room: another player's word, so it is checked. */
export function cleanRoomState(raw: unknown): RoomState {
    const from = asRecord(raw);
    const members = asList(from.members, 'members').map((entry): RoomMember => {
        const member = asRecord(entry);
        return {
            id: asText(member.id, 64, 'id'),
            name: cleanPlayerName(member.name),
            ready: member.ready === true,
            online: member.online === true,
            playing: member.playing === true,
            hasMap: typeof member.hasMap === 'boolean' ? member.hasMap : undefined,
            differences: FINGERPRINT_PARTS.filter((part) => Array.isArray(member.differences) && member.differences.includes(part)),
        };
    });
    const seats = asList(from.seats, 'seats').map((entry): RoomSeat => {
        const seat = asRecord(entry);
        const kind = SEAT_KINDS.find((candidate) => candidate === seat.kind);
        const memberId = seat.memberId === undefined ? undefined : asText(seat.memberId, 64, 'memberId');
        if (!kind || (kind === 'player' && !members.some(({ id }) => id === memberId))) {
            throw new ProtocolError('Not a seat');
        }
        return {
            kind, memberId, spare: seat.spare === true, difficulty: kind === 'ai' ? cleanAiDifficulty(seat.difficulty) : undefined,
            ...cleanSeatChoice(seat),
        };
    });
    const hostId = asText(from.hostId, 64, 'hostId');
    if (members[0]?.id !== hostId || seats.length !== MAX_PLAYERS) {
        throw new ProtocolError('Not a room');
    }
    return {
        id: asText(from.id, 64, 'id'), title: cleanTitle(from.title), hostId, phase: from.phase === 'match' ? 'match' : 'lobby',
        options: cleanRoomOptions(from.options), seats, members,
    };
}

/** Takes part in the battle, that is neither an empty seat nor a spectator. */
export function isFighter(seat: RoomSeat): boolean {
    return (seat.kind === 'player' || seat.kind === 'ai') && !isObserverSeat(seat);
}

export function isObserverSeat(seat: SeatChoice): boolean {
    return seat.countryId === OBS_COUNTRY_ID;
}

function cleanSeatKind(from: Record<string, unknown>): ClientMessage {
    const seat = asSeat(from.seat);
    if (from.kind === 'ai') {
        return { type: 'set-seat-kind', seat, kind: from.kind, difficulty: cleanAiDifficulty(from.difficulty) };
    }
    if (from.kind !== 'open' && from.kind !== 'closed') {
        throw new ProtocolError('Unknown kind of seat');
    }
    return { type: 'set-seat-kind', seat, kind: from.kind };
}

export function cleanFingerprint(raw: unknown): Fingerprint {
    const from = asRecord(raw);
    return Object.fromEntries(FINGERPRINT_PARTS.map((part) => [part, asText(from[part], 64, part)])) as Fingerprint;
}

function cleanPassword(raw: unknown): string | undefined {
    return raw === undefined ? undefined : asText(raw, MAX_PASSWORD_LENGTH, 'password');
}

function asSeat(raw: unknown): number {
    return asInteger(raw, 0, MAX_PLAYERS - 1, 'seat');
}

function parseJson(text: string): unknown {
    try {
        return JSON.parse(text);
    }
    catch {
        throw new ProtocolError('Not JSON');
    }
}
