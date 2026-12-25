import { randomUUID } from 'node:crypto';
import { isMapChunk } from '@/network/online/MapTransfer';
import { MatchOverReason } from '@/network/online/matchMessages';
import type { RoomOptions } from '@/network/online/gameOptions';
import {
    compareFingerprints, findStartObstacles, type ClientMessage, type Fingerprint, type RoomLeftReason, type RoomState, type RoomSummary,
    type ServerMessage,
} from '@/network/online/protocol';
import { RateLimit } from '@/network/online/RateLimit';
import { Room, RoomError } from '@/network/online/Room';
import type { Log } from './Log';
import { MapStore } from './MapStore';
import { MatchHost } from './MatchHost';
import type { PasswordGuard } from './PasswordGuard';
import type { Session } from './Session';
import type { Settings } from './Settings';

/** Changes that come in one burst go out together. */
const BROADCAST_MILLIS = 50;
/** How often the progress of a map is reported. */
const PROGRESS_MILLIS = 500;
/** A broken line in the lobby: long enough for a reload of the page. */
const LOBBY_AWAY_MILLIS = 60000;

export interface RoomHostEvents {
    /** Something that shows in the list of rooms is different. */
    changed(): void;
    empty(room: RoomHost): void;
}

/** One room on the server: its rules live in Room, here are the people, the map and the match. */
export class RoomHost {
    private readonly room: Room;
    private readonly sessions = new Map<string, Session>();
    private readonly banned = new Set<string>();
    private readonly chatLimits = new WeakMap<Session, RateLimit>();
    private map: MapStore;
    /** The member who sends the map to this server. */
    private mapSender?: Session;
    private match?: MatchHost;
    /** What the players had when the match began; whoever comes back with something else cannot go on. */
    private readonly matchFingerprints = new Map<string, Fingerprint>();
    private broadcastTimer?: NodeJS.Timeout;
    private broadcastAt = Infinity;
    private reportedDelays = '';

    constructor(
        readonly id: string, title: string, private readonly guard: PasswordGuard, host: Session, options: RoomOptions,
        private readonly settings: Settings, private readonly log: Log, private readonly events: RoomHostEvents,
    ) {
        this.room = new Room(id, title || host.name, host, options);
        this.map = new MapStore(options.mapDigest, options.mapSizeBytes);
        this.admit(host);
    }

    get hasMatch(): boolean {
        return this.match !== undefined;
    }

    get isMatchRunning(): boolean {
        return this.match?.isRunning ?? false;
    }

    get playerCount(): number {
        return this.sessions.size;
    }

    describe(): RoomSummary {
        const { id, title, seats, options, phase, members } = this.room.describe();
        const delays = [...this.sessions.values()].flatMap(({ delayMillis }) => delayMillis ?? []);
        return {
            id, title, phase, hostName: members[0].name, mapName: options.mapName, mapTitle: options.mapTitle, players: members.length,
            seats: members.length + seats.filter((seat) => seat.kind === 'open').length,
            locked: this.guard.isLocked, delayMillis: delays.length ? Math.max(...delays) : undefined, zombies: options.zombies,
        };
    }

    join(session: Session, password: string): void {
        if (this.banned.has(session.id)) {
            throw new RoomError('kicked');
        }
        if (!this.guard.admits(password, session.address)) {
            throw new RoomError('room-password');
        }
        this.room.join(session);
        this.admit(session);
    }

    leave(session: Session, reason: RoomLeftReason): void {
        this.match?.leave(session);
        this.breakMapLine(session);
        this.sessions.delete(session.id);
        session.room = undefined;
        session.roomLoss = session.isOnline ? undefined : reason;
        session.send({ type: 'room-left', reason });
        if (!this.room.leave(session.id)) {
            this.match?.stop();
            clearTimeout(this.broadcastTimer);
            this.events.empty(this);
            return;
        }
        this.changed();
    }

    /** The line of a member broke or is back. */
    setOnline(session: Session): void {
        this.room.setOnline(session.id, session.isOnline);
        this.breakMapLine(session);
        if (!session.isOnline) {
            this.match?.disconnect(session);
        }
        else {
            this.welcomeBack(session);
        }
        this.changed();
    }

    handle(session: Session, message: ClientMessage): void {
        switch (message.type) {
            case 'leave-room':
                this.leave(session, 'left');
                return;
            case 'set-options':
                this.setOptions(session, message);
                break;
            case 'kick':
                this.kick(session, message.memberId);
                break;
            case 'give-host':
                this.room.giveHost(session.id, message.memberId);
                break;
            case 'map-status':
                this.handleMapStatus(session, message.digest, message.present);
                break;
            case 'chat':
                this.passOnChat(session, message.text);
                return;
            case 'start':
                this.start(session);
                break;
            default:
                this.room.apply(session.id, message);
        }
        this.changed();
    }

    handleBytes(session: Session, bytes: Uint8Array): void {
        if (!isMapChunk(bytes)) {
            this.match?.receive(session, bytes);
            return;
        }
        if (session === this.mapSender) {
            this.map.receive(bytes);
            this.broadcastWithin(PROGRESS_MILLIS);
        }
    }

    /** The line of a member has room again. */
    drain(session: Session): void {
        if (this.map.percentOf(session) !== undefined) {
            this.map.pump(session);
            this.broadcastWithin(PROGRESS_MILLIS);
        }
        this.match?.flush(session);
    }

    /** What has to be looked at from time to time. */
    sweep(now: number): void {
        this.guard.forgetOld(now);
        this.removeAbsent(now);
        this.reportDelays();
    }

    /** Members who stay away give up their place. In a match the match decides that. */
    private removeAbsent(now: number): void {
        for (const session of [...this.sessions.values()]) {
            const isPlaying = this.room.describe().members.find((member) => member.id === session.id)?.playing;
            if (!isPlaying && session.awaySince !== undefined && now - session.awaySince > LOBBY_AWAY_MILLIS) {
                this.leave(session, 'timeout');
            }
        }
    }

    stop(): void {
        clearTimeout(this.broadcastTimer);
        this.match?.stop();
    }

    /** During a match every computer measures its own line. */
    private reportDelays(): void {
        const delays = [...this.sessions.values()].map(({ delayMillis }) => delayMillis).join();
        if (delays !== this.reportedDelays && !this.match) {
            this.reportedDelays = delays;
            this.changed();
        }
    }

    private admit(session: Session): void {
        this.sessions.set(session.id, session);
        session.room = this;
        this.changed();
    }

    private welcomeBack(session: Session): void {
        this.room.setFingerprint(session.id, session.fingerprint);
        session.send({ type: 'room', room: this.describeRoom() });
        const before = this.matchFingerprints.get(session.id);
        if (this.match && before && compareFingerprints(before, session.fingerprint).length) {
            this.match.remove(session, MatchOverReason.FilesDiffer);
            return;
        }
        this.match?.connect(session);
    }

    private setOptions(session: Session, message: Extract<ClientMessage, { type: 'set-options' }>): void {
        const before = this.room.mapDigest;
        this.room.apply(session.id, message);
        if (this.room.mapDigest !== before) {
            this.map = new MapStore(this.room.mapDigest, message.options.mapSizeBytes);
            this.mapSender = undefined;
        }
    }

    private kick(session: Session, memberId: string): void {
        this.room.requireHost(session.id);
        const target = this.sessions.get(memberId);
        if (!target || target === session) {
            throw new RoomError('not-allowed');
        }
        this.banned.add(memberId);
        this.leave(target, 'kicked');
    }

    private handleMapStatus(session: Session, digest: string, present: boolean): void {
        this.room.setHasMap(session.id, digest, present);
        if (!present && digest === this.room.mapDigest && !this.room.gameOptions.mapOfficial) {
            this.map.request(session);
        }
    }

    /** Whoever comes back asks for the map again, and is asked for it again. */
    private breakMapLine(session: Session): void {
        this.map.forget(session);
        if (session === this.mapSender) {
            this.mapSender = undefined;
            this.map.interrupt();
        }
    }

    /** Usually the host has the map; if he left before it was here, another member may have it in his own folders. */
    private findMapSender(): void {
        const owner = this.room.describe().members.find((member) => member.online && member.hasMap);
        if (owner) {
            this.mapSender = this.sessions.get(owner.id)!;
            this.map.expect();
            this.mapSender.send({ type: 'send-map', digest: this.map.digest });
        }
    }

    private passOnChat(session: Session, text: string): void {
        let limit = this.chatLimits.get(session);
        if (!limit) {
            this.chatLimits.set(session, limit = new RateLimit(8, 1));
        }
        if (text && limit.take(1, Date.now())) {
            this.broadcast({ type: 'chat', fromId: session.id, name: this.room.getName(session.id), text });
        }
    }

    private start(session: Session): void {
        this.room.requireHost(session.id);
        if (findStartObstacles(this.room.describe(), session.id).length) {
            throw new RoomError('cannot-start');
        }
        const { gameOpts, playerIds } = this.room.begin();
        this.matchFingerprints.clear();
        playerIds.forEach((id) => this.matchFingerprints.set(id, this.sessions.get(id)!.fingerprint));
        const match = new MatchHost({ gameId: randomUUID(), timestamp: Date.now(), gameOpts }, playerIds, this.id, this.settings, this.log, {
            playerGone: (id) => {
                this.room.stopPlaying(id);
                this.changed();
            },
            ended: () => {
                this.match = undefined;
                this.room.end();
                this.changed();
            },
        });
        this.match = match;
        this.sessions.forEach((member) => match.connect(member));
    }

    private changed(): void {
        if (this.map.isWanted && !this.mapSender) {
            this.findMapSender();
        }
        this.events.changed();
        this.broadcastWithin(BROADCAST_MILLIS);
    }

    /** Whatever changes until then goes out with it. */
    private broadcastWithin(millis: number): void {
        const at = Date.now() + millis;
        if (at >= this.broadcastAt) {
            return;
        }
        clearTimeout(this.broadcastTimer);
        this.broadcastAt = at;
        this.broadcastTimer = setTimeout(() => {
            this.broadcastAt = Infinity;
            this.broadcast({ type: 'room', room: this.describeRoom() });
        }, millis);
    }

    private describeRoom(): RoomState {
        const room = this.room.describe();
        room.locked = this.guard.isLocked;
        room.members.forEach((member) => {
            const session = this.sessions.get(member.id)!;
            member.delayMillis = session.delayMillis;
            member.mapPercent = this.map.percentOf(session);
        });
        return room;
    }

    private broadcast(message: ServerMessage): void {
        this.sessions.forEach((session) => session.send(message));
    }
}
