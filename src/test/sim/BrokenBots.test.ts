import { afterAll, describe, expect, spyOn, test } from 'bun:test';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import { hasGameFiles, startMatch } from './headlessMatch';

/** Starts a match in which the older computer player of the game is played by the test. */
async function startWith(play: (bot: any, tick: number) => void) {
    class SupalosaBot {
        constructor(readonly name: string) { }
        actionsApi: any;
        setGameApi() { }
        setActionsApi(actions: any) { this.actionsApi = actions; }
        setProductionApi() { }
        setLogger() { }
        setDebugMode() { }
        onGameStart() { }
        onGameEvent() { }
        onGameTick(api: any) { play(this, api.getCurrentTick()); }
    }
    return startMatch('mp03t4.map', { aiPlayers: [{ difficulty: 1, countryId: 0, colorId: 2, startPos: 1, teamId: 1 }] as any, humanPlayers: [{ name: 'one', countryId: 0, colorId: 0, startPos: 0, teamId: 0 }] }, { SupalosaBot });
}

describe.skipIf(!hasGameFiles)('a computer player that does something wrong', () => {
    const complaints = spyOn(console, 'error').mockImplementation(() => { });
    afterAll(() => complaints.mockRestore());

    test('does not end the match with an order that cannot be carried out', async () => {
        const { game, step } = await startWith(({ actionsApi }, tick) => tick === 2 && actionsApi.activateSuperWeapon(SuperWeaponType.ChronoSphere, { rx: 60, ry: 60 }));
        const player = game.getCombatants().find(({ isAi }: any) => isAi) as any;
        const sphere = game.createSuperWeapon([...game.rules.superWeaponRules.values()].find(({ type }: any) => type === SuperWeaponType.ChronoSphere)!.name, player, true);
        player.superWeaponsTrait.add(sphere);
        expect(() => step(10)).not.toThrow();
        expect(game.currentTick).toBe(10);
        expect(complaints).toHaveBeenCalledTimes(1);
    });
    test('may lose its thread, and the others play on', async () => {
        complaints.mockClear();
        const { game, step } = await startWith(() => { throw new Error('Lost'); });
        expect(() => step(10)).not.toThrow();
        expect(game.currentTick).toBe(10);
        expect(complaints).toHaveBeenCalledTimes(1);
    });
});
