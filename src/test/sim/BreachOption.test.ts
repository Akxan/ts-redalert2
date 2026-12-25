import { describe, expect, test } from 'bun:test';
import type { GameOpts } from '@/game/gameopts/GameOpts';
import { PreferredHostOpts } from '@/gui/screen/mainMenu/lobby/PreferredHostOpts';
import { PregameController } from '@/gui/screen/mainMenu/lobby/PregameController';
import { LobbyType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import { createRoomFormProps, readRoomOptions } from '@/gui/screen/mainMenu/lobby/roomForm';
import { StorageKey } from '@/LocalPrefs';
import { Replay } from '@/network/gamestate/Replay';
import { cleanGameOpts, cleanRoomOptions } from '@/network/online/gameOptions';
import { Room } from '@/network/online/Room';

/** Settings that a version without breakable terrain has saved. */
const OLD_SETTINGS = '6;10000;10;1;0;1;1;0;;0;1;0;0;1';
const options = (breakableTerrain?: unknown): GameOpts => ({
    gameMode: 1, gameSpeed: 6, credits: 10000, unitCount: 0, shortGame: true, superWeapons: true, buildOffAlly: false, mcvRepacks: true, cratesAppear: false,
    destroyableBridges: true, multiEngineer: false, noDogEngiKills: false, mapName: 'test.map', mapTitle: 'Test map', mapDigest: 'abc', mapSizeBytes: 1, maxSlots: 2,
    mapOfficial: true, humanPlayers: [{ name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: 0 }], aiPlayers: [],
    ...(breakableTerrain !== undefined && { breakableTerrain }),
} as GameOpts);

/** The lobby of a player whose browser has kept some settings. */
async function openLobby(saved?: string): Promise<{ controller: PregameController; store: Map<string, string> }> {
    const store = new Map<string, string>(saved === undefined ? [] : [[StorageKey.PreferredGameOpts, saved]]);
    const settings = { minMoney: 5000, maxMoney: 10000, money: 10000, minUnitCount: 0, maxUnitCount: 10, unitCount: 0, alliesAllowed: true, mustAlly: false };
    const mode = { id: 1, label: 'mode', mapFilter: 'standard', mpDialogSettings: settings };
    const map = { fileName: 'test.map', maxSlots: 2, official: true, gameModes: [mode], getFullMapTitle: () => 'Test map' };
    const controller = new PregameController({ get: (key: string) => key },
        { getMultiplayerCountries: () => [], getMultiplayerColors: () => new Map(), mpDialogSettings: settings },
        { load: async () => ({ getSize: () => 1, getBytes: () => new Uint8Array(1), readAsString: () => '' }) },
        { getAll: () => [map], getByName: () => map } as any, { getAll: () => [mode], getById: () => mode },
        { getItem: (key) => store.get(key), setItem: (key, value) => { store.set(key, value); }, removeItem: (key) => { store.delete(key); } }, 'one');
    await controller.initialize();
    return { controller, store };
}
const showForm = (controller: PregameController, onStateChange?: () => void) => controller.createLobbyFormProps({ lobbyType: LobbyType.Singleplayer, activeSlotIndex: 0, onStateChange });

describe('option of breakable terrain', () => {
    test('is on in a new lobby and in one with settings of an older version, which stay as they were', async () => {
        for (const saved of [undefined, OLD_SETTINGS]) {
            const { controller } = await openLobby(saved);
            expect(controller.getGameOpts().breakableTerrain).toBe(true);
            expect(showForm(controller).breakableTerrain).toBe(true);
        }
        const settings = new PreferredHostOpts().unserialize(OLD_SETTINGS);
        expect(settings).toMatchObject({ gameSpeed: 6, credits: 10000, shortGame: true, superWeapons: false, burningTrees: true, breakableTerrain: true });
        // An older version reads the first values only, so the new ones stand behind them: this rule, current in water, the weather, the zombie mode.
        expect(settings.serialize()).toBe(`${OLD_SETTINGS};1;1;0;1,15,1,0`);
    });
    test('stays off for the player who has switched it off', async () => {
        const { controller, store } = await openLobby();
        let changes = 0;
        showForm(controller, () => changes++).onToggleBreakableTerrain(false);
        expect(changes).toBe(1);
        expect(controller.getSnapshot().gameOpts.breakableTerrain).toBe(false);
        const { controller: next } = await openLobby(store.get(StorageKey.PreferredGameOpts));
        expect(next.getGameOpts().breakableTerrain).toBe(false);
        expect(next.getGameOpts().burningTrees).toBe(true);
    });
    test('everybody in a room plays with what the host has chosen', async () => {
        const { controller: host } = await openLobby(), { controller: guest } = await openLobby();
        for (const isBreakable of [true, false]) {
            showForm(host).onToggleBreakableTerrain(isBreakable);
            const room = new Room('1', 'room', { id: 'a', name: 'one', fingerprint: {} as any }, readRoomOptions(host)!);
            room.join({ id: 'b', name: 'two', fingerprint: {} as any });
            // What a guest sees comes over the line, and his own settings do not count.
            const state = JSON.parse(JSON.stringify(room.describe()));
            state.options = cleanRoomOptions(state.options);
            const props = createRoomFormProps(guest, { strings: { get: (key) => key }, room: state, memberId: 'b', send: () => { } } as any);
            expect(props.breakableTerrain).toBe(isBreakable);
            // A room goes on with the same value when its host is gone.
            expect(Room.resume(state, [{ id: 'b', name: 'two', fingerprint: {} as any }]).gameOptions.breakableTerrain).toBe(isBreakable);
            const { gameOpts } = room.begin();
            expect(cleanGameOpts(JSON.parse(JSON.stringify(gameOpts))).breakableTerrain).toBe(isBreakable);
        }
    });
    test('is off for whoever does not say anything about it, or something strange', () => {
        [undefined, null, 1, 'true', {}].forEach((value) => expect(cleanGameOpts(options(value)).breakableTerrain).toBe(false));
        expect(cleanGameOpts(options(true)).breakableTerrain).toBe(true);
    });
    test('is a part of recordings, and older ones play without it', () => {
        const record = (gameOpts: GameOpts) => {
            const replay = new Replay();
            Object.assign(replay, { gameId: '0', gameTimestamp: 1766480123457, engineVersion: '0.85.0', modHash: '0', gameOpts });
            replay.finish(10);
            return replay.serialize();
        };
        const read = (data: string): GameOpts => {
            const replay = new Replay();
            replay.unserialize(data);
            return replay.gameOpts;
        };
        const recorded = record({ ...options(true), burningTrees: true });
        expect(recorded).toContain('RULES burningTrees,breakableTerrain,weatherFires,damagedPower,fallingBridges\n');
        expect(read(recorded)).toMatchObject({ burningTrees: true, breakableTerrain: true });
        expect(read(recorded.replace(',breakableTerrain', ''))).toMatchObject({ burningTrees: true, breakableTerrain: false });
        expect(record(options(false))).not.toContain('breakableTerrain');
        expect(read(record(options())).breakableTerrain).toBe(false);
    });
});
