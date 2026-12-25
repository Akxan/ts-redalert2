import { describe, expect, spyOn, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { EventType } from '@/game/event/EventType';
import { HordeEvent, HordeNews } from '@/game/event/HordeEvent';
import type { GameOpts } from '@/game/gameopts/GameOpts';
import { HordeSignal, HordeSignalEvent } from '@/game/horde/hordeSignals';
import { KIND_NAMES } from '@/game/horde/kinds';
import { DEFAULT_ZOMBIES, parseZombieOpts, writeZombieOpts, ZombieLevel, type ZombieOpts } from '@/game/horde/zombieOpts';
import { describeSides, getSide } from '@/gui/screen/game/alarm/sides';
import { MessageList } from '@/gui/screen/game/component/hud/viewmodel/MessageList';
import { HordeNotices } from '@/gui/screen/game/HordeNotices';
import { listStarts, listWaves } from '@/gui/hordeChoices';
import { PreferredHostOpts } from '@/gui/screen/mainMenu/lobby/PreferredHostOpts';
import { PregameController } from '@/gui/screen/mainMenu/lobby/PregameController';
import { teamOf } from '@/gui/screen/mainMenu/lobby/component/seats';
import { LobbyType } from '@/gui/screen/mainMenu/lobby/component/viewmodel/lobby';
import { createRoomFormProps, readRoomOptions } from '@/gui/screen/mainMenu/lobby/roomForm';
import { summarizeScore } from '@/gui/screen/mainMenu/score/scoreSummary';
import { StorageKey } from '@/LocalPrefs';
import { Replay } from '@/network/gamestate/Replay';
import { cleanGameOpts, cleanRoomOptions } from '@/network/online/gameOptions';
import { findStartObstacles } from '@/network/online/protocol';
import { Room } from '@/network/online/Room';
import { WolGameReportResult } from '@/network/WolGameReport';

/** Settings that a version without the dead has saved. */
const OLD_SETTINGS = '6;10000;10;1;0;1;1;0;;0;1;0;0;1;1;1;0';
const ZOMBIES: ZombieOpts = { level: ZombieLevel.Hard, waves: 0, infection: false, start: 300 };
const options = (zombies?: unknown): GameOpts => ({
    gameMode: 1, gameSpeed: 6, credits: 10000, unitCount: 0, shortGame: true, superWeapons: true, buildOffAlly: false, mcvRepacks: true, cratesAppear: false,
    destroyableBridges: true, multiEngineer: false, noDogEngiKills: false, mapName: 'test.map', mapTitle: 'Test map', mapDigest: 'abc', mapSizeBytes: 1, maxSlots: 2,
    mapOfficial: true, humanPlayers: [{ name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: 0 }], aiPlayers: [],
    ...(zombies !== undefined && { zombies }),
} as GameOpts);
const travel = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** The lobby of a player whose browser has kept something. @param isHorde Opened by the entry of the zombie mode */
async function openLobby(isHorde = false, store = new Map<string, string>()): Promise<{ controller: PregameController; store: Map<string, string> }> {
    const settings = { minMoney: 5000, maxMoney: 10000, money: 10000, minUnitCount: 0, maxUnitCount: 10, unitCount: 0, alliesAllowed: true, mustAlly: false };
    const mode = { id: 1, label: 'mode', mapFilter: 'standard', mpDialogSettings: settings };
    const map = { fileName: 'test.map', maxSlots: 2, official: true, gameModes: [mode], getFullMapTitle: () => 'Test map' };
    const controller = new PregameController({ get: (key: string) => key },
        { getMultiplayerCountries: () => [], getMultiplayerColors: () => new Map(), mpDialogSettings: settings },
        { load: async () => ({ getSize: () => 1, getBytes: () => new Uint8Array(1), readAsString: () => '' }) },
        { getAll: () => [map], getByName: () => map } as any, { getAll: () => [mode], getById: () => mode },
        { getItem: (key) => store.get(key), setItem: (key, value) => { store.set(key, value); }, removeItem: (key) => { store.delete(key); } }, 'one');
    await controller.initialize(isHorde);
    return { controller, store };
}
const showForm = (controller: PregameController) => controller.createLobbyFormProps({ lobbyType: LobbyType.Singleplayer, activeSlotIndex: 0 });

describe('option of the zombie mode', () => {
    test('only the entry of the mode turns it on, and one may fight alone', async () => {
        const { controller: ordinary } = await openLobby(), { controller } = await openLobby(true);
        expect(ordinary.getGameOpts().zombies).toBeUndefined();
        expect(controller.getGameOpts().zombies).toEqual(DEFAULT_ZOMBIES);
        expect(DEFAULT_ZOMBIES).toMatchObject({ waves: 15, infection: true });
        expect(controller.getGameOpts().aiPlayers.filter(Boolean)).toHaveLength(0);
        expect(controller.meetsMinimumTeams()).toBe(true);
        showForm(controller).onToggleZombies(false);
        controller.getGameOpts().humanPlayers[0].teamId = 0;
        expect(controller.meetsMinimumTeams()).toBe(false);
    });
    test('its settings are kept for the next time, and an ordinary lobby stays an ordinary one', async () => {
        const { controller, store } = await openLobby(true, new Map([[StorageKey.PreferredGameOpts, OLD_SETTINGS]]));
        expect(controller.getGameOpts()).toMatchObject({ zombies: DEFAULT_ZOMBIES, credits: 10000, shortGame: true });
        showForm(controller).onChangeZombies(ZOMBIES);
        expect(controller.getSnapshot().gameOpts.zombies).toEqual(ZOMBIES);
        const { controller: next } = await openLobby(true, store), { controller: ordinary } = await openLobby(false, store);
        expect(next.getGameOpts().zombies).toEqual(ZOMBIES);
        expect(ordinary.getGameOpts().zombies).toBeUndefined();
        showForm(ordinary).onToggleZombies(true);
        expect(ordinary.getGameOpts().zombies).toEqual(ZOMBIES);
        showForm(ordinary).onToggleZombies(false);
        expect(ordinary.getGameOpts().zombies).toBeUndefined();
        expect(new PreferredHostOpts().unserialize(OLD_SETTINGS).zombies).toEqual(DEFAULT_ZOMBIES);
        expect(new PreferredHostOpts().unserialize(`${OLD_SETTINGS};7,x,1,0`).zombies).toEqual(DEFAULT_ZOMBIES);
    });
    test('all seats of a match against the dead are one team', async () => {
        const { controller } = await openLobby(true), form = showForm(controller);
        form.playerSlots.filter(Boolean).forEach((slot) => expect(teamOf(form, slot!)).toBe(0));
    });
    test('numbers of another version stand in the lists as well', () => {
        const strings = { get: (key: string, ...args: any[]) => [key, ...args].join(' ') };
        expect(listWaves(strings, 7).map(({ value }) => value)).toContain(7);
        expect(listWaves(strings, 15)).toHaveLength(listWaves(strings, 7).length - 1);
        expect(listStarts(strings, 0).filter(({ value }) => value === 0)).toHaveLength(1);
    });
    test('everybody in a room plays what the host has chosen, and nobody else is needed', async () => {
        const { controller: host } = await openLobby(true), { controller: guest } = await openLobby();
        for (const zombies of [ZOMBIES, undefined]) {
            zombies ? showForm(host).onChangeZombies(zombies) : showForm(host).onToggleZombies(false);
            const room = new Room('1', 'room', { id: 'a', name: 'one', fingerprint: {} as any }, readRoomOptions(host)!);
            const obstacles = findStartObstacles(room.describe(), 'a');
            expect(obstacles.includes('too-few')).toBe(!zombies);
            room.join({ id: 'b', name: 'two', fingerprint: {} as any });
            const state = travel(room.describe());
            state.options = cleanRoomOptions(state.options);
            expect(state.options.zombies).toEqual(zombies);
            const props = createRoomFormProps(guest, { strings: { get: (key) => key }, room: state, memberId: 'b', send: () => { } } as any);
            expect(props.zombies).toEqual(zombies);
            state.seats.forEach((seat: any) => { seat.teamId = 0; });
            expect(findStartObstacles(state, 'a').includes('one-team')).toBe(!zombies);
            expect(Room.resume(state, [{ id: 'b', name: 'two', fingerprint: {} as any }]).gameOptions.zombies).toEqual(zombies);
            expect(cleanGameOpts(travel(room.begin().gameOpts)).zombies).toEqual(zombies);
        }
    });
    test('the check of a server lets nothing strange through', () => {
        expect(cleanGameOpts(options()).zombies).toBeUndefined();
        expect(cleanGameOpts(options(null)).zombies).toBeUndefined();
        expect(cleanGameOpts(options(ZOMBIES)).zombies).toEqual(ZOMBIES);
        expect(cleanGameOpts(options({ ...ZOMBIES, more: 'x' })).zombies).toEqual(ZOMBIES);
        [1, 'yes', {}, { ...ZOMBIES, level: 3 }, { ...ZOMBIES, waves: -1 }, { ...ZOMBIES, waves: 1e9 }, { ...ZOMBIES, waves: 1.5 }, { ...ZOMBIES, infection: 1 }, { ...ZOMBIES, start: Infinity }]
            .forEach((value) => expect(() => cleanGameOpts(options(value))).toThrow('zombies'));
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
        const recorded = record(options(ZOMBIES));
        expect(recorded).toContain('ZOMBIES 2,0,0,300\n');
        expect(read(recorded).zombies).toEqual(ZOMBIES);
        expect(record(options())).not.toContain('ZOMBIES');
        expect(read(record(options())).zombies).toBeUndefined();
        expect(() => read(recorded.replace('2,0,0,300', '9,0,0,300'))).toThrow('zombies');
        expect(parseZombieOpts(writeZombieOpts(DEFAULT_ZOMBIES))).toEqual(DEFAULT_ZOMBIES);
    });
});

describe('what the player hears of the dead', () => {
    const tally = { waves: 4, kills: { ZWALK: 9 }, infected: 3 };
    test('every kind has a name and a hint in all three languages', () => {
        for (const locale of ['zh-CN', 'en-US', 'es-ES']) {
            const table = JSON.parse(readFileSync(`public/res/locale/${locale}.json`, 'utf8'));
            KIND_NAMES.forEach((kind) => [`name:${kind}`, `ts:zombiehint:${kind}`].forEach((key) => expect(table[key.toLowerCase()]?.length ?? 0).toBeGreaterThan(1)));
        }
    });
    test('a wave is announced with the side from which it comes and with those who are new in it, and the first infection once', () => {
        const said: string[] = [], played: string[] = [];
        let listener: ((event: any) => void) | undefined;
        const player = { isCombatant: () => true, buildings: [{ tile: { rx: 40, ry: 40 } }, { tile: { rx: 44, ry: 40 } }, { tile: { rx: 0, ry: 0 }, wallTrait: {} }] };
        const game = {
            currentTick: 0, events: { subscribe: (handler: (event: any) => void) => { listener = handler; return () => { listener = undefined; }; } },
            hordeTrait: { opts: { waves: 10 }, secondsLeft: 20, news: ['ZDOG', 'ZBOSS', 'ZRUN'], owner: { color: { asHexString: () => '#7e9e3e' } } }, mapShroudTrait: { getPlayerShroud: () => ({ isShrouded: (tile: any) => tile.dark }) },
        };
        const messageList = { addTopicMessage: (_topic: string, text: string) => { said.push(text); }, dropWaiting: () => { said.push('-'); } };
        const notices = new HordeNotices({ game, player, strings: { get: (key, ...args) => [key, ...args].join(' ') }, messageList, sound: { play: (key) => played.push(key) } });
        const tell = (news: HordeNews, wave: number, kinds: string[] = [], places: any[] = []) => listener!(new HordeEvent(news, wave, places, undefined, false, kinds as any));
        tell(HordeNews.Coming, 5);
        expect(said).toEqual([]);
        tell(HordeNews.Near, 5, [], [{ rx: 82, ry: 0 }]);
        expect(said.splice(0)).toEqual(['TS:ZombieNear 5 20 TS:FromSide TS:Side:2']);
        // The worst one first, and nothing of the wave before is said any more.
        tell(HordeNews.Begun, 5, ['ZWALK', 'ZBOSS']);
        expect(said.splice(0)).toEqual(['-', 'TS:ZombieBegunBoss 5', ...['ZBOSS', 'ZRUN', 'ZDOG'].map((kind) => `TS:ZombieNewKind Name:${kind} TS:ZombieHint:${kind}`)]);
        expect(played).toHaveLength(1);
        for (const tile of [{ dark: true }, {}, {}]) {
            listener!(new HordeSignalEvent(HordeSignal.Infected, undefined, tile as any, {}));
        }
        expect(said.splice(0)).toEqual(['TS:ZombieFirstInfected']);
        tell(HordeNews.Beaten, 5);
        [3, 2, 2].forEach((left) => tell(HordeNews.Few, 10, [], Array(left).fill({ rx: 9, ry: 9 })));
        tell(HordeNews.Beaten, 10);
        tell(HordeNews.Over, 10);
        expect(said).toEqual(['-', 'TS:ZombieBeaten 5 1250', 'TS:ZombieFew 3', '-', 'TS:ZombieOver']);
        notices.dispose();
        expect(listener).toBeUndefined();
        expect(EventType.HordeSignal).not.toBe(EventType.Horde);
    });
    test('no more than two lines about it stand there at a time, and all of them go by themselves', () => {
        const clock = spyOn(Date, 'now');
        try {
            let now = 1000;
            clock.mockImplementation(() => now);
            const list = new MessageList(10, 6, undefined), texts = () => list.getAll().map(({ text }) => text), pass = (seconds: number) => { now += seconds * 1000; list.prune(); };
            list.addSystemMessage('chat', 'grey');
            ['one', 'two', 'three', 'four'].forEach((text, i) => list.addTopicMessage('horde', text, 'grey', i ? 9 : 6));
            expect(texts()).toEqual(['chat', 'one', 'two']);
            // One goes, and only then the next one comes.
            pass(7);
            expect(texts()).toEqual(['chat', 'two']);
            pass(1);
            expect(texts()).toEqual(['chat', 'two', 'three']);
            pass(3);
            expect(texts()).toEqual(['three']);
            pass(1);
            expect(texts()).toEqual(['three', 'four']);
            list.addTopicMessage('horde', 'late', 'grey', 6);
            list.dropWaiting('horde');
            pass(20);
            pass(1);
            expect(texts()).toEqual([]);
        }
        finally {
            clock.mockRestore();
        }
    });
    test('the sides are those of the radar', () => {
        const home = { rx: 50, ry: 50 }, strings = { get: (key: string, ...args: any[]) => args.length ? `${key}(${args.join('|')})` : key };
        // To the top of the radar both numbers get smaller, to the right only the second one.
        expect([[30, 30], [70, 30], [70, 70], [30, 70]].map(([rx, ry]) => getSide(home, { rx, ry }))).toEqual([0, 2, 4, 6]);
        expect([getSide(home, { rx: 50, ry: 20 }), getSide(home, { rx: 80, ry: 50 })]).toEqual([1, 3]);
        expect(describeSides(strings, home, [{ rx: 30, ry: 30 }, { rx: 28, ry: 30 }])).toBe('TS:FromSide(TS:Side:0)');
        expect(describeSides(strings, home, [{ rx: 70, ry: 70 }, { rx: 30, ry: 30 }, { rx: 70, ry: 30 }])).toBe('TS:FromSide(TS:SideAnd(TS:Side:0TS:ListSeparatorTS:Side:2|TS:Side:4))');
        expect(describeSides(strings, home, [[30, 30], [70, 30], [70, 70], [30, 70]].map(([rx, ry]) => ({ rx, ry })))).toBe('TS:FromAllSides');
    });
    test('the result tells of the waves, and the dead have no row of their own', () => {
        const player = (name: string, more: object = {}): any => ({ name, score: 1, color: '#fff', getUnitsBuilt: () => 0, getUnitsKilled: () => 0, getUnitsLost: () => 0, ...more });
        const me = player('me'), friend = player('friend', { defeated: true }), dead = player('dead', { horde: { tally, opts: ZOMBIES } });
        const sum = (players: any[], who: any) => summarizeScore({
            id: 'game', currentTime: 1, speed: { value: 2 }, gameOpts: { mapTitle: 'Map', gameSpeed: 4 }, getNonNeutralPlayers: () => players,
            alliances: { getAllies: (one: any) => [me, friend].includes(one) ? [me, friend].filter((other) => other !== one) : [] },
        } as any, who);
        const won = sum([me, friend, { ...dead, defeated: true }], me);
        expect(won.result).toBe(WolGameReportResult.Win);
        expect(won.rows.map(({ player: { name } }) => name).sort()).toEqual(['friend', 'me']);
        expect(won.horde?.tally).toEqual(tally as any);
        me.defeated = true;
        expect(sum([me, friend, dead], me).result).toBe(WolGameReportResult.Loss);
    });
});
