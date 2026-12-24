import { describe, expect, test } from 'bun:test';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { ActionPayloadDecoder } from '@/game/action/ActionPayloadDecoder';
import { ActionQueue } from '@/game/action/ActionQueue';
import { ActionType } from '@/game/action/ActionType';
import { PickWeatherAction } from '@/game/action/PickWeatherAction';
import { GameSpeed } from '@/game/GameSpeed';
import { AiDifficulty, type GameOpts } from '@/game/gameopts/GameOpts';
import { WeatherMode } from '@/game/weather/WeatherMode';
import type { WeatherPlan } from '@/game/weather/WeatherPlan';
import { PreferredHostOpts } from '@/gui/screen/mainMenu/lobby/PreferredHostOpts';
import { followWeatherSetting } from '@/gui/screen/game/followWeatherSetting';
import { WEATHER_CHOICES } from '@/gui/weatherChoices';
import { Replay } from '@/network/gamestate/Replay';
import { ReplayRecorder } from '@/network/gamestate/ReplayRecorder';
import { ReplayTurnManager } from '@/network/gamestate/ReplayTurnManager';
import { SoloPlayTurnManager } from '@/network/gamestate/SoloPlayTurnManager';
import { cleanGameOpts, cleanRoomOptions } from '@/network/online/gameOptions';
import { decodePlayerMessage, encodePlayerMessage } from '@/network/online/matchMessages';
import { BoxedVar } from '@/util/BoxedVar';
import { hasGameFiles, startMatch } from './headlessMatch';

const MAP = 'mp03t4.map';
const PLAYERS = [
    { name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: 0 },
    { name: 'two', countryId: 8, colorId: 1, startPos: 1, teamId: 1 },
];
const DUMMY = { difficulty: AiDifficulty.Easy, countryId: 8, colorId: 1, startPos: 1, teamId: 1 };
const ALL_MODES = Object.values(WeatherMode).filter((mode): mode is WeatherMode => typeof mode === 'number');
const createOpts = (extra: Partial<GameOpts>): GameOpts => ({
    gameMode: 1, gameSpeed: 4, credits: 10000, unitCount: 0, shortGame: false, superWeapons: true, buildOffAlly: false, mcvRepacks: true, cratesAppear: false,
    destroyableBridges: true, multiEngineer: false, noDogEngiKills: false, mapName: MAP, mapTitle: 'Lake', mapDigest: 'a1', mapSizeBytes: 1, maxSlots: 4, mapOfficial: true,
    humanPlayers: PLAYERS, aiPlayers: [], ...extra,
});
function createReplay(gameOpts: GameOpts): Replay {
    return Object.assign(new Replay(), { gameId: 'headless', gameTimestamp: 1700000000, engineVersion: '0.85.0', modHash: '1', gameOpts });
}
function roundTrip(replay: Replay): Replay {
    const loaded = new Replay();
    loaded.unserialize(replay.serialize());
    return loaded;
}

describe('the weather of a match, as an option', () => {
    test('every kind of weather can be chosen, once each', () => {
        expect(WEATHER_CHOICES.map(([mode]) => mode).sort((a, b) => a - b)).toEqual([...ALL_MODES].sort((a, b) => a - b));
        expect(new Set(WEATHER_CHOICES.map(([, label]) => label)).size).toBe(ALL_MODES.length);
    });

    test('a host finds the choice of his last match again, and changing weather where he has never chosen', () => {
        expect(new PreferredHostOpts().weather).toBe(WeatherMode.Random);
        for (const weather of ALL_MODES) {
            const saved = new PreferredHostOpts().applyGameOpts(createOpts({ weather, conduction: true, burningTrees: false })).serialize();
            expect(new PreferredHostOpts().unserialize(saved)).toMatchObject({ weather, conduction: true, burningTrees: false, gameSpeed: 4 });
        }
        const values = new PreferredHostOpts().serialize().split(';');
        for (const older of [values.slice(0, 13), values.slice(0, 14), values.slice(0, 15), [...values.slice(0, 15), ''], [...values.slice(0, 15), '99'], [...values.slice(0, 15), 'x']]) {
            expect(new PreferredHostOpts().unserialize(older.join(';')).weather).toBe(WeatherMode.Random);
        }
        expect(new PreferredHostOpts().applyGameOpts(createOpts({})).weather).toBe(WeatherMode.Random);
    });

    test('everybody in a room gets it from the host, a version that does not know it names none', () => {
        const send = (opts: object) => JSON.parse(JSON.stringify(opts));
        for (const weather of ALL_MODES) {
            expect(cleanRoomOptions(send(createOpts({ weather }))).weather).toBe(weather);
            expect(cleanGameOpts(send(createOpts({ weather }))).weather).toBe(weather);
        }
        expect(cleanGameOpts(send(createOpts({}))).weather).toBeUndefined();
        for (const weather of [-1, 15, 1.5, '2', null, true, {}]) {
            expect(() => cleanGameOpts(send(createOpts({ weather } as any)))).toThrow('weather is unknown');
        }
    });

    test('a recording keeps it, an older one has none', () => {
        const save = (extra: Partial<GameOpts>) => {
            const replay = createReplay(createOpts(extra));
            replay.finish(10);
            return replay;
        };
        for (const weather of ALL_MODES) {
            expect(roundTrip(save({ weather, conduction: true })).gameOpts).toMatchObject({ weather, conduction: true, burningTrees: false });
        }
        expect(save({ weather: WeatherMode.Storm, conduction: true }).serialize()).toEndWith('END 10\n\nRULES conduction\nWEATHER 3\n');
        expect(save({}).serialize()).toEndWith('END 10\n');
        expect(roundTrip(save({})).gameOpts.weather).toBeUndefined();
        const broken = save({ weather: WeatherMode.Storm }).serialize().replace('WEATHER 3', 'WEATHER 99');
        expect(() => new Replay().unserialize(broken)).toThrow('Invalid replay weather "99"');
    });

    test('picking another one is an order of a single byte', () => {
        for (const mode of ALL_MODES) {
            const payload = PickWeatherAction.encodePayload({ mode });
            expect(payload).toHaveLength(1);
            expect(ActionPayloadDecoder.decode(ActionType.PickWeather, payload).payload).toEqual({ mode });
        }
    });

    test('a match with others takes no such order from a player', () => {
        const order = { type: ActionType.PickWeather, payload: PickWeatherAction.encodePayload({ mode: WeatherMode.Off }) };
        expect(() => decodePlayerMessage(encodePlayerMessage({ kind: 'orders', firstIndex: 0, orders: [order] }))).toThrow();
    });
});

/** What the weather of a match was like, second by second. */
interface Course {
    readonly lines: string[];
    readonly hashes: number[];
}
function watch({ game }: { game: { currentTick: number; weather?: WeatherPlan; getHash(): number } }, course: Course): void {
    const { weather, currentTick } = game;
    if (currentTick % 30 === 0 && weather) {
        const { kind, strength, startTick } = weather.phaseAt(currentTick);
        course.lines.push([currentTick, WeatherMode[weather.mode], kind, strength, startTick, weather.wetness, weather.ground.snow, weather.soil.mud].join(' '));
    }
    if (currentTick % 300 === 0) {
        course.hashes.push(game.getHash());
    }
}

describe.skipIf(!hasGameFiles)('the weather during a match', () => {
    const alone = { humanPlayers: [PLAYERS[0]], aiPlayers: [DUMMY] };

    test('who plays alone changes it whenever he likes, at every speed and in a pause, and the recording has all of it', async () => {
        const setting = new BoxedVar(WeatherMode.Random), live = await startMatch(MAP, { ...alone, weather: setting.value }), { game } = live;
        const actions = new ActionFactory(), queue = new ActionQueue();
        new ActionFactoryReg().register(actions, game, 'one');
        const replay = createReplay({ ...game.gameOpts, mapDigest: 'a1' });
        const turns = new SoloPlayTurnManager(game, game.getPlayerByName('one'), queue, undefined, new ReplayRecorder(game, replay));
        turns.init();
        const unfollow = followWeatherSetting(setting, actions, queue), course: Course = { lines: [], hashes: [] };
        const play = (ticks: number) => {
            for (let i = 0; i < ticks; i++) {
                turns.doGameTurn(0);
                watch(live, course);
            }
        };
        const plan = game.weather!;
        play(700);
        // The page of the options is open: the match stands still, and he tries three of them before he closes it.
        const speed = game.speed.value;
        game.desiredSpeed.value = Number.EPSILON;
        play(1);
        expect(turns.getTurnMillis()).toBeGreaterThan(1e9);
        [WeatherMode.Fog, WeatherMode.Off, WeatherMode.Storm].forEach((mode) => (setting.value = mode));
        const before = game.currentTick;
        game.desiredSpeed.value = speed;
        play(1);
        expect(plan.mode).toBe(WeatherMode.Storm);
        expect(plan.phaseAt(game.currentTick)).toMatchObject({ startTick: before });
        play(1500);
        expect(plan.wetness).toBeGreaterThan(60);
        // Faster with the key, and slower again.
        game.desiredSpeed.value = GameSpeed.computeGameSpeed(6);
        play(900);
        setting.value = WeatherMode.Heat;
        play(1300);
        game.desiredSpeed.value = GameSpeed.computeGameSpeed(1);
        play(600);
        expect(plan.wetness).toBeLessThan(40);
        setting.value = WeatherMode.Off;
        play(300);
        setting.value = WeatherMode.Random;
        play(700);
        unfollow();
        setting.value = WeatherMode.Snow;
        play(5);
        expect(plan.mode).toBe(WeatherMode.Random);
        replay.finish(game.currentTick - 1);
        expect(replay.actionRecords.filter(({ actionType }) => actionType === ActionType.PickWeather)).toHaveLength(6);

        const loaded = roundTrip(replay), again = await startMatch(MAP, loaded.gameOpts as GameOpts), player = new ActionFactory();
        new ActionFactoryReg().register(player, again.game, 'one');
        const playback = new ReplayTurnManager(again.game, loaded, player), second: Course = { lines: [], hashes: [] };
        playback.init();
        while (!playback.isFinished()) {
            playback.doGameTurn(0);
            watch(again, second);
        }
        expect(second.lines).toEqual(course.lines);
        expect(second.hashes).toEqual(course.hashes);
        expect(course.hashes.length).toBeGreaterThan(18);
    }, 60000);

    test('the weather that the host has chosen stands when others play', async () => {
        const { game } = await startMatch(MAP, { weather: WeatherMode.Rain }), plan = game.weather!;
        const action = Object.assign(new PickWeatherAction(game), { mode: WeatherMode.Off, player: game.getPlayerByName('two') });
        action.process();
        expect(plan.mode).toBe(WeatherMode.Rain);
    }, 60000);

    test('nonsense from outside changes nothing', async () => {
        const { game } = await startMatch(MAP, { ...alone, weather: WeatherMode.Rain }), action = new PickWeatherAction(game);
        for (const data of [[], [200], [15]]) {
            action.unserialize(Uint8Array.from(data));
            action.process();
            expect(game.weather!.mode).toBe(WeatherMode.Rain);
        }
        action.unserialize(Uint8Array.of(WeatherMode.Fog));
        action.process();
        expect(game.weather!.mode).toBe(WeatherMode.Fog);
    }, 60000);

    test('a match from before the weather was a part of it stays what it was', async () => {
        const plain = (await startMatch(MAP, alone)).game, other = (await startMatch(MAP, { ...alone, weather: WeatherMode.Storm })).game;
        expect(plain.weather).toBeUndefined();
        // Picks reach it when an old recording is watched and somebody changes his options.
        Object.assign(new PickWeatherAction(plain), { mode: WeatherMode.Rain }).process();
        for (let i = 0; i < 400; i++) {
            plain.update();
            other.update();
        }
        const [last, ...parts] = [...plain.getHashParts()].reverse(), [otherLast, ...otherParts] = [...other.getHashParts()].reverse();
        // Nothing but the list of traits tells them apart: no random number is taken from the match for its weather.
        expect(parts).toEqual(otherParts);
        expect(last).not.toBe(otherLast);
    }, 60000);
});
