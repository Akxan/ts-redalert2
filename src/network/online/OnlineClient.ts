import { EventDispatcher } from '@/util/event';
import { ProtocolError } from './ByteStream';
import { isMapChunk } from './MapTransfer';
import type { MatchLink } from './MatchLink';
import { encodeAuthorityMessage, encodePlayerMessage, MatchOverReason } from './matchMessages';
import { MatchSession } from './MatchSession';
import {
    parseServerMessage, PROTOCOL_VERSION, type ClientMessage, type Fingerprint, type MatchDescriptor, type OnlineErrorCode, type RoomLeftReason,
    type RoomMember, type RoomState, type RoomSummary, type ServerMessage,
} from './protocol';
import { RoomMap, type MapLibrary } from './RoomMap';
import type { ServerLine } from './ServerLine';

const TOKEN_KEY = '_r_onlineToken';

/** "reconnecting" follows a line that was there; the seat is kept for a while. */
export type OnlineStatus = 'offline' | 'connecting' | 'online' | 'reconnecting';

export interface OnlineIdentity {
    name: string;
    fingerprint: Fingerprint;
    password?: string;
}

export interface OnlineMatch {
    session: MatchSession;
    /** Bytes of the map; a custom one may still be on its way after a reload of the page. */
    map: Promise<Uint8Array>;
}

export type RoomChat = Extract<ServerMessage, { type: 'chat' }>;

/**
 * This page as a guest of the server: list of rooms, the room it is in, and the match that begins there.
 * It lives longer than any screen, so a match keeps its line while screens change.
 */
export class OnlineClient {
    readonly onStatusChange = new EventDispatcher<this, OnlineStatus>();
    /** How long a message takes to the server and back. */
    readonly onDelayChange = new EventDispatcher<this, number>();
    readonly onRoomsChange = new EventDispatcher<this, readonly RoomSummary[]>();
    readonly onRoomChange = new EventDispatcher<this, RoomState | undefined>();
    readonly onRoomLeft = new EventDispatcher<this, RoomLeftReason>();
    readonly onChat = new EventDispatcher<this, RoomChat>();
    /** A match begins, or goes on after the page was loaded again. */
    readonly onMatch = new EventDispatcher<this, OnlineMatch>();
    /** The server refused a wish, or the whole visit; in that case the status is "offline". */
    readonly onError = new EventDispatcher<this, OnlineErrorCode>();
    readonly map: RoomMap;

    private identity?: OnlineIdentity;
    private _status: OnlineStatus = 'offline';
    private _delayMillis?: number;
    private _rooms: readonly RoomSummary[] = [];
    private _room?: RoomState;
    private _memberId?: string;
    private matchLink?: ServerMatchLink;
    private leftGameId?: string;

    constructor(private readonly line: ServerLine, library: MapLibrary, private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {
        this.map = new RoomMap(library, (message) => this.send(message));
        line.onOpen.subscribe(() => this.introduce());
        line.onText.subscribe((text) => this.receive(() => this.handle(parseServerMessage(text))));
        line.onBytes.subscribe((bytes) => this.receive(() => this.handleBytes(bytes)));
        line.onBroken.subscribe(() => this.handleBroken());
        line.onRefused.subscribe((reason) => this.handleRefused(reason as OnlineErrorCode));
        line.onDelay.subscribe((millis) => {
            this._delayMillis = millis;
            this.onDelayChange.dispatch(this, millis);
        });
    }

    get status(): OnlineStatus {
        return this._status;
    }

    get delayMillis(): number | undefined {
        return this._delayMillis;
    }

    get rooms(): readonly RoomSummary[] {
        return this._rooms;
    }

    get room(): RoomState | undefined {
        return this._room;
    }

    /** This computer in its room. */
    get member(): RoomMember | undefined {
        return this._room?.members.find((member) => member.id === this._memberId);
    }

    get isHost(): boolean {
        return this._room !== undefined && this._room.hostId === this._memberId;
    }

    connect(identity: OnlineIdentity): void {
        this.identity = identity;
        this.setStatus('connecting');
        this.line.open();
    }

    /** Leaves the server; a seat in a room is given up. */
    disconnect(): void {
        if (this._room) {
            this.send({ type: 'leave-room' });
        }
        this.line.close();
        this.forget();
    }

    /** The new name also holds when the line breaks and comes back. */
    rename(name: string): void {
        if (this.identity) {
            this.identity = { ...this.identity, name };
            this.send({ type: 'rename', name });
        }
    }

    send(message: ClientMessage): void {
        this.line.send(JSON.stringify(message));
    }

    private introduce(): void {
        const { name, fingerprint, password } = this.identity!;
        this.send({ type: 'hello', protocol: PROTOCOL_VERSION, name, fingerprint, password, token: this.storage.getItem(TOKEN_KEY) ?? undefined });
    }

    private receive(action: () => void): void {
        try {
            action();
        }
        catch (error) {
            if (!(error instanceof ProtocolError)) {
                throw error;
            }
            console.error('[OnlineClient]', error);
            this.line.reset();
        }
    }

    private handle(message: ServerMessage): void {
        switch (message.type) {
            case 'welcome':
                if (message.memberId !== this._memberId) {
                    // This server does not know the visitor, nor his room.
                    this.setRoom(undefined);
                }
                this._memberId = message.memberId;
                this.storage.setItem(TOKEN_KEY, message.token);
                this.setStatus('online');
                this.map.askAgain();
                break;
            case 'rooms':
                this._rooms = message.rooms;
                // The list only goes to those without a room.
                this.setRoom(undefined);
                this.onRoomsChange.dispatch(this, message.rooms);
                break;
            case 'room':
                this.setRoom(message.room);
                break;
            case 'room-left':
                if (message.reason === 'timeout') {
                    this.matchLink?.end(MatchOverReason.Dropped);
                }
                this.setRoom(undefined);
                this.onRoomLeft.dispatch(this, message.reason);
                break;
            case 'chat':
                this.onChat.dispatch(this, message);
                break;
            case 'match':
                this.enterMatch(message.match);
                break;
            case 'send-map':
                this.map.upload(message.digest, this.line).catch((error) => console.error('[OnlineClient] Map not sent', error));
                break;
            case 'error':
                this.onError.dispatch(this, message.code);
                break;
        }
    }

    private handleBytes(bytes: Uint8Array): void {
        if (isMapChunk(bytes)) {
            this.map.receive(bytes);
        }
        else {
            this.matchLink?.receive(bytes);
        }
    }

    private enterMatch(descriptor: MatchDescriptor): void {
        const { gameId } = descriptor;
        if (gameId === this.leftGameId) {
            // Left while the line was broken; the server does not know it yet.
            this.line.send(encodePlayerMessage({ kind: 'leave' }));
            return;
        }
        if (this.matchLink?.gameId === gameId) {
            this.matchLink.open();
            return;
        }
        this.matchLink?.end(MatchOverReason.LineLost);
        const link = this.matchLink = new ServerMatchLink(gameId, this.line, () => {
            this.leftGameId = gameId;
            this.matchLink = undefined;
        });
        link.open();
        this.onMatch.dispatch(this, { session: new MatchSession(descriptor, link), map: this.map.load() });
    }

    private setRoom(room: RoomState | undefined): void {
        const before = this._room;
        this._room = room;
        this.map.use(room?.options);
        if (!this.member?.playing) {
            this.matchLink?.end(room?.phase === 'match' ? MatchOverReason.Dropped : MatchOverReason.LineLost);
        }
        if (room || before) {
            this.onRoomChange.dispatch(this, room);
        }
    }

    private handleBroken(): void {
        this.matchLink?.breakOff();
        this.map.stopUploads();
        this.setStatus(this._status === 'connecting' ? 'connecting' : 'reconnecting');
    }

    private handleRefused(reason: OnlineErrorCode): void {
        this.forget();
        this.onError.dispatch(this, reason);
    }

    private forget(): void {
        this.setRoom(undefined);
        this._rooms = [];
        this._delayMillis = undefined;
        this.setStatus('offline');
    }

    private setStatus(status: OnlineStatus): void {
        if (status !== this._status) {
            this._status = status;
            this.onStatusChange.dispatch(this, status);
        }
    }
}

/** The part of the line to the server that belongs to one match. */
class ServerMatchLink implements MatchLink {
    readonly onOpen = new EventDispatcher<this, void>();
    readonly onBroken = new EventDispatcher<this, void>();
    readonly onMessage = new EventDispatcher<this, Uint8Array>();
    private _isOpen = false;

    constructor(readonly gameId: string, private readonly line: ServerLine, private readonly onClosed: () => void) { }

    get isOpen(): boolean {
        return this._isOpen;
    }

    open(): void {
        this._isOpen = true;
        this.onOpen.dispatch(this);
    }

    breakOff(): void {
        this._isOpen = false;
        this.onBroken.dispatch(this);
    }

    /** The match went on or ended without this computer. */
    end(reason: MatchOverReason): void {
        this.receive(encodeAuthorityMessage({ kind: 'over', reason }));
    }

    receive(bytes: Uint8Array): void {
        this.onMessage.dispatch(this, bytes);
    }

    send(message: Uint8Array): void {
        if (this._isOpen) {
            this.line.send(message);
        }
    }

    reset(): void {
        this.line.reset();
    }

    close(): void {
        this._isOpen = false;
        this.onClosed();
    }
}
