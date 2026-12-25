import { LanMatchLink } from '@/network/lan/LanMatchLink';
import type { LanMeshAppMessage, LanMeshSession, LanMeshSnapshot } from '@/network/lan/LanMeshSession';
import { ProtocolError } from '@/network/online/ByteStream';
import { asInteger, asList, asRecord, asText, cleanRoomOptions, type RoomOptions, type SeatChoice } from '@/network/online/gameOptions';
import { MatchSession } from '@/network/online/MatchSession';
import type { OnlineMatch } from '@/network/online/OnlineClient';
import {
    cleanClientMessage, cleanFingerprint, cleanMatchDescriptor, cleanRoomState, findStartObstacles, ONLINE_ERROR_CODES, PROTOCOL_VERSION,
    type ClientMessage, type Fingerprint, type MatchDescriptor, type OnlineErrorCode, type RoomMember, type RoomState, type StartObstacle,
} from '@/network/online/protocol';
import { Room, RoomError, type RoomGuest } from '@/network/online/Room';
import { RoomMap, type MapLibrary, type MapLine } from '@/network/online/RoomMap';
import { EventDispatcher } from '@/util/event';
import { base64StringToUint8Array, uint8ArrayToBase64String } from '@/util/string';
import { createUuid } from '@/util/uuid';

/** How often the host asks two guests again to connect to each other. */
const CONNECT_AGAIN_MILLIS = 5000;

type LanRoomMessage =
    /** From the host to all, after every change. A newcomer learns from it who the host is. */
    | { type: 'room'; room: RoomState; fingerprints: Record<string, Fingerprint> }
    /** To the host: takes a seat, or tells a new host what this computer has. */
    | { type: 'room-join'; protocol: number; fingerprint: Fingerprint }
    /** To the host: to whom the sender has a line. */
    | { type: 'room-lines'; peerIds: string[] }
    /** To the host, the same wishes as at the server. */
    | { type: 'room-wish'; wish: ClientMessage }
    | { type: 'room-refused'; code: OnlineErrorCode }
    | { type: 'room-map'; data: string }
    /** From the host: a match begins. */
    | { type: 'room-match'; match: Omit<MatchDescriptor, 'localSlot'>; peerIds: string[] }
    /** To the host: the sender has left the match. */
    | { type: 'room-finished'; gameId: string };

/** The part of the direct connections a room needs. */
export type LanRoomMesh = Pick<LanMeshSession,
    'onSnapshotChange' | 'onAppMessage' | 'getSnapshot' | 'ensureLocalRoom' | 'isConnected' | 'getBufferedBytes' | 'sendAppMessage' |
    'broadcastAppMessage' | 'requestConnection'>;

export interface LanRoomSnapshot {
    mesh: LanMeshSnapshot;
    room?: RoomState;
    /** This computer in the room. */
    member?: RoomMember;
    isHost: boolean;
    canInvite: boolean;
    /** Why the host cannot start yet. */
    obstacles: StartObstacle[];
}

/**
 * A room without a server. The computer of the host runs the same rules as the server does and tells the
 * others the result; they send him their wishes. When he is gone, the next member goes on with the last
 * state everybody knows.
 */
export class LanRoomSession {
    readonly onSnapshotChange = new EventDispatcher<this, LanRoomSnapshot>();
    readonly onMatch = new EventDispatcher<this, OnlineMatch>();
    readonly onError = new EventDispatcher<this, OnlineErrorCode>();
    readonly map: RoomMap;

    private mesh: LanMeshSnapshot;
    private state?: RoomState;
    private hostId?: string;
    /** The host who knows about this computer. */
    private greetedHostId?: string;
    private ownFingerprint?: Fingerprint;
    private readonly fingerprints = new Map<string, Fingerprint>();
    /** Only the host has it. */
    private room?: Room;
    /** Lines between the guests, as they report them to the host. */
    private readonly lines = new Map<string, ReadonlySet<string>>();
    private readonly mapLines = new Map<string, MapLine>();
    private informed: ReadonlySet<string> = new Set();
    private matchLink?: LanMatchLink;
    private readonly connectTimer: ReturnType<typeof setInterval>;

    constructor(private readonly session: LanRoomMesh, library: MapLibrary, private readonly computeFingerprint: () => Fingerprint) {
        this.mesh = session.getSnapshot();
        this.map = new RoomMap(library, (message) => this.send(message));
        this.map.onChange.subscribe(() => this.dispatchSnapshot());
        session.onSnapshotChange.subscribe(this.handleMesh);
        session.onAppMessage.subscribe(this.handleAppMessage);
        this.connectTimer = setInterval(() => this.connectGuests(), CONNECT_AGAIN_MILLIS);
    }

    dispose(): void {
        clearInterval(this.connectTimer);
        this.session.onSnapshotChange.unsubscribe(this.handleMesh);
        this.session.onAppMessage.unsubscribe(this.handleAppMessage);
        this.forget();
    }

    getSnapshot(): LanRoomSnapshot {
        const { mesh, state } = this;
        return {
            mesh,
            room: state,
            member: state?.members.find((member) => member.id === mesh.self.id),
            isHost: this.room !== undefined,
            canInvite: state?.phase === 'lobby' && state.seats.some((seat) => seat.kind === 'open' || seat.spare),
            obstacles: state ? findStartObstacles(state, state.hostId) : [],
        };
    }

    startHosting(options: RoomOptions, choice: SeatChoice): void {
        this.mesh = this.session.ensureLocalRoom();
        const { id, name } = this.mesh.self;
        this.room = new Room(this.mesh.roomId!, name, this.describeSelf(), cleanRoomOptions(options));
        this.room.apply(id, { type: 'set-choice', seat: 0, choice });
        this.publish();
    }

    /** A wish of this player. The host decides, also when he is the one who wishes. */
    send(wish: ClientMessage): void {
        if (this.room) {
            this.carryOut(this.mesh.self.id, wish);
        }
        else if (this.hostId) {
            this.tell(this.hostId, { type: 'room-wish', wish });
        }
    }

    private get selfId(): string {
        return this.mesh.self.id;
    }

    private describeSelf(): RoomGuest {
        const { id, name } = this.mesh.self;
        return { id, name, fingerprint: this.ownFingerprint ??= this.computeFingerprint() };
    }

    private readonly handleMesh = (mesh: LanMeshSnapshot): void => {
        const before = this.mesh;
        this.mesh = mesh;
        if (!mesh.isInRoom) {
            this.forget();
        }
        else if (this.room) {
            this.watchGuests();
        }
        else if (this.state) {
            this.followHost();
            this.reportLines(before);
        }
        if (this.state && mesh.self.name !== before.self.name) {
            this.send({ type: 'rename', name: mesh.self.name });
        }
        this.dispatchSnapshot();
    };

    /** The order of the members decides who is next, so everybody comes to the same result. */
    private followHost(): void {
        const next = this.state!.members.find(({ id }) => id === this.selfId || this.session.isConnected(id));
        if (!next || next.id === this.hostId) {
            return;
        }
        this.hostId = next.id;
        if (next.id === this.selfId) {
            this.takeOver();
        }
        else {
            this.join();
            this.map.askAgain();
        }
    }

    private takeOver(): void {
        const guests = this.state!.members
            .filter(({ id }) => this.session.isConnected(id) && this.fingerprints.has(id))
            .map(({ id, name }): RoomGuest => ({ id, name, fingerprint: this.fingerprints.get(id)! }));
        this.room = Room.resume(this.state!, [this.describeSelf(), ...guests]);
        this.publish();
    }

    private join(): void {
        this.tell(this.hostId!, { type: 'room-join', protocol: PROTOCOL_VERSION, fingerprint: this.describeSelf().fingerprint });
        this.tell(this.hostId!, { type: 'room-lines', peerIds: connectedIds(this.mesh) });
    }

    private reportLines(before: LanMeshSnapshot): void {
        const peerIds = connectedIds(this.mesh);
        if (peerIds.join() !== connectedIds(before).join()) {
            this.tell(this.hostId!, { type: 'room-lines', peerIds });
        }
    }

    /** Guests whose line to the host is gone lose their seat; newcomers hear about the room. */
    private watchGuests(): void {
        const room = this.room!;
        const gone = room.memberIds.filter((id) => id !== this.selfId && !this.session.isConnected(id));
        gone.forEach((id) => {
            room.leave(id);
            this.lines.delete(id);
            this.mapLines.delete(id);
        });
        const connected = connectedIds(this.mesh);
        if (gone.length || connected.some((id) => !this.informed.has(id))) {
            this.endMatchWhenEmpty();
            this.publish();
        }
        this.informed = new Set(connected);
    }

    /** For a match everybody needs a line to everybody: when its leader is gone, the next one goes on. */
    private updateOnline(): void {
        const ids = this.room!.memberIds;
        ids.forEach((id) => {
            this.room!.setOnline(id, id === this.selfId || ids.every((other) => other === id || this.lines.get(id)?.has(other)));
        });
    }

    private connectGuests(): void {
        if (this.state?.phase !== 'lobby' || !this.room) {
            return;
        }
        const guests = this.room.memberIds.filter((id) => id !== this.selfId);
        guests.forEach((id, index) => guests.slice(index + 1).forEach((other) => {
            if (!this.lines.get(id)?.has(other)) {
                this.session.requestConnection(id, other);
            }
        }));
    }

    private publish(): void {
        this.updateOnline();
        const room = this.room!.describe();
        this.session.broadcastAppMessage({
            type: 'room', room, fingerprints: Object.fromEntries(this.fingerprints),
        } satisfies LanRoomMessage);
        this.adopt(room);
    }

    private adopt(room: RoomState): void {
        this.state = room;
        this.hostId = room.hostId;
        this.map.use(room.options);
        this.dispatchSnapshot();
    }

    private readonly handleAppMessage = ({ from, payload }: LanMeshAppMessage): void => {
        try {
            const message = asRecord(payload);
            if (this.room) {
                this.handleGuest(from.id, from.name, message);
            }
            else {
                this.handleHost(from.id, message);
            }
        }
        catch (error) {
            if (error instanceof RoomError) {
                this.tell(from.id, { type: 'room-refused', code: error.code });
            }
            else if (error instanceof ProtocolError) {
                console.error(`[LanRoomSession] Message of ${from.name} ignored`, error);
            }
            else {
                throw error;
            }
        }
    };

    private handleGuest(id: string, name: string, message: Record<string, unknown>): void {
        switch (message.type) {
            case 'room-join':
                this.admit(id, name, message);
                break;
            case 'room-lines':
                this.lines.set(id, new Set(asIdList(message.peerIds)));
                this.publish();
                break;
            case 'room-wish':
                this.carryOut(id, cleanClientMessage(message.wish));
                break;
            case 'room-finished':
                if (this.room!.memberIds.includes(id) && message.gameId === this.matchLink?.gameId) {
                    this.finish(id);
                }
                break;
        }
    }

    private admit(id: string, name: string, message: Record<string, unknown>): void {
        if (asInteger(message.protocol, 0, 0xffff, 'protocol') !== PROTOCOL_VERSION) {
            throw new RoomError('protocol');
        }
        const fingerprint = cleanFingerprint(message.fingerprint);
        if (!this.room!.memberIds.includes(id)) {
            this.room!.join({ id, name, fingerprint });
        }
        this.fingerprints.set(id, fingerprint);
        this.publish();
    }

    private handleHost(id: string, message: Record<string, unknown>): void {
        if (message.type === 'room') {
            this.handleRoom(id, message);
            return;
        }
        if (id !== this.hostId) {
            return;
        }
        switch (message.type) {
            case 'room-refused':
                this.onError.dispatch(this, ONLINE_ERROR_CODES.find((code) => code === message.code) ?? 'not-allowed');
                break;
            case 'room-map':
                this.map.receive(base64StringToUint8Array(asText(message.data, 64 * 1024, 'data')));
                break;
            case 'room-match':
                this.handleMatch(message);
                break;
        }
    }

    private handleRoom(id: string, message: Record<string, unknown>): void {
        const room = cleanRoomState(message.room);
        if (room.hostId !== id || (this.hostId && this.hostId !== id)) {
            return;
        }
        this.fingerprints.clear();
        Object.entries(asRecord(message.fingerprints)).forEach(([memberId, raw]) => this.fingerprints.set(memberId, cleanFingerprint(raw)));
        this.adopt(room);
        if (this.greetedHostId !== id || (room.phase === 'lobby' && !this.getSnapshot().member)) {
            this.greetedHostId = id;
            this.join();
        }
    }

    private carryOut(memberId: string, wish: ClientMessage): void {
        const room = this.room!;
        try {
            if (wish.type === 'map-status') {
                this.handleMapStatus(memberId, wish.digest, wish.present);
            }
            else if (wish.type === 'start') {
                this.start(memberId);
                return;
            }
            else {
                room.apply(memberId, wish);
            }
        }
        catch (error) {
            if (memberId !== this.selfId || !(error instanceof RoomError)) {
                throw error;
            }
            this.onError.dispatch(this, error.code);
        }
        this.publish();
    }

    private handleMapStatus(memberId: string, digest: string, present: boolean): void {
        this.room!.setHasMap(memberId, digest, present);
        if (present || memberId === this.selfId || digest !== this.room!.mapDigest || this.room!.gameOptions.mapOfficial) {
            return;
        }
        let line = this.mapLines.get(memberId);
        if (!line) {
            line = new LanMapLine(this.session, memberId);
            this.mapLines.set(memberId, line);
        }
        this.map.upload(digest, line).catch((error) => console.error('[LanRoomSession] Map not sent', error));
    }

    private start(memberId: string): void {
        const room = this.room!;
        room.requireHost(memberId);
        this.updateOnline();
        if (findStartObstacles(room.describe(), memberId).length) {
            throw new RoomError('cannot-start');
        }
        const { gameOpts, playerIds } = room.begin();
        const match = { gameId: createUuid(), timestamp: Date.now(), gameOpts, taunts: true };
        this.session.broadcastAppMessage({ type: 'room-match', match, peerIds: playerIds } satisfies LanRoomMessage);
        this.publish();
        this.enterMatch(match, playerIds);
    }

    private handleMatch(message: Record<string, unknown>): void {
        const peerIds = asIdList(message.peerIds);
        this.enterMatch(asRecord(message.match) as unknown as Omit<MatchDescriptor, 'localSlot'>, peerIds);
    }

    private enterMatch(match: Omit<MatchDescriptor, 'localSlot'>, peerIds: string[]): void {
        const descriptor = cleanMatchDescriptor({ ...match, localSlot: peerIds.indexOf(this.selfId) });
        const { gameId, gameOpts, localSlot } = descriptor;
        if (peerIds.length !== gameOpts.humanPlayers.length) {
            throw new ProtocolError('Not every player has a computer');
        }
        this.matchLink?.dispose();
        const link = this.matchLink = new LanMatchLink(this.session, { gameId, gameSpeed: gameOpts.gameSpeed, peerIds, localSlot });
        link.onClosed.subscribe(() => {
            if (this.room) {
                this.finish(this.selfId);
            }
            else if (this.hostId) {
                this.tell(this.hostId, { type: 'room-finished', gameId });
            }
        });
        this.onMatch.dispatch(this, { session: new MatchSession(descriptor, link), map: this.map.load() });
    }

    private finish(memberId: string): void {
        this.room!.stopPlaying(memberId);
        this.endMatchWhenEmpty();
        this.publish();
    }

    private endMatchWhenEmpty(): void {
        if (this.room!.isPlaying && !this.room!.describe().members.some((member) => member.playing)) {
            this.room!.end();
        }
    }

    private tell(peerId: string, message: LanRoomMessage): void {
        this.session.sendAppMessage(peerId, message);
    }

    private forget(): void {
        this.room = undefined;
        this.state = undefined;
        this.hostId = undefined;
        this.greetedHostId = undefined;
        this.fingerprints.clear();
        this.lines.clear();
        this.mapLines.clear();
        this.informed = new Set();
        this.map.use(undefined);
        this.matchLink?.dispose();
        this.matchLink = undefined;
    }

    private dispatchSnapshot(): void {
        this.onSnapshotChange.dispatch(this, this.getSnapshot());
    }
}

/** Carries a map to one guest. */
class LanMapLine implements MapLine {
    constructor(private readonly mesh: LanRoomMesh, private readonly peerId: string) { }

    get bufferedBytes(): number {
        return this.mesh.getBufferedBytes(this.peerId);
    }

    send(message: Uint8Array): void {
        this.mesh.sendAppMessage(this.peerId, { type: 'room-map', data: uint8ArrayToBase64String(message) } satisfies LanRoomMessage);
    }
}

function connectedIds(mesh: LanMeshSnapshot): string[] {
    return mesh.members.filter((member) => !member.isSelf && member.isConnected).map((member) => member.id);
}

function asIdList(raw: unknown): string[] {
    return asList(raw, 'peerIds').map((id) => asText(id, 64, 'id'));
}
