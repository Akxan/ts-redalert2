import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { AiDifficulty } from '@/game/gameopts/GameOpts';
import { OBS_TEAM_ID } from '@/game/gameopts/constants';
import { BoxedVar } from '@/util/BoxedVar';
import { openPage } from '../shell/smallPage';
import { gameModes, listOf, smallFile, smallMap, smallPrefs, smallRules, strings } from './smallLobby';
// The program looks for a page as soon as it is loaded.
const page = openPage();
const { SkirmishScreen } = await import('@/gui/screen/mainMenu/lobby/SkirmishScreen');
const { MainMenuScreenType } = await import('@/gui/screen/ScreenType');
const { SlotOccupation } = await import('@/gui/screen/mainMenu/lobby/component/viewmodel/lobby');
const { StorageKey } = await import('@/LocalPrefs');
const { BotRegistry } = await import('@/game/ai/thirdpartbot/BotRegistry');
const rest = (ms = 5): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
let shown: any, went: unknown[], said: string[], games: unknown[][], errors: string[], prefs: ReturnType<typeof smallPrefs>, screen: InstanceType<typeof SkirmishScreen>, load: (name: string) => Promise<unknown>;
const generalOptions = { graphics: { weather: new BoxedVar(0) }, serialize: () => `weather ${generalOptions.graphics.weather.value}` };
const controller = { world: {}, setPage: (next: unknown) => (shown = next), goToScreen: (type: number) => void went.push(type), pushScreen: async (type: number, params: unknown) => void went.push([type, params]), say: (text: string) => void said.push(text) };
const form = () => shown.work.props.children[0].props.form;
const enter = async (): Promise<void> => {
    screen = new SkirmishScreen({ createGame: (...game: unknown[]) => void games.push(game) } as never, { handle: (_error: unknown, text: string, close: () => void) => (errors.push(text), close()) }, undefined, strings, smallRules as never, { load: (name) => load(name) }, listOf([smallMap('a.map', 8), smallMap('b.map', 2)]) as never, gameModes as never, prefs, generalOptions as never);
    screen.setController(controller);
    screen.onEnter();
    await rest();
};
beforeEach(() => {
    [went, said, games, errors, shown] = [[], [], [], [], undefined];
    prefs = smallPrefs();
    load = async (name) => smallFile(name);
});
afterAll(() => page.close());
describe('a match alone', () => {
    test('begins with one computer and can be started at once', async () => {
        await enter();
        expect(shown).toMatchObject({ title: 'TS:HomeSkirmish', back: { label: 'GUI:MainMenu' }, primary: { label: 'GUI:StartGame', disabled: false } });
        shown.primary.onClick();
        expect(games).toHaveLength(1);
        expect(games[0].slice(0, 9)).toEqual(['0', expect.any(Number), '', 'TS:PlayerNameLocal', expect.objectContaining({ mapName: 'a.map' }), true, false, false, false]);
        expect(games[0][9]).toMatchObject({ screenType: MainMenuScreenType.Skirmish });
    });
    test('says on the amber button why it cannot begin, and does not begin by another way either', async () => {
        await enter();
        const why = (): unknown => [shown.primary.disabled, shown.primary.why];
        form().onSlotChange(SlotOccupation.Closed, 1);
        expect(why()).toEqual([true, 'TXT_NEED_AT_LEAST_TWO_PLAYERS']);
        (window as any).__ra2debug.skirmishLobby.startGame();
        expect([games, said]).toEqual([[], ['TXT_NEED_AT_LEAST_TWO_PLAYERS']]);
        form().onSlotChange(SlotOccupation.Occupied, 1, AiDifficulty.Normal);
        form().onTeamSelect(1, 0);
        form().onTeamSelect(1, 1);
        expect(why()).toEqual([true, 'TXT_CANNOT_ALLY']);
        // Whoever only watches needs two who fight each other.
        form().onTeamSelect(OBS_TEAM_ID, 0);
        expect(why()).toEqual([true, 'TXT_NEED_AT_LEAST_TWO_PLAYERS']);
        form().onSlotChange(SlotOccupation.Occupied, 2, AiDifficulty.Easy);
        expect(why()).toEqual([false, undefined]);
        form().onSlotChange(SlotOccupation.Occupied, 2, AiDifficulty.Custom, 'gone');
        expect(why()).toEqual([true, 'TS:BotMissing']);
    });
    test('the weather of a match alone is the one of the options and is kept there', async () => {
        await enter();
        expect(form()).toMatchObject({ weather: 0, breakableTerrain: true, conduction: true });
        form().onSelectWeather(5);
        expect(form().weather).toBe(5);
        expect(prefs.getItem(StorageKey.Options)).toBe('weather 5');
        form().onSelectWeather(0);
    });

    test('an uploaded bot takes the seat it was looked for, and is there the next time', async () => {
        await enter();
        const [players] = shown.work.props.children;
        expect(shown.work.props.children[2]).toBe(false);
        players.props.onUpload(3);
        const box = shown.work.props.children[2].props;
        BotRegistry.getInstance().registerWithSource({ id: 'steel', displayName: 'Steel', version: '1', author: 'me' } as never, 'source', 'steel.zip');
        box.onChange('steel');
        expect(form().playerSlots[3]).toMatchObject({ aiDifficulty: AiDifficulty.Custom, customBotId: 'steel' });
        expect(JSON.parse(prefs.saved.get(StorageKey.UploadedBots)!)).toMatchObject([{ id: 'steel', source: 'source' }]);
        expect(shown.primary.disabled).toBe(false);
        BotRegistry.getInstance().unregister('steel');
        box.onChange();
        expect([prefs.saved.get(StorageKey.UploadedBots), shown.primary.why]).toEqual(['[]', 'TS:BotMissing']);
        box.onClose();
        expect(shown.work.props.children[2]).toBe(false);
    });
    test('a dummy that an older version put there by itself makes room for a real opponent, one that was chosen stays', async () => {
        const seats = () => form().playerSlots.slice(1, 4).map((slot: any) => slot?.occupation === SlotOccupation.Occupied ? slot.aiDifficulty : undefined);
        prefs.setItem(StorageKey.LastBots, ['0,-1,-1,-1,-1', `${AiDifficulty.Easy},-2,-2,-2,-2`, `${AiDifficulty.Normal},-2,-2,-2,-2`, ...Array(5).fill('0,-1,-1,-1,-1')].join(','));
        await enter();
        expect(seats()).toEqual([AiDifficulty.Regular, AiDifficulty.Regular, undefined]);
        form().onSlotChange(SlotOccupation.Occupied, 1, AiDifficulty.Easy);
        form().onSlotChange(SlotOccupation.Occupied, 2, AiDifficulty.Hard);
        await enter();
        expect(seats()).toEqual([AiDifficulty.Easy, AiDifficulty.Hard, undefined]);
    });
    test('goes to the maps and comes back with the new one, or with the old one', async () => {
        await enter();
        shown.side.props.onChooseMap();
        expect(went).toEqual([[MainMenuScreenType.MapSelection, expect.objectContaining({ lobbyType: 0, gameOpts: expect.objectContaining({ mapName: 'a.map' }) })]]);
        screen.onStack();
        await screen.onUnstack();
        expect(shown.side.props.map.fileName).toBe('a.map');
        await screen.onUnstack({ gameMode: gameModes.getById(3), mapName: 'b.map', changedMapFile: smallFile('b.map') });
        expect([shown.side.props.map.fileName, shown.side.props.file.filename, shown.side.props.mode, form().maxSlots]).toEqual(['b.map', 'b.map', 'GUI:TeamGame', 2]);
        expect([prefs.saved.get(StorageKey.LastMap), prefs.saved.get(StorageKey.LastMode)]).toEqual(['b.map', '3']);
    });
    test('the world shows a country as long as it is looked at', async () => {
        await enter();
        const battlefield = shown.view, [players] = shown.work.props.children;
        players.props.onLook('Confederation');
        expect(shown.side.props.country).toBe('Confederation');
        expect(shown.view).not.toEqual(battlefield);
        players.props.onLook(undefined);
        expect(shown.view).toEqual(battlefield);
    });
    test('without a map it leads back to the main menu, with words', async () => {
        load = async () => { throw Object.assign(new Error('404'), { name: 'DownloadError' }); };
        await enter();
        expect([errors, went]).toEqual([['TXT_DOWNLOAD_FAILED'], [MainMenuScreenType.Home]]);
    });
    test('whoever leaves while a map is on its way hears nothing of it any more', async () => {
        let fail = (_error: Error): void => undefined;
        load = () => new Promise((_, reject) => (fail = reject));
        await enter();
        screen.onLeave();
        fail(new Error('404'));
        await rest();
        expect([errors, shown]).toEqual([[], undefined]);
    });
    test('a map that takes its time is no reason for a dead page', async () => {
        let arrive = (): void => undefined;
        load = (name) => new Promise((resolve) => (arrive = () => resolve(smallFile(name))));
        await enter();
        for (let i = 0; i < 400 && !shown; i++) {
            await rest();
        }
        expect(shown.back.label).toBe('GUI:MainMenu');
        expect(shown.primary).toBeUndefined();
        arrive();
        await rest();
        expect(shown.primary.disabled).toBe(false);
    });
});
