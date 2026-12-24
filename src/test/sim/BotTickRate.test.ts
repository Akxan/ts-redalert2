import { expect, test } from 'bun:test';
import { GameApi } from '@/game/api/GameApi';
import { GameSpeed } from '@/game/GameSpeed';
import { BoxedVar } from '@/util/BoxedVar';

test('a bot gets the same tick rate in the match and in its recording, whatever pace the player chooses on the way', () => {
    const speed = new BoxedVar(GameSpeed.computeGameSpeed(4));
    const api = new GameApi({ speed, gameOpts: { gameSpeed: 4 }, rules: {}, map: {} }, true);
    expect(api.getTickRate()).toBe(30);
    for (const other of [GameSpeed.computeGameSpeed(6), Number.EPSILON]) {
        speed.value = other;
        expect(api.getTickRate()).toBe(30);
    }
});
