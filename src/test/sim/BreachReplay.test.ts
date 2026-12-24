import { describe, expect, spyOn, test } from 'bun:test';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { ActionQueue } from '@/game/action/ActionQueue';
import { ActionType } from '@/game/action/ActionType';
import { OrderType } from '@/game/order/OrderType';
import { Replay } from '@/network/gamestate/Replay';
import { ReplayRecorder } from '@/network/gamestate/ReplayRecorder';
import { ReplayTurnManager } from '@/network/gamestate/ReplayTurnManager';
import { SoloPlayTurnManager } from '@/network/gamestate/SoloPlayTurnManager';
import { at, recordBreaches, tileAt } from './breachKit';
import { hasGameFiles, type HeadlessMatch, startMatch } from './headlessMatch';

const MAP = 'mp03t4.map', TICKS = 1300;
const FOOT = at(49, 57), HIGH = at(56, 57);

/** A match with four tanks before a cliff and a soldier behind them. */
async function open(options: object): Promise<{ match: HeadlessMatch; actions: ActionFactory; tanks: any[]; walker: any }> {
    const match = await startMatch(MAP, options), actions = new ActionFactory();
    new ActionFactoryReg().register(actions, match.game, undefined as any);
    match.reveal(0);
    return { match, actions, tanks: [55, 56, 57, 58].map((ry) => match.spawn('HTNK', 0, 45, ry)), walker: match.spawn('E1', 0, 42, 57) };
}
/** Plays as a player does, through the turns of the game, while the recorder listens. */
async function record(options: object): Promise<{ replay: Replay; hash: number; ground: string; steps: number }> {
    const { match, actions, tanks, walker } = await open(options), { game } = match, { breaches } = recordBreaches(match), queue = new ActionQueue(), replay = new Replay();
    Object.assign(replay, { gameId: 'headless', gameTimestamp: 1700000000, engineVersion: '0.85.0', modHash: '0', gameOpts: game.gameOpts });
    const turns = new SoloPlayTurnManager(game, game.getPlayerByName('one'), queue, undefined, new ReplayRecorder(game, replay));
    const order = (units: any[], orderType: OrderType, goal: { rx: number; ry: number }) => {
        const selection: any = actions.create(ActionType.SelectUnits), command: any = actions.create(ActionType.OrderUnits);
        queue.push(Object.assign(selection, { unitIds: units.map(({ id }) => id) }), Object.assign(command, { orderType, target: game.createTarget(undefined, tileAt(match, goal)) }));
    };
    turns.init();
    for (let tick = 0; tick <= TICKS; tick++) {
        if (tick === 5) {
            order(tanks, OrderType.ForceAttack, FOOT);
        }
        if (tick === 700) {
            order([walker], OrderType.Move, HIGH);
        }
        turns.doGameTurn(0);
    }
    replay.finish(TICKS);
    return { replay, hash: game.getHash(), ground: readGround(match), steps: breaches.length };
}
/** Plays a recording as fast as it goes, as after a jump forward. */
async function play(data: string): Promise<{ hash: number; ground: string; match: HeadlessMatch; walker: any }> {
    const replay = new Replay();
    replay.unserialize(data);
    const { match, actions, walker } = await open({ breakableTerrain: (replay.gameOpts as any).breakableTerrain }), turns = new ReplayTurnManager(match.game, replay, actions);
    turns.init();
    while (turns.doGameTurn(0)) { }
    return { match, hash: match.game.getHash(), ground: readGround(match), walker };
}
const readGround = ({ game }: HeadlessMatch) => game.map.tiles.getAll().map(({ z, rampType, landType }: any) => `${z}.${rampType}.${landType}`).join();

describe.skipIf(!hasGameFiles)('a recorded match in which a cliff falls', () => {
    test('plays again just as it was', async () => {
        const live = await record({ breakableTerrain: true }), data = live.replay.serialize(), warn = spyOn(console, 'warn');
        try {
            expect(live.steps).toBeGreaterThan(1);
            expect(live.replay.hashCheckpoints.length).toBeGreaterThan(3);
            const { hash, ground, match, walker } = await play(data);
            expect(hash).toBe(live.hash);
            expect(ground).toBe(live.ground);
            expect(warn.mock.calls.filter(([text]) => `${text}`.includes('Desync'))).toHaveLength(0);
            // The soldier has gone up over the new slope.
            expect(walker.tile.z).toBe(4);
            expect(match.game.breachTrait!.cuts).toHaveLength(1);
            // A recording that has lost the rule is noticed at once.
            const without = await play(data.replace(/^RULES .*\n/m, ''));
            expect(without.match.game.breachTrait).toBeUndefined();
            expect(without.hash).not.toBe(live.hash);
            expect(warn.mock.calls.filter(([text]) => `${text}`.includes('Desync')).length).toBeGreaterThan(0);
        }
        finally {
            warn.mockRestore();
        }
    }, 120000);
    test('keeps its cliffs when the match was played without the rule', async () => {
        const live = await record({}), { hash, ground, match } = await play(live.replay.serialize());
        expect(live.steps).toBe(0);
        expect(hash).toBe(live.hash);
        expect(ground).toBe(live.ground);
        expect(match.game.breachTrait).toBeUndefined();
    }, 120000);
});
