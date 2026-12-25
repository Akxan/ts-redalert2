import { describe, expect, test } from 'bun:test';
import { OrderType } from '@/game/order/OrderType';
import { hasGameFiles, startMatch } from './headlessMatch';

describe.skipIf(!hasGameFiles)('a rocket on its ramp', () => {
    test('can be shot in the tick in which its launcher is warped away', async () => {
        const { game, spawn, order, step, reveal } = await startMatch('mp03t4.map', {}, {}, {});
        const launcher = spawn('V3', 0, 60, 60), target = spawn('GAPOWR', 1, 70, 60);
        reveal(0);
        step(1);
        order([launcher], OrderType.Attack, target.tile, target);
        for (let i = 0; i < 300 && !launcher.airSpawnTrait.missileLaunches.length; i++) {
            step(1);
        }
        const [{ missile }] = launcher.airSpawnTrait.missileLaunches;
        game.destroyObject(missile, { player: target.owner });
        expect(() => launcher.warpedOutTrait.setActive(true, true, game)).not.toThrow();
        expect(() => step(20)).not.toThrow();
        expect(launcher.isDestroyed).toBeFalse();
    });
});
