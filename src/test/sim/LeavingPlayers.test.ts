import { describe, expect, test } from 'bun:test';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { ActionType } from '@/game/action/ActionType';
import { GameStatus } from '@/game/Game';
import { OrderType } from '@/game/order/OrderType';
import { hasGameFiles, type HeadlessMatch, startMatch } from './headlessMatch';

const LAND = { size: 60, starts: [{ x: 40, y: 62 }, { x: 82, y: 58 }, { x: 60, y: 85 }] };
/** Two allies and their enemy, who begin with one vehicle each. */
async function startThree(gameMode = 1) {
    const humanPlayers = ['one', 'two', 'three'].map((name, i) => ({ name, countryId: 0, colorId: i, startPos: i, teamId: Number(i === 2) }));
    const match = await startMatch('mp03t4.map', { gameMode, humanPlayers }, {}, LAND);
    return { ...match, players: match.game.getCombatants() as any[] };
}
/** Waits until something is so. */
function wait({ step }: HeadlessMatch, isSo: () => boolean): void {
    for (let i = 0; i < 300 && !isSo(); i++) {
        step(1);
    }
    expect(isSo()).toBeTrue();
}

describe.skipIf(!hasGameFiles)('a player who loses or leaves', () => {
    /** A wounded soldier of one ally in the hospital of the other. */
    async function sendToHospital() {
        const match = await startThree(), hospital = match.spawn('CAHOSP', 0, 70, 70), soldier = match.spawn('E1', 1, 70, 74);
        soldier.healthTrait.health = 40;
        match.step(1);
        match.order([soldier], OrderType.Occupy, hospital.tile, hospital);
        wait(match, () => !!soldier.limboData);
        match.game.removeAllPlayerAssets(match.players[1]);
        expect(soldier.isDestroyed).toBeTrue();
        return { ...match, hospital };
    }
    test('leaves no patient behind who ends the match in the hospital of his ally', async () => {
        const match = await sendToHospital(), { hospital, spawn, step, order } = match;
        expect(() => step(100)).not.toThrow();
        const next = spawn('E1', 0, 70, 74);
        next.healthTrait.health = 40;
        order([next], OrderType.Occupy, hospital.tile, hospital);
        wait(match, () => next.healthTrait.health === 100 && next.isSpawned);
    });
    test('does not keep that hospital from being destroyed', async () => {
        const { game, hospital } = await sendToHospital();
        expect(() => game.destroyObject(hospital)).not.toThrow();
    });

    test('leaves no tank behind that still waits for his drone and is safe from all others', async () => {
        const match = await startThree(), { game, spawn, order, step, reveal, players } = match;
        const tank = spawn('MTNK', 0, 70, 70), leap = (owner: number) => {
            const drone = spawn('DRON', owner, 73, 70);
            step(1);
            order([drone], OrderType.Attack, tank.tile, tank);
            wait(match, () => !!drone.limboData);
            return drone;
        };
        game.alliances.breakAlliance(players[0], players[1]);
        [1, 2].forEach(reveal);
        leap(1);
        game.removeAllPlayerAssets(players[1]);
        step(20);
        expect(tank.parasiteableTrait.isInfested()).toBeFalse();
        // The third player has moved up to the place of the one who left.
        const drone = leap(1);
        wait(match, () => tank.parasiteableTrait.getParasite() === drone);
    });
    describe('in a team that shares what is left', () => {
        const TEAMS = 9;
        async function startTeams() {
            const match = await startThree(TEAMS), factory = new ActionFactory();
            new ActionFactoryReg().register(factory, match.game, undefined as any);
            match.step(1);
            const leave = (player: any, type: ActionType) => Object.assign(factory.create(type) as any, { player }).process();
            return { ...match, leave };
        }
        test('leaves his money once, also when his line is lost after he resigned', async () => {
            const { players: [friend, leaver], leave } = await startTeams(), { credits } = friend;
            leave(leaver, ActionType.ResignGame);
            expect(friend.credits).toBe(credits + leaver.credits);
            leave(leaver, ActionType.DropPlayer);
            leave(leaver, ActionType.ResignGame);
            expect(friend.credits).toBe(credits + leaver.credits);
        });
        test('leaves nothing to an ally who went a moment before, so that the match ends', async () => {
            const { game, players: [first, second], leave, step } = await startTeams();
            leave(first, ActionType.ResignGame);
            expect(first.getOwnedObjects(true)).toBeEmpty();
            leave(second, ActionType.ResignGame);
            step(20);
            expect([first.defeated, second.defeated]).toEqual([true, true]);
            expect(game.status).toBe(GameStatus.Ended);
        });
    });
});
