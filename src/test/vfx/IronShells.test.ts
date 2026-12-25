import { describe, expect, test } from 'bun:test';
import type { VfxWorld } from '@/engine/vfx/core/VfxContext';
import type { IronContext } from '@/engine/vfx/iron/IronContext';
import { Shells } from '@/engine/vfx/iron/Shells';

/** A tank below the curtain that no model shows, as in the classic view. */
function createTank() {
    const tank = { id: 1, isSpawned: true, isDestroyed: false, ticks: 30, invulnerableTrait: { isActive: () => tank.ticks > 0, getTicksLeft: () => tank.ticks, ticksLeft: 30 } };
    return tank;
}

describe('iron of the curtain', () => {
    test('is forgotten when it runs out while nobody sees it', () => {
        const tank = createTank(), shed: unknown[] = [];
        const shells = new Shells({ models: { find: () => undefined }, source: { speed: { value: 1 } } } as unknown as IronContext,
            { scan: { vehicles: [tank], buildings: [], aircraft: [], infantry: [] }, isRevealed: () => true } as unknown as VfxWorld);
        shells.onShed = (guard) => shed.push(guard.thing);
        const run = (seconds: number) => {
            for (let i = 0; i < seconds * 20; i++) {
                shells.update({ dt: 0.05, realDt: 0.05, time: 0 } as never);
            }
        };
        run(1);
        expect(shells.guards.size).toBe(1);
        tank.ticks = tank.invulnerableTrait.ticksLeft = 0;
        run(1);
        expect(shells.guards.size).toBe(0);
        expect(shed).toEqual([tank]);
    });
});
