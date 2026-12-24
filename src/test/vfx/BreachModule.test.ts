import { describe, expect, test } from 'bun:test';
import { BreachModule } from '@/engine/vfx/breach/BreachModule';
import type { VfxContext, VfxWorld } from '@/engine/vfx/core/VfxContext';
import { TerrainType } from '@/engine/type/TerrainType';
import { EventType } from '@/game/event/EventType';

describe('rock that breaks', () => {
    test('raises no dust below the shroud', () => {
        const bursts: number[] = [], listeners = new Map<EventType, (event: any) => void>();
        const ground = { width: 8, height: 8, groundY: () => 0, surfaceAt: () => 0 };
        const kit = { dust: {}, chip: {}, surfaceRow: () => 0, burst: (_type: unknown, _count: number, x: number) => bursts.push(x) };
        const module = new BreachModule();
        module.init({ ground, kit, palette: { row: () => 0 }, amount: (count: number) => count } as unknown as VfxContext);
        module.connect({ on: (type: EventType, listener: (event: any) => void) => listeners.set(type, listener), isRevealed: (x: number) => x < 512 } as unknown as VfxWorld);
        for (const rx of [1, 4]) {
            const tile = { rx, ry: 2 };
            listeners.get(EventType.RockDamage)!({ tile, stage: 2 });
            listeners.get(EventType.TerrainBreach)!({ cells: [{ tile, before: { z: 4 }, after: { z: 0, terrainType: TerrainType.Rubble } }] });
        }
        expect(bursts).toEqual([384, 384, 384]);
        module.dispose();
    });
});
