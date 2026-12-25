import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { StormModule } from '@/engine/vfx/storm/StormModule';
import { EventType } from '@/game/event/EventType';
import { GameEventBus } from '@/game/GameEventBus';
import { SuperWeaponType } from '@/game/type/SuperWeaponType';
import { PixelFilter, WeatherMode } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { EventDispatcher } from '@/util/event';
import { createLighting, createMap, createScene } from './fixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => errors.mockClear());

describe('lightning storm', () => {
    test('is over in the classic view when it is over in the match, and does not come back with the 3D view', () => {
        const { map } = createMap(24), events = new GameEventBus(), storm = new StormModule();
        const system = new VfxSystem({
            map, theater: TheaterType.Temperate, lighting: createLighting().source, scene: createScene(), speed: { value: 2 },
            settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
        });
        Object.assign(system.ctx, { lamps: { add: () => { } } });
        system.add(storm);
        system.connect({
            game: {
                events, map, rules: { general: { flightLevel: 1500, lightningStorm: { deferment: 60, duration: 150, cellSpread: 10 } } },
                getWorld: () => ({ getAllObjects: () => [], onObjectSpawned: new EventDispatcher<any, any>() }),
            },
        } as unknown as MatchView);
        let time = 1000;
        const run = (seconds: number) => {
            for (let i = 0; i < seconds * 20; i++) {
                system.update(time += 50);
            }
        };
        run(0.1);
        events.dispatch({ type: EventType.SuperWeaponActivate, target: SuperWeaponType.LightningStorm } as never);
        expect(storm['warning']).toBeGreaterThan(0);
        // It broke loose in the 3D view, then the player went back to the classic one.
        storm['open']({ rx: 12, ry: 12 });
        storm['warning'] = 3;
        storm['gloom'] = 1;
        run(30);
        expect(storm['storms']).toHaveLength(0);
        expect(storm['warning']).toBe(0);
        expect(storm['gloom']).toBe(0);
        expect(errors.mock.calls).toEqual([]);
        system.dispose();
    });
});
