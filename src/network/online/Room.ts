import { NO_TEAM_ID, OBS_COUNTRY_ID, RANDOM_COLOR_ID, RANDOM_COUNTRY_ID, RANDOM_START_POS } from '@/game/gameopts/constants';
import type { AiDifficulty, GameOpts } from '@/game/gameopts/GameOpts';
import { choiceOf, DEFAULT_CHOICE, uniqueName, type RoomOptions, type SeatChoice } from './gameOptions';
import { MAX_PLAYERS } from './matchMessages';
import {
    compareFingerprints, isFighter, isObserverSeat, MAX_ROOM_MEMBERS, type ClientMessage, type Fingerprint, type OnlineErrorCode,
    type RoomMember, type RoomSeat, type RoomState,
} from './protocol';

export interface RoomGuest {
    id: string;
    name: string;
    fingerprint: Fingerprint;
}

interface Member extends RoomGuest {
    ready: boolean;
    online: boolean;
    playing: boolean;
    hasMap?: boolean;
}

/** A request the rules of the room do not allow. The room stays as it was. */
export class RoomError extends Error {
    constructor(readonly code: OnlineErrorCode) {
        super(code);
        this.name = 'RoomError';
    }
}

/**
 * The state of one room and who may change what. Knows nothing about lines or time, so the server and the
 * host of the direct mode use it alike. The first member is the host; when he leaves, the next one takes
 * his place.
 */
export class Room {
    private readonly members: Member[] = [];
    private readonly seats: RoomSeat[];
    private options: RoomOptions;
    private phase: RoomState['phase'] = 'lobby';

    constructor(readonly id: string, private readonly title: string, host: RoomGuest, options: RoomOptions) {
        this.options = options;
        this.seats = Array.from({ length: MAX_PLAYERS }, (): RoomSeat => ({ kind: 'open', spare: false, ...DEFAULT_CHOICE }));
        this.join(host);
        this.members[0].hasMap = true;
    }

    /** Goes on with the room of a host who is gone. The guests are those still there, the new host first. */
    static resume(state: RoomState, guests: readonly RoomGuest[]): Room {
        const room = new Room(state.id, state.title, guests[0], state.options);
        guests.slice(1).forEach((guest) => room.members.push({ ...guest, ready: false, online: true, playing: false }));
        room.members.forEach((member) => {
            const known = state.members.find(({ id }) => id === member.id);
            member.name = known?.name ?? member.name;
            member.playing = known?.playing ?? false;
            member.hasMap = known?.hasMap;
        });
        state.seats.forEach((seat, index) => {
            Object.assign(room.seats[index], seat);
            if (seat.kind === 'player' && !room.members.some(({ id }) => id === seat.memberId)) {
                clearSeat(room.seats[index], 'open');
            }
        });
        room.phase = room.members.some(({ playing }) => playing) ? 'match' : 'lobby';
        room.fitSeatsToMap();
        return room;
    }

    get hostId(): string {
        return this.members[0]?.id;
    }

    get memberIds(): string[] {
        return this.members.map((member) => member.id);
    }

    get mapDigest(): string {
        return this.options.mapDigest;
    }

    get gameOptions(): Readonly<RoomOptions> {
        return this.options;
    }

    get isPlaying(): boolean {
        return this.phase === 'match';
    }

    describe(): RoomState {
        const host = this.members[0];
        return {
            id: this.id,
            title: this.title,
            hostId: host.id,
            phase: this.phase,
            options: { ...this.options },
            seats: this.seats.map((seat) => ({ ...seat })),
            members: this.members.map((member): RoomMember => ({
                id: member.id,
                name: member.name,
                ready: member === host || member.ready,
                online: member.online,
                playing: member.playing,
                hasMap: member.hasMap,
                differences: compareFingerprints(host.fingerprint, member.fingerprint),
            })),
        };
    }

    /** Carries out a wish that concerns nothing but the room; the others are up to whoever runs it. */
    apply(memberId: string, message: ClientMessage): void {
        switch (message.type) {
            case 'rename':
                this.rename(memberId, message.name);
                break;
            case 'set-options':
                this.setOptions(memberId, message.options);
                break;
            case 'set-seat-kind':
                this.setSeatKind(memberId, message.seat, message.kind, message.difficulty);
                break;
            case 'set-choice':
                this.setChoice(memberId, message.seat, message.choice);
                break;
            case 'take-seat':
                this.takeSeat(memberId, message.seat);
                break;
            case 'ready':
                this.setReady(memberId, message.ready);
                break;
            default:
                throw new RoomError('not-allowed');
        }
    }

    join(guest: RoomGuest): void {
        if (this.members.length >= MAX_ROOM_MEMBERS) {
            throw new RoomError('room-full');
        }
        if (this.isPlaying) {
            throw new RoomError('room-playing');
        }
        const seat = this.seats.find((candidate) => candidate.kind === 'open') ?? this.seats.find((candidate) => candidate.spare);
        if (!seat) {
            throw new RoomError('room-full');
        }
        const { id, fingerprint } = guest;
        const name = uniqueName(guest.name, this.members.map((member) => member.name), 'Commander');
        this.members.push({ id, name, fingerprint, ready: false, online: true, playing: false });
        this.occupy(seat, id);
        this.fitSeatsToMap();
    }

    /** Returns false when nobody is left. */
    leave(memberId: string): boolean {
        const index = this.members.findIndex((member) => member.id === memberId);
        if (index >= 0) {
            this.members.splice(index, 1);
            const seat = this.findSeat(memberId);
            if (seat) {
                clearSeat(seat, 'open');
            }
            this.fitSeatsToMap();
        }
        return this.members.length > 0;
    }

    /** The old host stays as a guest. The new one has to be there and to have the map, which he passes on from now on. */
    giveHost(memberId: string, heirId: string): void {
        this.requireHost(memberId);
        const heir = this.getMember(heirId);
        if (!heir.online || !heir.hasMap) {
            throw new RoomError('not-allowed');
        }
        this.members[0].ready = false;
        this.members.splice(this.members.indexOf(heir), 1);
        this.members.unshift(heir);
    }

    private rename(memberId: string, name: string): void {
        this.requireLobby();
        const member = this.getMember(memberId);
        const others = this.members.filter((other) => other !== member).map((other) => other.name);
        member.name = uniqueName(name, others, member.name);
    }

    getName(memberId: string): string {
        return this.getMember(memberId).name;
    }

    setOnline(memberId: string, online: boolean): void {
        this.getMember(memberId).online = online;
    }

    /** After a reload of the page a member may come back with other files or another version. */
    setFingerprint(memberId: string, fingerprint: Fingerprint): void {
        const member = this.getMember(memberId);
        if (compareFingerprints(member.fingerprint, fingerprint).length) {
            member.fingerprint = fingerprint;
            member.ready = false;
        }
    }

    /** The host changed the rules or the map, so everybody has to agree again. */
    private setOptions(memberId: string, options: RoomOptions): void {
        this.requireHost(memberId);
        const isNewMap = options.mapDigest !== this.options.mapDigest;
        if (options.gameMode !== this.options.gameMode) {
            this.seats.forEach((seat) => seat.teamId = NO_TEAM_ID);
        }
        this.options = options;
        this.members.forEach((member, index) => {
            member.ready = false;
            if (isNewMap) {
                member.hasMap = index === 0 ? true : undefined;
            }
        });
        this.fitSeatsToMap();
    }

    private setSeatKind(memberId: string, index: number, kind: 'open' | 'closed' | 'ai', difficulty?: AiDifficulty): void {
        this.requireHost(memberId);
        const seat = this.seats[index];
        if (seat.kind === 'player') {
            throw new RoomError('not-allowed');
        }
        if (kind === 'ai') {
            if (seat.kind !== 'ai' && this.countFighters() >= this.options.maxSlots) {
                throw new RoomError('room-full');
            }
            Object.assign(seat, { kind, difficulty, spare: false });
        }
        else {
            clearSeat(seat, kind);
        }
        this.fitSeatsToMap();
    }

    /** A colour or place already taken becomes random. */
    private setChoice(memberId: string, index: number, wanted: SeatChoice): void {
        this.requireLobby();
        const seat = this.seats[index];
        const choice = this.permit(memberId, seat, wanted);
        if (isObserverSeat(seat) && !isObserverSeat(choice) && !this.hasFreePlace()) {
            throw new RoomError('room-full');
        }
        Object.assign(seat, this.withoutTaken(choice, seat));
        this.fitSeatsToMap();
        if (seat.kind === 'player') {
            this.getMember(seat.memberId!).ready = false;
        }
    }

    /**
     * What a member may change of a seat. Everybody chooses for himself and the host for the computer;
     * places and teams of all are up to the host if he wants it so.
     */
    private permit(memberId: string, seat: RoomSeat, wanted: SeatChoice): SeatChoice {
        const isHost = memberId === this.hostId;
        const isOwn = seat.kind === 'player' && seat.memberId === memberId;
        const { hostTeams } = this.options;
        if ((isOwn && (isHost || !hostTeams)) || (seat.kind === 'ai' && isHost && !isObserverSeat(wanted))) {
            return wanted;
        }
        if (isOwn) {
            return { ...wanted, startPos: seat.startPos, teamId: seat.teamId };
        }
        if (seat.kind === 'player' && isHost && hostTeams) {
            return { ...choiceOf(seat), startPos: wanted.startPos, teamId: wanted.teamId };
        }
        throw new RoomError('not-allowed');
    }

    private takeSeat(memberId: string, index: number): void {
        this.requireLobby();
        const from = this.findSeat(memberId);
        const to = this.seats[index];
        if (!from || to.kind !== 'open') {
            throw new RoomError('not-allowed');
        }
        Object.assign(to, { ...from });
        clearSeat(from, 'open');
        this.fitSeatsToMap();
    }

    private setReady(memberId: string, ready: boolean): void {
        this.requireLobby();
        this.getMember(memberId).ready = ready;
    }

    setHasMap(memberId: string, digest: string, hasMap: boolean): void {
        if (digest === this.options.mapDigest) {
            this.getMember(memberId).hasMap = hasMap;
        }
    }

    requireHost(memberId: string): void {
        this.requireLobby();
        if (memberId !== this.hostId) {
            throw new RoomError('not-allowed');
        }
    }

    /** Fixes who plays on which seat. Returns the options of the match and its human players in seat order. */
    begin(): { gameOpts: GameOpts; playerIds: string[] } {
        const playerSeats = this.seats.filter((seat) => seat.kind === 'player');
        const playerIds = playerSeats.map((seat) => seat.memberId!);
        const gameOpts: GameOpts = {
            ...this.options,
            humanPlayers: playerSeats.map((seat) => ({ name: this.getName(seat.memberId!), ...choiceOf(seat) })),
            aiPlayers: this.seats.map((seat) => seat.kind === 'ai' ? { difficulty: seat.difficulty!, ...choiceOf(seat) } : undefined),
        };
        this.phase = 'match';
        this.members.forEach((member) => {
            member.playing = playerIds.includes(member.id);
            member.ready = false;
        });
        return { gameOpts, playerIds };
    }

    stopPlaying(memberId: string): void {
        const member = this.members.find((candidate) => candidate.id === memberId);
        if (member) {
            member.playing = false;
        }
    }

    end(): void {
        this.phase = 'lobby';
        this.members.forEach((member) => member.playing = false);
    }

    private getMember(memberId: string): Member {
        const member = this.members.find((candidate) => candidate.id === memberId);
        if (!member) {
            throw new RoomError('not-allowed');
        }
        return member;
    }

    private requireLobby(): void {
        if (this.isPlaying) {
            throw new RoomError('room-playing');
        }
    }

    private findSeat(memberId: string): RoomSeat | undefined {
        return this.seats.find((seat) => seat.memberId === memberId);
    }

    private countFighters(): number {
        return this.seats.filter(isFighter).length;
    }

    /** A seat the host has closed keeps its place on the map. */
    private hasFreePlace(): boolean {
        const closed = this.seats.filter((seat) => seat.kind === 'closed' && !seat.spare).length;
        return this.seats.some((seat) => seat.kind === 'open') || this.countFighters() + closed < this.options.maxSlots;
    }

    private occupy(seat: RoomSeat, memberId: string): void {
        const countryId = seat.spare ? OBS_COUNTRY_ID : DEFAULT_CHOICE.countryId;
        Object.assign(seat, { ...DEFAULT_CHOICE, kind: 'player', spare: false, memberId, countryId });
    }

    /**
     * A map has places for a number of fighters; spectators need none. Surplus opponents of the computer go,
     * surplus players watch, open seats are closed and come back with a bigger map.
     */
    private fitSeatsToMap(): void {
        const { maxSlots } = this.options;
        for (let index = this.seats.length - 1; index >= 0 && this.countFighters() > maxSlots; index--) {
            if (this.seats[index].kind === 'ai') {
                clearSeat(this.seats[index], 'open');
            }
        }
        for (let index = this.seats.length - 1; index >= 0 && this.countFighters() > maxSlots; index--) {
            if (isFighter(this.seats[index])) {
                Object.assign(this.seats[index], { ...DEFAULT_CHOICE, countryId: OBS_COUNTRY_ID });
            }
        }
        let places = maxSlots - this.countFighters();
        this.seats.forEach((seat) => {
            if (seat.kind === 'open' || seat.spare) {
                seat.spare = places-- <= 0;
                seat.kind = seat.spare ? 'closed' : 'open';
            }
            else if (seat.kind === 'closed') {
                places--;
            }
            if (seat.startPos >= maxSlots) {
                seat.startPos = RANDOM_START_POS;
            }
        });
    }

    private withoutTaken(choice: SeatChoice, own: RoomSeat): SeatChoice {
        const others = this.seats.filter((seat) => seat !== own && isFighter(seat));
        const isTaken = (key: 'colorId' | 'startPos') => others.some((seat) => seat[key] === choice[key]);
        return {
            ...choice,
            colorId: isTaken('colorId') ? RANDOM_COLOR_ID : choice.colorId,
            startPos: isTaken('startPos') || choice.startPos >= this.options.maxSlots ? RANDOM_START_POS : choice.startPos,
        };
    }
}

function clearSeat(seat: RoomSeat, kind: 'open' | 'closed'): void {
    Object.assign(seat, {
        kind, spare: false, memberId: undefined, difficulty: undefined, countryId: RANDOM_COUNTRY_ID, colorId: RANDOM_COLOR_ID,
        startPos: RANDOM_START_POS, teamId: NO_TEAM_ID,
    });
}

