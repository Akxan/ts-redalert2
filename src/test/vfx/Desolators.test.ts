import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import type { VfxContext } from '@/engine/vfx/core/VfxContext';
import { Desolators } from '@/engine/vfx/radiation/Desolators';
import type { PoisonParticles } from '@/engine/vfx/radiation/poisonParticles';
import { landPoison } from '@/engine/vfx/terrain/paint/LandPoison';
import { StanceType } from '@/game/gameobject/infantry/StanceType';

let glow = 0;
const glowing = spyOn(landPoison, 'glowAt').mockImplementation(() => glow), rings = spyOn(landPoison, 'ring').mockImplementation(() => { });
afterEach(() => rings.mockClear());

describe('a soldier who poisons the land', () => {
    test('sends out one shock each time he does it, however long the light takes to well up', () => {
        const shocks: number[] = [];
        const ctx = { random: { range: (from: number) => from }, view: { contains: () => false }, signals: { corrode: { emit: ({ strength }: { strength: number }) => shocks.push(strength) } } };
        const soldier = { isSpawned: true, stance: StanceType.None, primaryWeapon: { rules: { isRadBeam: true } }, position: { worldPosition: { x: 0, y: 0, z: 0 } } };
        const desolators = new Desolators(ctx as unknown as VfxContext, {} as PoisonParticles, () => true);
        const run = (seconds: number, perSecond: number) => {
            for (let i = 0; i < seconds * 60; i++) {
                glow = Math.min(1, Math.max(0, glow + perSecond / 60));
                desolators.update(1 / 60, [soldier]);
            }
        };
        run(1, 0);
        soldier.stance = StanceType.Deployed;
        run(4, 1.4);
        expect(shocks).toHaveLength(1);
        run(4, -0.1);
        expect(shocks).toHaveLength(1);
        run(2, 1.4);
        expect(shocks).toHaveLength(2);
        glowing.mockRestore();
        rings.mockRestore();
    });
});
