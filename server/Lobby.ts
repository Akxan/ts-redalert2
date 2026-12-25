import { randomInt } from 'node:crypto';
import { ProtocolError } from '@/network/online/ByteStream';
import { PROTOCOL_VERSION, type ClientMessage, type OnlineErrorCode, type RoomSummary } from '@/network/online/protocol';
import { RoomError } from '@/network/online/Room';
import type { Log } from './Log';
import { PasswordGuard } from './PasswordGuard';
import { RoomHost } from './RoomHost';
import { Session } from './Session';
import type { Settings } from './Settings';
import type { WebSocketConnection } from './ws/WebSocketConnection';

const SWEEP_MILLIS = 5000;
const LIST_MILLIS = 500;
/** Somebody without a room who comes back later than this starts anew, and does not learn any more what became of his room. */
const FORGET_MILLIS = 600000;
/** No letters that look like others: players read the name of a room to each other. */
const ROOM_ID_LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const ROOM_ID_LENGTH = 8;

export type Hello = Extract<ClientMessage, { type: 'hello' }>;

/** Everybody on this server and all rooms. */
export class Lobby {
    private readonly sessions = new Map<string, Session>();
    private readonly rooms = new Map<string, RoomHost>();
    private readonly guard: PasswordGuard;
    private readonly sweeper: NodeJS.Timeout;
    private listTimer?: NodeJS.Timeout;

    constructor(private readonly settings: Settings, private readonly log: Log) {
        this.guard = new PasswordGuard(settings.password);
        this.sweeper = setInterval(() => this.sweep(Date.now()), SWEEP_MILLIS);
    }

    get roomCount(): number {
        return this.rooms.size;
    }

    get matchCount(): number {
        return [...this.rooms.values()].filter((room) => room.hasMatch).length;
    }

    get isMatchRunning(): boolean {
        return [...this.rooms.values()].some((room) => room.isMatchRunning);
    }

    get playerCount(): number {
        return [...this.sessions.values()].filter((session) => session.isOnline).length;
    }

    /** Lets somebody in, or says why not. */
    enter(hello: Hello, address: string, connection: WebSocketConnection): Session | OnlineErrorCode {
        if (hello.protocol !== PROTOCOL_VERSION) {
            return 'protocol';
        }
        let session = hello.token ? this.sessions.get(hello.token) : undefined;
        if (!session) {
            // Whoever is known here has given it; somebody else who guesses behind the same address must not cost him his match.
            if (!this.guard.admits(hello.password ?? '', address)) {
                return 'password';
            }
            if (this.sessions.size >= this.settings.maxClients && !this.forgetAbsent()) {
                return 'server-full';
            }
            session = new Session(hello.name || 'Commander', hello.fingerprint);
            this.sessions.set(session.token, session);
        }
        session.connect(connection, address);
        session.fingerprint = hello.fingerprint;
        if (!session.room && hello.name) {
            session.name = hello.name;
        }
        session.send({
            type: 'welcome', memberId: session.id, token: session.token, name: session.name, reconnectSeconds: this.settings.reconnectSeconds,
        });
        if (session.room) {
            session.room.setOnline(session);
        }
        else {
            if (session.roomLoss) {
                session.send({ type: 'room-left', reason: session.roomLoss });
                session.roomLoss = undefined;
            }
            session.send({ type: 'rooms', rooms: this.listRooms() });
        }
        return session;
    }

    exit(session: Session): void {
        session.disconnect(Date.now());
        session.room?.setOnline(session);
    }

    handle(session: Session, message: ClientMessage): void {
        this.carryOut(session, () => this.dispatch(session, message));
    }

    handleBytes(session: Session, bytes: Uint8Array): void {
        this.carryOut(session, () => session.room?.handleBytes(session, bytes));
    }

    stop(): void {
        clearInterval(this.sweeper);
        clearTimeout(this.listTimer);
        this.rooms.forEach((room) => room.stop());
        this.sessions.forEach((session) => session.close(1001, 'server-stopping' satisfies OnlineErrorCode));
    }

    /** What the rules of a room do not allow is no offence; whoever wanted it learns why. */
    private carryOut(session: Session, action: () => void): void {
        try {
            action();
        }
        catch (error) {
            if (!(error instanceof RoomError)) {
                throw error;
            }
            session.send({ type: 'error', code: error.code });
        }
    }

    private dispatch(session: Session, message: ClientMessage): void {
        switch (message.type) {
            case 'hello':
                throw new ProtocolError('Introduced twice');
            case 'create-room':
                this.createRoom(session, message);
                return;
            case 'join-room':
                this.joinRoom(session, message);
                return;
            case 'rename':
                // Also holds in the next room.
                session.name = message.name || session.name;
                if (!session.room) {
                    return;
                }
        }
        if (!session.room) {
            throw new RoomError('no-room');
        }
        session.room.handle(session, message);
        if (!session.room) {
            session.send({ type: 'rooms', rooms: this.listRooms() });
        }
    }

    private createRoom(session: Session, { title, password, options }: Extract<ClientMessage, { type: 'create-room' }>): void {
        if (session.room) {
            throw new RoomError('not-allowed');
        }
        if (this.rooms.size >= this.settings.maxRooms) {
            throw new RoomError('rooms-full');
        }
        const id = this.createRoomId();
        this.rooms.set(id, new RoomHost(id, title, new PasswordGuard(password ?? ''), session, options, this.settings, this.log, {
            changed: () => this.listChanged(),
            empty: () => {
                this.rooms.delete(id);
                this.log.info('room.close', { room: id, rooms: this.rooms.size });
                this.listChanged();
            },
        }));
        this.log.info('room.open', { room: id, rooms: this.rooms.size });
    }

    private joinRoom(session: Session, { roomId, password }: Extract<ClientMessage, { type: 'join-room' }>): void {
        if (session.room) {
            throw new RoomError('not-allowed');
        }
        const room = this.rooms.get(roomId.toLowerCase());
        if (!room) {
            throw new RoomError('no-room');
        }
        room.join(session, password ?? '');
    }

    private createRoomId(): string {
        let id: string;
        do {
            id = Array.from({ length: ROOM_ID_LENGTH }, () => ROOM_ID_LETTERS[randomInt(ROOM_ID_LETTERS.length)]).join('');
        } while (this.rooms.has(id));
        return id;
    }

    private listRooms(): RoomSummary[] {
        return [...this.rooms.values()].map((room) => room.describe());
    }

    /** Whoever looks for a room sees the list change, but not at every click in every room. */
    private listChanged(): void {
        this.listTimer ??= setTimeout(() => {
            this.listTimer = undefined;
            const rooms = this.listRooms();
            this.sessions.forEach((session) => !session.room && session.send({ type: 'rooms', rooms }));
        }, LIST_MILLIS);
    }

    /** Makes place for a newcomer. Whoever is gone and has no room loses nothing. */
    private forgetAbsent(): boolean {
        const absent = [...this.sessions.values()].find((session) => !session.room && !session.isOnline);
        return absent !== undefined && this.sessions.delete(absent.token);
    }

    private sweep(now: number): void {
        this.rooms.forEach((room) => room.sweep(now));
        this.sessions.forEach((session, token) => {
            if (!session.room && session.awaySince !== undefined && now - session.awaySince > FORGET_MILLIS) {
                this.sessions.delete(token);
            }
        });
        this.guard.forgetOld(now);
    }
}
