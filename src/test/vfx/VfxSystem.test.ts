import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { EventType } from '@/game/event/EventType';
import { GameEventBus } from '@/game/GameEventBus';
import { TheaterType } from '@/engine/TheaterType';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import type { VfxModule } from '@/engine/vfx/core/VfxContext';
import { createLighting, createMap, createScene } from './fixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => errors.mockClear());

function createSystem() {
    const world = createMap(4);
    const lighting = createLighting();
    const speed = { value: 2 };
    const events = new GameEventBus();
    const system = new VfxSystem({
        map: world.map, theater: TheaterType.Temperate, lighting: lighting.source, scene: createScene(), speed,
        settings: { weather: new BoxedVar(WeatherMode.Random), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    const match = { game: { events, getWorld: () => ({ getAllObjects: () => [] }) } } as unknown as MatchView;
    return { system, world, lighting, speed, events, match };
}

describe('VfxSystem', () => {
    test('an error in one module switches only that module off', () => {
        const { system, events, match } = createSystem();
        const calls: string[] = [];
        const broken: VfxModule = {
            name: 'broken', init: () => { }, connect: (world) => world.on(EventType.WeaponFire, () => { throw new Error('boom'); }),
            update: () => calls.push('broken'), dispose: () => calls.push('broken disposed'),
        };
        const healthy: VfxModule = {
            name: 'healthy', init: () => { }, connect: (world) => world.on(EventType.WeaponFire, () => calls.push('fire')),
            update: () => calls.push('healthy'),
        };
        system.add(broken);
        system.add(healthy);
        system.connect(match);
        system.update(1000);
        expect(calls.splice(0)).toEqual(['broken', 'healthy']);
        events.dispatch({ type: EventType.WeaponFire });
        events.dispatch({ type: EventType.WeaponFire });
        system.update(1016);
        expect(calls).toEqual(['broken disposed', 'fire', 'fire', 'healthy']);
        expect(errors).toHaveBeenCalledTimes(1);
        system.dispose();
        expect(calls.filter((call) => call === 'broken disposed')).toHaveLength(1);
    });

    test('an error in the core hides the effects and never reaches the match', () => {
        const { system } = createSystem();
        system.update(1000);
        (system.ctx.particles as any).update = () => { throw new Error('boom'); };
        expect(() => system.update(1016)).not.toThrow();
        expect(system.get3DObject().visible).toBe(false);
        expect(() => system.update(1032)).not.toThrow();
        expect(errors).toHaveBeenCalledTimes(1);
    });

    test('stands still while the match is paused and follows its speed', () => {
        const { system, speed } = createSystem();
        const steps: number[] = [];
        system.add({ name: 'clock', init: () => { }, update: ({ dt }) => steps.push(dt) });
        system.update(1000);
        system.update(1020);
        speed.value = Number.EPSILON;
        system.update(1040);
        speed.value = 4;
        system.update(1060);
        system.update(99999);
        expect(steps[0]).toBe(0);
        expect(steps[1]).toBeCloseTo(0.02, 5);
        expect(steps[2]).toBe(0);
        expect(steps[3]).toBeGreaterThan(0.02);
        expect(steps[4]).toBeLessThan(0.1);
    });

    test('leaves no listeners behind', () => {
        const { system, world, lighting, events, match } = createSystem();
        let calls = 0;
        system.add({
            name: 'listener', init: () => { }, connect: (view) => {
                view.on(EventType.ObjectDestroy, () => calls++);
                view.onDispose(() => calls += 100);
            },
        });
        system.connect(match);
        events.dispatch({ type: EventType.ObjectDestroy });
        system.dispose();
        events.dispatch({ type: EventType.ObjectDestroy });
        expect(calls).toBe(101);
        expect(world.listeners.size).toBe(0);
        expect(lighting.listeners.size).toBe(0);
    });
});

describe('effect sources', () => {
    test('never use the random source of the match', () => {
        const root = path.join(import.meta.dir, '../../engine/vfx');
        const files = (readdirSync(root, { recursive: true }) as string[]).filter((file) => file.endsWith('.ts'));
        expect(files.length).toBeGreaterThan(10);
        for (const file of files) {
            const source = readFileSync(path.join(root, file), 'utf8');
            expect({ file, match: source.match(/generateRandom\w*|\bprng\b|\bPrng\b/)?.[0] }).toEqual({ file, match: undefined });
        }
    });
});
