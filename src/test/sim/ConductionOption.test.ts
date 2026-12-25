import { describe, expect, spyOn, test } from 'bun:test';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { ActionType } from '@/game/action/ActionType';
import type { Game } from '@/game/Game';
import type { GameOpts } from '@/game/gameopts/GameOpts';
import { OrderType } from '@/game/order/OrderType';
import { LandType } from '@/game/type/LandType';
import { PreferredHostOpts } from '@/gui/screen/mainMenu/lobby/PreferredHostOpts';
import { Replay } from '@/network/gamestate/Replay';
import { ReplayRecorder } from '@/network/gamestate/ReplayRecorder';
import { ReplayTurnManager } from '@/network/gamestate/ReplayTurnManager';
import { cleanGameOpts, cleanRoomOptions } from '@/network/online/gameOptions';
import { listen } from './conductionFixture';
import { hasGameFiles, startMatch } from './headlessMatch';

const MAP = 'mp03t4.map';
const PLAYERS = [
    { name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: 0 },
    { name: 'two', countryId: 8, colorId: 1, startPos: 1, teamId: 1 },
];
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

describe('water conducts electricity, as an option', () => {
    test('new matches have it, also for players who chose their options before it was there', () => {
        const preferred = new PreferredHostOpts();
        expect(preferred.conduction).toBe(true);
        // The fourteen values that there were before.
        const older = preferred.serialize().split(';').slice(0, 14).join(';');
        expect(new PreferredHostOpts().unserialize(older)).toMatchObject({ conduction: true, burningTrees: true });
    });

    test('the choice of a host is kept', () => {
        for (const conduction of [true, false]) {
            const saved = new PreferredHostOpts().applyGameOpts(createOpts({ conduction, burningTrees: !conduction })).serialize();
            expect(new PreferredHostOpts().unserialize(saved)).toMatchObject({ conduction, burningTrees: !conduction });
        }
    });

    test('everybody in a room gets it from the host, a version that does not know it plays without', () => {
        const send = (opts: object) => JSON.parse(JSON.stringify(opts));
        expect(cleanRoomOptions(send(createOpts({ conduction: true }))).conduction).toBe(true);
        expect(cleanGameOpts(send(createOpts({ conduction: true }))).conduction).toBe(true);
        for (const conduction of [false, undefined, 'true', 1, null]) {
            expect(cleanGameOpts(send(createOpts({ conduction } as any))).conduction).toBe(false);
        }
    });

    test('a recording keeps it, an older one plays without', () => {
        const save = (extra: Partial<GameOpts>) => {
            const replay = createReplay(createOpts(extra));
            replay.finish(10);
            return replay;
        };
        expect(roundTrip(save({ conduction: true })).gameOpts).toMatchObject({ conduction: true, burningTrees: false });
        expect(roundTrip(save({ conduction: true, burningTrees: true })).gameOpts).toMatchObject({ conduction: true, burningTrees: true });
        expect(roundTrip(save({ conduction: false })).gameOpts).toMatchObject({ conduction: false, burningTrees: false });
        const older = save({ burningTrees: true }).serialize();
        expect(older).toEndWith('END 10\n\nRULES burningTrees,weatherFires,damagedPower,fallingBridges\n');
        expect(save({}).serialize()).toEndWith('END 10\n\nRULES damagedPower,fallingBridges\n');
    });
});

describe.skipIf(!hasGameFiles)('a recorded match', () => {
    /** A coil at the shore and swimmers and landing craft that come in reach of it, the same at every start. */
    const prepare = async (gameOpts: Partial<GameOpts>) => {
        const match = await startMatch(MAP, gameOpts), { game } = match, { tiles } = game.map;
        const isWater = (rx: number, ry: number) => tiles.getByMapCoords(rx, ry)?.landType === LandType.Water;
        const shore = tiles.getAll().find(({ rx, ry, landType, rampType }) => landType === LandType.Clear && !rampType && rx > 20 && ry > 20 &&
            [4, 5, 6, 7, 8, 9, 10, 11, 12].every((step) => [-1, 0, 1].every((side) => isWater(rx + step, ry + side) || isWater(rx + step + 1, ry + side))))!;
        const homes = tiles.getAll().filter((tile) => tile.landType === LandType.Clear && !tile.rampType && Math.abs(tile.rx - shore.rx) + Math.abs(tile.ry - shore.ry) > 30);
        [0, 1, 2, 3].forEach((i) => match.spawn('NAPOWR', 0, homes[i * 400].rx, homes[i * 400].ry));
        match.spawn('TESLA', 0, shore.rx, shore.ry);
        const units = [[12, 0], [12, 1], [12, -1], [11, 0], [11, 1], [11, -1]].map(([x, y], i) => match.spawn(i % 2 ? 'TANY' : 'SAPC', 1, shore.rx + x, shore.ry + y));
        const actions = new ActionFactory();
        new ActionFactoryReg().register(actions, game, undefined as any);
        return { match, game, shore, units, actions, currents: listen(game) };
    };
    const TICKS = 900;

    test('goes the same way when it is played back, and another one without the option', async () => {
        const live = await prepare({ conduction: true }), { game, actions, shore, units } = live;
        const replay = createReplay({ ...game.gameOpts, mapDigest: 'a1' }), recorder = new ReplayRecorder(game, replay);
        const player = game.getPlayerByName('two');
        const act = (...list: any[]) => {
            list.forEach((action) => (action.player = player));
            recorder.recordActions(game.currentTick, list);
            list.forEach((action) => action.process());
        };
        for (let tick = 0; tick < TICKS; tick++) {
            const alive = units.filter(({ isDestroyed }) => !isDestroyed);
            if (tick % 60 === 5 && alive.length) {
                const step = 4 + ((tick / 60) | 0) % 5, tile = game.map.tiles.getByMapCoords(shore.rx + step, shore.ry)!;
                act(Object.assign(actions.create(ActionType.SelectUnits) as any, { unitIds: alive.map(({ id }) => id) }),
                    Object.assign(actions.create(ActionType.OrderUnits) as any, { orderType: OrderType.Move, target: game.createTarget(undefined, tile) }));
            }
            game.update();
            recorder.recordTick(game.currentTick - 1);
        }
        replay.finish(game.currentTick - 1);
        expect(live.currents.filter(({ hurt }) => hurt.length > 1).length).toBeGreaterThan(2);
        expect(units.some(({ isDestroyed }) => isDestroyed)).toBe(true);
        expect(replay.hashCheckpoints).toHaveLength(2);

        const loaded = roundTrip(replay);
        expect(loaded.gameOpts).toMatchObject({ conduction: true });
        const playBack = async (gameOpts: GameOpts): Promise<{ game: Game; warnings: number }> => {
            const copy = await prepare(gameOpts), turns = new ReplayTurnManager(copy.game, loaded, copy.actions);
            const warn = spyOn(console, 'warn').mockImplementation(() => { });
            try {
                turns.init();
                while (turns.doGameTurn(0)) { }
                return { game: copy.game, warnings: warn.mock.calls.filter(([text]) => String(text).includes('Desync')).length };
            }
            finally {
                turns.dispose();
                warn.mockRestore();
            }
        };
        const again = await playBack(loaded.gameOpts as GameOpts);
        expect(again.warnings).toBe(0);
        expect(again.game.currentTick).toBe(game.currentTick);
        expect(again.game.getHash()).toBe(game.getHash());
        const without = await playBack({ ...loaded.gameOpts as GameOpts, conduction: false });
        expect(without.warnings).toBe(2);
    }, 300_000);
});
