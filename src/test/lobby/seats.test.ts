import { describe, expect, test } from 'bun:test';
import { AiDifficulty } from '@/game/gameopts/GameOpts';
import { NO_TEAM_ID, OBS_COUNTRY_NAME, OBS_TEAM_ID, RANDOM_COLOR_NAME, RANDOM_COUNTRY_NAME, RANDOM_START_POS } from '@/game/gameopts/constants';
import { accessTo, colorOptions, countryOptions, seatChoice, startOptions, take, teamOf, teamOptions } from '@/gui/screen/mainMenu/lobby/component/seats';
import { LobbyType, PlayerStatus, SlotOccupation } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import { COUNTRIES, gameModes, openLobby } from './smallLobby';
const RED = '#f01010', BLUE = '#2060d0';
describe('colour and start place', () => {
    test('somebody who takes what a computer has changes with it', async () => {
        const { form } = await openLobby();
        take(form(), 0, 'color', RED);
        take(form(), 1, 'color', BLUE);
        expect(take(form(), 0, 'color', BLUE)).toBe(true);
        expect(form().playerSlots.slice(0, 2).map((slot) => slot!.color)).toEqual([BLUE, RED]);
        take(form(), 1, 'startPos', 4);
        // He had none himself: the other one gets one by lot.
        expect(take(form(), 0, 'startPos', 4)).toBe(true);
        expect(form().playerSlots.slice(0, 2).map((slot) => slot!.startPos)).toEqual([4, RANDOM_START_POS]);
    });
    test('nobody ever has the same one as somebody else, not even for a moment', async () => {
        const { form } = await openLobby(), steps: string[][] = [];
        take(form(), 0, 'color', RED);
        take(form(), 1, 'color', BLUE);
        const own = form(), put = own.onColorSelect;
        take({ ...own, onColorSelect: (color, seat) => {
                put(color, seat);
                steps.push(form().playerSlots.slice(0, 2).map((slot) => slot!.color));
            } }, 0, 'color', BLUE);
        expect(steps).toEqual([[RED, RANDOM_COLOR_NAME], [BLUE, RANDOM_COLOR_NAME], [BLUE, RED]]);
    });
    test('lists show who has it, and that one can have it all the same', async () => {
        const { form } = await openLobby();
        take(form(), 1, 'color', BLUE);
        take(form(), 1, 'startPos', 2);
        const blue = colorOptions(form(), 0).find(({ value }) => value === BLUE)!, third = startOptions(form(), 0)[3];
        expect(blue).toMatchObject({ taken: true, hint: 'TS:LobbySwap|GUI:AIMedium' });
        expect(blue.disabled).toBeUndefined();
        expect(third).toMatchObject({ value: 2, text: '3', taken: true });
        expect(colorOptions(form(), 1).find(({ value }) => value === BLUE)!.taken).toBeUndefined();
        expect(startOptions(form(), 0)).toHaveLength(9);
    });
    test('what another person of a room has cannot be taken away from him', async () => {
        const { form } = await openLobby(8, { lobbyType: LobbyType.MultiplayerGuest });
        take({ ...form(), lobbyType: LobbyType.Singleplayer }, 1, 'color', BLUE);
        expect(take(form(), 0, 'color', BLUE)).toBe(false);
        expect(form().playerSlots[0]!.color).toBe(RANDOM_COLOR_NAME);
        expect(colorOptions(form(), 0).find(({ value }) => value === BLUE)).toMatchObject({ taken: true, disabled: true, why: 'TS:LobbyTaken|GUI:AIMedium' });
    });
});
describe('who may change what', () => {
    test('alone everything, but there is nothing to change where nobody sits', async () => {
        const { form } = await openLobby();
        expect([0, 1].map((seat) => accessTo(form(), seat, 'country'))).toEqual([{}, {}]);
        expect(accessTo(form(), 2, 'country')).toBeUndefined();
    });
    test('a guest only his own row, and not once he is ready', async () => {
        const { form } = await openLobby(8, { lobbyType: LobbyType.MultiplayerGuest, decoratePlayerSlot: (slot) => (slot.status = PlayerStatus.Ready) });
        expect(accessTo(form(), 1, 'color')).toBeUndefined();
        expect(accessTo(form(), 0, 'color')).toEqual({ disabled: true, why: 'TS:LobbyUnreadyFirst' });
        expect(seatChoice(form(), 1)).toBeUndefined();
    });
    test('teams and places belong to the host if he wants that, for everybody', async () => {
        const { form } = await openLobby(8, { lobbyType: LobbyType.MultiplayerGuest }), guest = { ...form(), hostTeams: true };
        expect(accessTo(guest, 0, 'team')).toEqual({ disabled: true, why: 'TS:LobbyHostPicks' });
        expect(accessTo(guest, 0, 'country')).toEqual({});
        expect(accessTo({ ...guest, lobbyType: LobbyType.MultiplayerHost, activeSlotIndex: 1 }, 0, 'startPos')).toEqual({});
        expect(accessTo({ ...guest, lobbyType: LobbyType.MultiplayerHost, activeSlotIndex: 1 }, 0, 'color')).toBeUndefined();
    });
    test('without teams the column says so', async () => {
        const { form, pregame } = await openLobby();
        pregame.getGameOpts().gameMode = 2;
        expect(gameModes.getById(2).mpDialogSettings.alliesAllowed).toBe(false);
        expect(accessTo(form(), 0, 'team')).toEqual({ disabled: true, why: 'TS:LobbyNoTeams' });
        expect(teamOf(form(), { ...form().playerSlots[0]!, team: 2 })).toBe(NO_TEAM_ID);
    });
});
describe('watching', () => {
    test('is the last country, and only the player himself can do it', async () => {
        const { form } = await openLobby();
        expect(countryOptions(form(), 0).map(({ value }) => value)).toEqual([RANDOM_COUNTRY_NAME, ...COUNTRIES, OBS_COUNTRY_NAME]);
        expect(countryOptions(form(), 1).map(({ value }) => value)).toEqual([RANDOM_COUNTRY_NAME, ...COUNTRIES]);
        expect(countryOptions(form(), 0)[1]).toMatchObject({ text: 'Name:Americans', more: 'Name:PARA', hint: 'STT:Americans' });
    });
    test('takes away colour and place, opens one more seat, and a team leads back into the match', async () => {
        const { form } = await openLobby(4);
        expect(form().playerSlots.filter(Boolean)).toHaveLength(4);
        form().onTeamSelect(OBS_TEAM_ID, 0);
        expect(form().playerSlots.filter(Boolean)).toHaveLength(5);
        expect([accessTo(form(), 0, 'color'), accessTo(form(), 0, 'startPos')]).toEqual([undefined, undefined]);
        expect(teamOf(form(), form().playerSlots[0]!)).toBe(OBS_TEAM_ID);
        expect(teamOptions(form(), 0).map(({ value }) => value)).toEqual([NO_TEAM_ID, 0, 1, 2, 3, OBS_TEAM_ID]);
        form().onTeamSelect(1, 0);
        expect(form().playerSlots.filter(Boolean)).toHaveLength(4);
        expect(form().playerSlots[0]).toMatchObject({ country: RANDOM_COUNTRY_NAME, team: 1 });
    });
});
describe('who sits there', () => {
    test('alone it is a computer player or nobody, and the last line leads to the bots of the player', async () => {
        const { form } = await openLobby(), asked: number[] = [], choice = () => seatChoice(form(), 2, (seat) => asked.push(seat))!;
        expect(seatChoice(form(), 0)).toBeUndefined();
        expect(choice().value).toBe('shut');
        expect(choice().options.map(({ text }) => text)).toEqual(['GUI:AIBeginner', 'GUI:AIMedium', 'GUI:AIHard', 'GUI:AIDummy', 'GUI:None', 'GUI:BotUpload']);
        choice().choose('Hard');
        expect(form().playerSlots[2]).toMatchObject({ occupation: SlotOccupation.Occupied, aiDifficulty: AiDifficulty.Hard });
        choice().choose(choice().options[5].value);
        expect(asked).toEqual([2]);
        expect(form().playerSlots[2]!.aiDifficulty).toBe(AiDifficulty.Hard);
        choice().choose('shut');
        expect(form().playerSlots[2]!.occupation).toBe(SlotOccupation.Closed);
    });
    test('one whose bot is gone still says that there was one', async () => {
        const { form } = await openLobby();
        form().onSlotChange(SlotOccupation.Occupied, 1, AiDifficulty.Custom, 'lost');
        expect(seatChoice(form(), 1)!.options.find(({ value }) => value === 'Custom:lost')).toMatchObject({ text: 'GUI:AICustom', hint: 'TS:BotMissing' });
    });
    test('in a room the seat can be open or closed, and people have things that can be done with them', async () => {
        const done: string[] = [], { form } = await openLobby(8, { lobbyType: LobbyType.MultiplayerHost, activeSlotIndex: 0 });
        const model = { ...form(), getSlotActions: (seat: number) => (seat === 0 ? [{ label: 'rename', run: () => done.push('rename') }] : []) };
        expect(seatChoice(model, 1)!.options.map(({ value }) => value)).toEqual(['Beginner', 'Regular', 'Hard', 'Easy', 'Custom', 'open', 'shut']);
        const own = seatChoice(model, 0)!;
        expect(own.options.map(({ text }) => text)).toEqual(['Player 1', 'rename']);
        own.choose(own.options[1].value);
        expect(done).toEqual(['rename']);
        // Whoever has no seat at the table changes nothing at it.
        expect(seatChoice({ ...form(), activeSlotIndex: -1 }, 1)).toBeUndefined();
    });
});
