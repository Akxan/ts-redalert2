import { NO_TEAM_ID, OBS_COUNTRY_ID, OBS_TEAM_ID, RANDOM_COUNTRY_ID } from '@/game/gameopts/constants';
import type { AiDifficulty, GameOpts } from '@/game/gameopts/GameOpts';
import type { PregameController, PregameLobbyFormOptions } from '@/gui/screen/mainMenu/lobby/PregameController';
import { LobbyType, PlayerStatus, SlotOccupation, type SlotAction } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import { SlotType, type SlotInfo } from '@/network/gameopt/SlotInfo';
import { ProtocolError } from '@/network/online/ByteStream';
import { choiceOf, cleanRoomOptions, type RoomOptions, type SeatChoice } from '@/network/online/gameOptions';
import { isFighter, isObserverSeat, type ClientMessage, type RoomMember, type RoomState } from '@/network/online/protocol';

const FIRST_TEAM = 0;
const LAST_TEAM = 3;

export interface RoomFormOptions extends Pick<PregameLobbyFormOptions, 'messages' | 'channels' | 'chatHistory' | 'onSendMessage'> {
    strings: { get(key: string): string };
    room: RoomState;
    memberId: string;
    /** Takes the wishes of the player to whoever runs the room. */
    send(wish: ClientMessage): void;
    /** Only on a server: the direct mode asks for the name first, cannot do without its host, and has no way to close a line. */
    onRename?(): void;
    onKick?(member: RoomMember): void;
    onGiveHost?(member: RoomMember): void;
}

/** What a host has set up; nothing if his map is too big or has a name other computers cannot keep. */
export function readRoomOptions(pregame: PregameController): RoomOptions | undefined {
    try {
        return cleanRoomOptions(pregame.getGameOpts());
    }
    catch (error) {
        if (!(error instanceof ProtocolError)) {
            throw error;
        }
        return undefined;
    }
}

/** A room in the form the lobby of the game was written for. */
export function toPregameSnapshot(room: RoomState): { gameOpts: GameOpts; slotsInfo: SlotInfo[] } {
    const nameOf = (memberId: string | undefined) => room.members.find(({ id }) => id === memberId)?.name ?? '';
    return {
        gameOpts: {
            ...room.options,
            humanPlayers: room.seats
                .filter((seat) => seat.kind === 'player')
                .map((seat) => ({ name: nameOf(seat.memberId), ...choiceOf(seat) })),
            aiPlayers: room.seats.map((seat) => seat.kind === 'ai' ? { difficulty: seat.difficulty!, ...choiceOf(seat) } : undefined),
        },
        slotsInfo: room.seats.map((seat): SlotInfo => {
            switch (seat.kind) {
                case 'player':
                    return { type: SlotType.Player, name: nameOf(seat.memberId) };
                case 'ai':
                    return { type: SlotType.Ai, difficulty: seat.difficulty };
                case 'open':
                    return { type: SlotType.Open };
                case 'closed':
                    return { type: SlotType.Closed };
            }
        }),
    };
}

/**
 * Properties of the LobbyForm for a room: it shows the state of the room, and every change is only a wish.
 * During a match there is nothing to change.
 */
export function createRoomFormProps(pregame: PregameController, options: RoomFormOptions): any {
    const { strings, room, memberId, send, onRename, onKick, onGiveHost, ...chat } = options;
    const isLobby = room.phase === 'lobby';
    const choose = (seat: number, change: Partial<SeatChoice>) => {
        const choice = { ...choiceOf(room.seats[seat]), ...change };
        if (room.seats[seat].memberId === memberId && !isObserverSeat(choice)) {
            pregame.savePlayerLook(choice.countryId, choice.colorId);
        }
        send({ type: 'set-choice', seat, choice });
    };

    pregame.hydrate(toPregameSnapshot(room));
    const props = pregame.createLobbyFormProps({
        ...chat,
        lobbyType: isLobby && room.hostId === memberId ? LobbyType.MultiplayerHost : LobbyType.MultiplayerGuest,
        activeSlotIndex: isLobby ? room.seats.findIndex((seat) => seat.memberId === memberId) : -1,
        localUsername: room.members.find(({ id }) => id === memberId)?.name,
        onStateChange: () => send({ type: 'set-options', options: cleanRoomOptions(pregame.getGameOpts()) }),
        decoratePlayerSlot: (slot, _info, index) => {
            const member = room.members.find(({ id }) => id === room.seats[index].memberId);
            slot.status = member?.id === room.hostId ? PlayerStatus.Host : member?.ready ? PlayerStatus.Ready : PlayerStatus.NotReady;
            slot.ping = member?.delayMillis;
        },
    });
    return {
        ...props,
        // An opponent a player added himself is not on the other computers.
        availableAiNames: new Map([...props.availableAiNames].filter(([key]) => !key.startsWith('Custom'))),
        onCountrySelect: (country: string, seat: number) => choose(seat, { countryId: pregame.getCountryIdByName(country) }),
        onColorSelect: (color: string, seat: number) => choose(seat, { colorId: pregame.getColorIdByName(color) }),
        onStartPosSelect: (startPos: number, seat: number) => choose(seat, { startPos }),
        onTeamSelect: (teamId: number, seat: number) => choose(seat, teamId === OBS_TEAM_ID
            ? { countryId: OBS_COUNTRY_ID }
            : { teamId, ...(isObserverSeat(room.seats[seat]) && { countryId: RANDOM_COUNTRY_ID }) }),
        onSlotChange: (occupation: SlotOccupation, seat: number, difficulty?: AiDifficulty) => send({
            type: 'set-seat-kind',
            seat,
            kind: occupation === SlotOccupation.Closed ? 'closed' : difficulty === undefined ? 'open' : 'ai',
            difficulty,
        }),
        getSlotActions: (seat: number) => isLobby ? getSeatActions(options, seat) : [],
    };
}

function getSeatActions({ strings, room, memberId, send, onRename, onKick, onGiveHost }: RoomFormOptions, index: number): SlotAction[] {
    const seat = room.seats[index];
    const member = room.members.find(({ id }) => id === seat.memberId);
    const actions: SlotAction[] = [];
    if (seat.kind === 'open') {
        actions.push({ label: strings.get('TS:RoomTakeSeat'), run: () => send({ type: 'take-seat', seat: index }) });
    }
    if (onRename && member?.id === memberId) {
        actions.push({ label: strings.get('TS:RoomRename'), run: onRename });
    }
    if (member && member.id !== memberId && room.hostId === memberId) {
        if (onGiveHost && member.online && member.hasMap) {
            actions.push({ label: strings.get('TS:RoomGiveHost'), run: () => onGiveHost(member) });
        }
        if (onKick) {
            actions.push({ label: strings.get('TS:RoomKick'), run: () => onKick(member) });
        }
    }
    return actions;
}

/** Where teams are a must, the players begin in the first one and the computer in the last. */
export function findMissingTeam(room: RoomState, memberId: string): ClientMessage | undefined {
    const isHost = room.hostId === memberId;
    const index = room.seats.findIndex((seat) => isFighter(seat) && seat.teamId === NO_TEAM_ID &&
        (seat.memberId === memberId || (isHost && (seat.kind === 'ai' || room.options.hostTeams))));
    if (index < 0 || room.phase === 'match' || (room.options.hostTeams && !isHost)) {
        return undefined;
    }
    const seat = room.seats[index];
    return { type: 'set-choice', seat: index, choice: { ...choiceOf(seat), teamId: seat.kind === 'ai' ? LAST_TEAM : FIRST_TEAM } };
}
