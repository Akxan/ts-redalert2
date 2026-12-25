import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { TheaterType } from '@/engine/TheaterType';
import { TerrainType } from '@/engine/type/TerrainType';
import type { FarAction } from '@/engine/vfx/core/VfxSignals';
import { VfxSystem, type MatchView } from '@/engine/vfx/core/VfxSystem';
import { MAX_LAMPS } from '@/engine/vfx/war/WarLight';
import { Trace, WarMap } from '@/engine/vfx/war/WarMap';
import { WarModule } from '@/engine/vfx/war/WarModule';
import { Relic } from '@/engine/vfx/war/warSprites';
import { EventType } from '@/game/event/EventType';
import { GameEventBus } from '@/game/GameEventBus';
import { HealthLevel } from '@/game/gameobject/unit/HealthLevel';
import { ShroudType } from '@/game/map/MapShroud';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality, PixelFilter, WeatherMode, type QualityTier } from '@/performance/quality/VisualQuality';
import { BoxedVar } from '@/util/BoxedVar';
import { createBuilding, createLighting, createMap, createScene } from './fixture';
import { createHouse, createPlayer, createTank } from './lifeFixture';

const TILE = 256;
const SIZE = 64;
const MIDDLE = (SIZE / 2) * TILE;
const NIGHT = { rain: 0, snowfall: 0, wetness: 0, snow: 0, kind: 3, intensity: 1 };
const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    const messages = errors.mock.calls.map((call) => call.join(' '));
    errors.mockClear();
    getVisualQuality().setDeviceTier(EffectsQuality.High);
    expect(messages).toEqual([]);
});

interface Options {
    tier?: QualityTier;
    theater?: TheaterType;
    /** Places of the players. Without them there are no old battlefields either, because those smoke. */
    starts?: { x: number; y: number }[];
}
/** A match with nothing but the war in it. The view is on the middle of the map, seen as in the game. */
function setUp({ tier = EffectsQuality.High, theater = TheaterType.Temperate, starts }: Options = {}) {
    getVisualQuality().setDeviceTier(tier);
    const world = createMap(SIZE, (rx) => ({ terrainType: rx < 6 ? TerrainType.Water : TerrainType.Clear }));
    const scene = createScene();
    scene.camera.position.set(MIDDLE, 0, MIDDLE);
    scene.camera.rotation.set(-Math.PI / 6, Math.PI / 4, 0, 'YXZ');
    scene.camera.updateMatrixWorld();
    const speed = { value: 2 };
    const system = new VfxSystem({
        map: world.map, theater, lighting: createLighting().source, scene, speed,
        settings: { weather: new BoxedVar(WeatherMode.Off), gore: new BoxedVar(true), screenShake: new BoxedVar(true), pixelFilter: new BoxedVar(PixelFilter.Off) },
    });
    const { ctx } = system;
    const war = new WarModule();
    system.add(war);
    const far: FarAction[] = [];
    ctx.signals.farAction.on((action) => void far.push({ ...action }));
    const events = new GameEventBus();
    const [me, enemy, locals] = [createPlayer(), createPlayer(), createPlayer()];
    const objects: any[] = [];
    const shroud = { isDark: false };
    system.connect({
        game: {
            events, currentTick: 0, map: { ...world.map, startingLocations: starts }, getWorld: () => ({ getAllObjects: () => objects, onObjectSpawned: { subscribe: () => { }, unsubscribe: () => { } } }), getCombatants: () => [me, enemy],
            mapShroudTrait: { getPlayerShroud: () => ({ getShroudType: () => (shroud.isDark ? ShroudType.Unexplored : ShroudType.Explored) }) },
        },
        localPlayer: me, imageFinder: { tryFind: () => undefined }, theater: { getPalette: () => undefined },
    } as unknown as MatchView);
    if (!starts) {
        (war.fields as any).fields.length = 0;
    }
    let now = 1000;
    const run = (seconds: number, fps = 30) => {
        for (let i = 0; i < Math.round(seconds * fps); i++) {
            system.update((now += 1000 / fps));
        }
    };
    run(0.1);
    return {
        ...world, system, ctx, war, far, events, me, enemy, locals, objects, shroud, speed, run,
        explode: (power = 1, x = MIDDLE, z = MIDDLE) => ctx.signals.blast.emit({ x, y: 20, z, power, kind: 'shell' }),
        burn: (size = 1, seconds = 30, x = MIDDLE, z = MIDDLE, isOily = true) => ctx.signals.fire.emit({ x, y: 20, z, size, seconds, isOily }),
        /** @param damage Per cent of its strength */
        hit: (target: any, attacker: any = enemy, damage = 20) => events.dispatch({
            type: EventType.InflictDamage, target, attacker: { player: attacker }, damageHitPoints: damage, currentHealth: 100 - damage, prevHealth: 100,
        } as any),
    };
}

describe('WarMap', () => {
    const pass = (map: WarMap, seconds: number, rain = 0) => {
        for (let i = 0; i < seconds * 10; i++) {
            map.update(0.1, rain);
        }
    };

    test('is worst in the middle of a fight and never more than full', () => {
        const map = new WarMap(64, 64);
        for (let i = 0; i < 40; i++) {
            map.add(Trace.Burn, 8000, 8000, 0.4, 1500);
        }
        expect(map.at(Trace.Burn, 8000, 8000)).toBeWithin(0.9, 1.0001);
        expect(map.at(Trace.Burn, 9000, 8000)).toBeLessThan(map.at(Trace.Burn, 8300, 8000));
        expect(map.at(Trace.Burn, 11000, 8000)).toBe(0);
        expect(map.at(Trace.Ash, 8000, 8000)).toBe(0);
    });

    test('calms down within a minute, while the ground keeps its scars for minutes', () => {
        const map = new WarMap(64, 64);
        map.add(Trace.Heat, 6000, 6000, 0.8, 1500);
        map.add(Trace.Burn, 6000, 6000, 0.8, 1500);
        pass(map, 1);
        expect(map.peak).toBeGreaterThan(0.6);
        expect([...map.areas].filter(Boolean)).toHaveLength(1);
        pass(map, 90);
        expect(map.at(Trace.Heat, 6000, 6000)).toBeLessThan(0.08);
        expect(map.at(Trace.Burn, 6000, 6000)).toBeGreaterThan(0.45);
        pass(map, 2400);
        expect(map.at(Trace.Burn, 6000, 6000)).toBe(0);
        expect([...map.areas].filter(Boolean)).toHaveLength(0);
    });

    test('loses its ash in the rain', () => {
        const [dry, wet] = [new WarMap(64, 64), new WarMap(64, 64)];
        for (const map of [dry, wet]) {
            map.add(Trace.Ash, 8000, 8000, 0.8, 1500);
        }
        pass(dry, 60);
        pass(wet, 60, 1);
        expect(wet.at(Trace.Ash, 8000, 8000)).toBeLessThan(0.3 * dry.at(Trace.Ash, 8000, 8000));
    });

    test('gets more tense the longer the war lasts', () => {
        const map = new WarMap(64, 64);
        expect(map.tension).toBe(0);
        for (let i = 0; i < 100; i++) {
            map.add(Trace.Heat, 8000, 8000, 0.1, 900);
        }
        const early = map.tension;
        for (let i = 0; i < 1000; i++) {
            map.add(Trace.Heat, 8000, 8000, 0.1, 900);
        }
        expect(early).toBeWithin(0.1, 0.4);
        expect(map.tension).toBeWithin(0.8, 1);
    });

    test('works on a map that is smaller than a cell', () => {
        const map = new WarMap(1, 1);
        map.add(Trace.Heat, 100, 100, 0.5, 900);
        pass(map, 1);
        expect(map.at(Trace.Heat, 100, 100)).toBeGreaterThan(0);
    });
});

describe('Smoke', () => {
    test('rises from a fire, bends with the wind and is gone some time after the fire', () => {
        const { war, ctx, run, burn } = setUp();
        ctx.wind.x = 200;
        burn(1, 10);
        run(8);
        const [plume] = (war.columns as any).plumes;
        const last = plume.count - 1;
        expect(plume.y[last] - plume.y[0]).toBeGreaterThan(700);
        expect(plume.x[last] - plume.x[0]).toBeGreaterThan(700);
        expect(plume.getRadius(last)).toBeGreaterThan(plume.getRadius(0));
        run(40);
        expect(war.columns.count).toBe(0);
    });

    test('is black above oil and paler above wood', () => {
        const { war, burn } = setUp();
        burn(1, 20);
        burn(1, 20, MIDDLE + 3000, MIDDLE, false);
        const [oil, wood] = (war.columns as any).plumes;
        expect(oil.soot[0]).toBe(1);
        expect(wood.soot[0]).toBeWithin(0.4, 0.85);
    });

    test('is pushed aside by explosions and comes back', () => {
        const { war, burn, run, explode } = setUp();
        burn(1, 60);
        run(8);
        const [plume] = (war.columns as any).plumes;
        const speed = () => Math.max(...plume.vx.slice(1, 6));
        const before = speed();
        explode(4, MIDDLE - 400);
        expect(speed()).toBeGreaterThan(before + 200);
        run(4);
        expect(speed()).toBeLessThan(before + 60);
    });

    test('shows how badly a building is damaged', () => {
        const { war, me, objects, run } = setUp();
        const healthTrait = { level: HealthLevel.Green };
        const house = createHouse(me, { healthTrait }, 32, 32);
        objects.push(house);
        run(3);
        expect(war.columns.count).toBe(0);
        healthTrait.level = HealthLevel.Yellow;
        run(4);
        const [light] = (war.columns as any).plumes;
        const [size, soot] = [light.getRadius(1), light.soot[1]];
        expect(soot).toBeLessThan(0.5);
        healthTrait.level = HealthLevel.Red;
        run(8);
        expect(war.columns.count).toBe(1);
        expect(light.soot[1]).toBeGreaterThan(soot + 0.4);
        expect(light.getRadius(1)).toBeGreaterThan(size);
        healthTrait.level = HealthLevel.Green;
        run(40);
        expect(war.columns.count).toBe(0);
    });

    test('comes down with the building and goes on above its ruin', () => {
        const { war, me, objects, run, burn } = setUp();
        const house = createHouse(me, { healthTrait: { level: HealthLevel.Red } }, 32, 32);
        objects.push(house);
        run(6);
        const [plume] = (war.columns as any).plumes;
        expect(plume.y[0]).toBeGreaterThan(150);
        house.isSpawned = false;
        burn(1.5, 20, plume.source.x, plume.source.z, false);
        run(4);
        expect(war.columns.count).toBe(1);
        expect(plume.y[0]).toBeLessThan(100);
    });

    test('fires close together share one column, and small ones have none', () => {
        const { war, burn } = setUp();
        burn(1, 20);
        burn(1, 20, MIDDLE + 200);
        burn(0.3, 20, MIDDLE + 3000);
        expect(war.columns.count).toBe(1);
        burn(1, 20, MIDDLE + 3000);
        expect(war.columns.count).toBe(2);
    });

    test('depends on the device', () => {
        const counts = ([EffectsQuality.Minimal, EffectsQuality.Low, EffectsQuality.Medium, EffectsQuality.Ultra] as const).map((tier) => {
            const { war, burn, run } = setUp({ tier });
            for (let i = 0; i < 60; i++) {
                burn(1, 30, 2000 + (i % 8) * 1500, 2000 + Math.floor(i / 8) * 1500);
            }
            run(1);
            return war.columns.count;
        });
        expect(counts).toEqual([0, 2, 5, 16]);
    });

    test('gets thinner in front of a unit', () => {
        const { war, burn, run, objects, me } = setUp();
        burn(1, 60);
        run(6);
        const [plume] = (war.columns as any).plumes;
        expect(plume.opacity).toBe(1);
        const tank = createTank(me);
        Object.assign(tank.position.worldPosition, { x: plume.x[6], y: 0, z: plume.z[6] });
        // On the screen a unit on the ground is behind smoke that is high above a place farther down.
        const down = (plume.y[6] / 6.97) * (256 / 30);
        tank.position.worldPosition.x -= down;
        tank.position.worldPosition.z -= down;
        objects.push(tank);
        run(2);
        expect(plume.opacity).toBeLessThan(0.8);
        objects.length = 0;
        run(2);
        expect(plume.opacity).toBe(1);
    });
});

describe('HeatHaze', () => {
    test('is only there where something burns, and only on fast devices', () => {
        const counts = ([EffectsQuality.Low, EffectsQuality.Medium, EffectsQuality.High, EffectsQuality.Ultra] as const).map((tier) => {
            const { war, burn, run } = setUp({ tier });
            run(1);
            expect(war.haze.count).toBe(0);
            for (let i = 0; i < 20; i++) {
                burn(1, 30, MIDDLE + (i % 5) * 40, MIDDLE + Math.floor(i / 5) * 40);
            }
            run(1);
            return war.haze.count;
        });
        expect(counts).toEqual([0, 0, 8, 8]);
    });

    test('rises from the barrel of a heavy gun until it has cooled down', () => {
        const { war, events, me, run } = setUp();
        const shoot = (damage: number) => events.dispatch({ type: EventType.WeaponFire, gameObject: createTank(me, {}, 32, 32), weapon: { rules: { damage } } } as any);
        shoot(15);
        run(0.6);
        expect(war.haze.count).toBe(0);
        shoot(90);
        run(0.6);
        expect(war.haze.count).toBe(1);
        run(3);
        expect(war.haze.count).toBe(0);
    });
});

describe('Relics', () => {
    test('are run over by vehicles and thrown by explosions', () => {
        const { war, ctx, me, objects, run, explode } = setUp();
        for (let i = 0; i < 5; i++) {
            war.relics.add(MIDDLE + i * 600, MIDDLE, Relic.Crate);
        }
        run(1);
        expect(war.relics.count).toBe(5);
        const tank = createTank(me, {}, 32, 32);
        objects.push(tank);
        run(0.5);
        expect(war.relics.count).toBe(4);
        explode(1, MIDDLE + 2400);
        expect(war.relics.count).toBe(3);
        expect(ctx.bodies.count).toBeGreaterThan(0);
    });

    test('are gone when somebody builds there', () => {
        const { war, run, place } = setUp();
        war.relics.add(MIDDLE + 100, MIDDLE + 100, Relic.Cross);
        war.relics.add(MIDDLE + 900, MIDDLE + 100, Relic.Cross);
        run(0.5);
        expect(war.relics.count).toBe(2);
        place(createBuilding(3), [[SIZE / 2, SIZE / 2]], true);
        run(0.5);
        expect(war.relics.count).toBe(1);
    });
});

describe('Old battlefields', () => {
    const starts = [{ x: 8, y: 8 }, { x: 56, y: 56 }];
    const places = (war: WarModule): { x: number; z: number; isMade: boolean }[] => (war.fields as any).fields;

    test('lie between the players and not next to them', () => {
        for (let i = 0; i < 8; i++) {
            const { war } = setUp({ starts });
            expect(war.fields.count).toBeGreaterThan(0);
            for (const { x, z } of places(war)) {
                for (const start of starts) {
                    expect(Math.hypot(x / TILE - start.x, z / TILE - start.y)).toBeGreaterThan(12);
                }
            }
            for (const start of starts) {
                expect(places(war).some(({ x, z }) => Math.hypot(x / TILE - start.x, z / TILE - start.y) < 20)).toBe(true);
            }
        }
    });

    test('are made when the camera comes near', () => {
        const { war, ctx, run } = setUp();
        const field = { x: 14 * TILE, z: 50 * TILE, isMade: false, isSmoking: true };
        places(war).push(field);
        run(1);
        expect(field.isMade).toBe(false);
        expect(war.relics.count).toBe(0);
        ctx.source.scene.camera.position.set(field.x, 0, field.z);
        run(1);
        expect(field.isMade).toBe(true);
        expect(war.map.at(Trace.Burn, field.x, field.z)).toBeGreaterThan(0.2);
        expect(war.relics.count).toBeGreaterThan(3);
        // It has been smouldering for a while.
        expect(war.columns.count).toBe(1);
        expect((war.columns as any).plumes[0].count).toBeGreaterThan(15);
    });

    test('are left out on the moon and on the weakest devices', () => {
        expect(setUp({ starts, theater: TheaterType.Lunar }).war.fields.count).toBe(0);
        const { war, run } = setUp({ starts, tier: EffectsQuality.Minimal });
        run(2);
        expect(war.relics.count).toBe(0);
        expect(war.map.peak).toBe(0);
    });
});

describe('WarLight', () => {
    const shown = (war: WarModule) => (war.light as any).layer.count > 0;

    test('is only drawn when there is something to light up', () => {
        const { war, run, explode } = setUp();
        run(1);
        expect(shown(war)).toBe(false);
        explode(3);
        run(0.1);
        expect(shown(war)).toBe(true);
        run(200);
        expect(war.map.peak).toBeLessThan(0.04);
    });

    test('keeps the strongest explosions when there are too many', () => {
        const { war } = setUp();
        const color = new THREE.Vector3(1, 1, 1);
        for (let i = 0; i < 20; i++) {
            war.light.flash(i, 0, 1000, color, 1, (i + 1) / 100);
        }
        const lamps: any[] = (war.light as any).lamps;
        expect(lamps).toHaveLength(MAX_LAMPS);
        expect(Math.min(...lamps.map((lamp) => lamp.strength))).toBeGreaterThan(0.12);
    });

    /** How bright the red of the ground is in the middle of the view, as the shader works it out, in every frame of a screen with 60 pictures per second. */
    const watch = ({ war, run }: ReturnType<typeof setUp>, seconds: number) => Array.from({ length: seconds * 60 }, () => {
        run(1 / 60, 60);
        const { count, places, colors } = war.light as any;
        return places.slice(0, count.value).reduce((sum: number, { x, y, z }: THREE.Vector3, i: number) =>
            sum + colors[i].x * Math.max(0, 1 - Math.hypot(MIDDLE - x, MIDDLE - y) * z) ** 2, 1) as number;
    });
    /** The greatest change from one frame to the next, and how often it gets brighter by more than anybody would miss. */
    const judge = (seen: readonly number[]) => {
        const steps = seen.slice(1).map((now, i) => now / seen[i] - 1);
        return { worst: Math.max(...steps.map(Math.abs)), rises: steps.filter((step) => step > 0.004).length };
    };

    test('of an explosion fades without going up and down, or the ground around it flickers', () => {
        for (const power of [1.3, 2, 4]) {
            const scene = setUp();
            scene.explode(power);
            const seen = watch(scene, 2), { worst, rises } = judge(seen);
            expect(seen[0]).toBeGreaterThan(1.25);
            expect(seen.at(-1)).toBeLessThan(1.001);
            // It went up again 5 to 7 times, and jumped by up to 9 % from one frame to the next.
            expect(rises).toBe(0);
            expect(worst).toBeLessThan(0.03);
        }
    });

    test('of a star shell wavers softly', () => {
        const scene = setUp();
        scene.war.flares.launch();
        const [flare] = (scene.war.flares as any).flares;
        Object.assign(flare, { x: MIDDLE, z: MIDDLE });
        scene.run(1);
        const seen = watch(scene, 4);
        expect(Math.min(...seen)).toBeGreaterThan(1.2);
        expect(judge(seen).worst).toBeLessThan(0.01);
    });
});

describe('The front', () => {
    test('is heard and seen from one side of the map again and again', () => {
        const { ctx, war, far, run } = setUp();
        let brightest = 0;
        for (let i = 0; i < 90 * 10; i++) {
            run(0.1);
            brightest = Math.max(brightest, war.light.glow.x);
        }
        const guns = far.filter(({ kind }) => kind === 'gun');
        expect(guns.length).toBeGreaterThan(2);
        expect(brightest).toBeGreaterThan(0.02);
        const angles = guns.map(({ x, z }) => Math.atan2(z - MIDDLE, x - MIDDLE));
        for (const { x, z, strength } of guns) {
            expect(Math.hypot(x - MIDDLE, z - MIDDLE) / TILE).toBeWithin(36, 66);
            expect(strength).toBeWithin(0, 1.0001);
        }
        const [first] = angles;
        expect(angles.every((angle) => Math.cos(angle - first) > 0.4)).toBe(true);
        expect(ctx.source.scene.camera.position.x).toBe(MIDDLE);
    });

    test('sends a formation over the map now and then, and only shadows of it', () => {
        const { war, far, run, ctx } = setUp();
        run(75);
        expect(far.some(({ kind }) => kind === 'planes')).toBe(true);
        expect(war.overflight.isUnderway).toBe(true);
        run(45);
        expect(war.overflight.isUnderway).toBe(false);
        expect(ctx.bodies.count).toBe(0);
    });

    test('lights the night with star shells that sink and burn out', () => {
        const { war, run } = setUp();
        for (let i = 0; i < 5; i++) {
            war.flares.launch();
        }
        expect(war.flares.count).toBe(2);
        const [flare] = (war.flares as any).flares;
        const height = flare.y;
        run(5);
        expect(flare.y).toBeLessThan(height - 100);
        run(20);
        expect(war.flares.count).toBe(0);
    });
});

describe('Bases', () => {
    test('raise the alarm as long as somebody shoots at them', () => {
        const { war, me, enemy, objects, run, hit } = setUp();
        const house = createHouse(me, { rules: {} }, 32, 32);
        objects.push(house);
        run(1);
        hit(house, me);
        run(1);
        expect(war.alarm.count).toBe(0);
        hit(house, enemy);
        run(1);
        expect(war.alarm.count).toBe(1);
        run(14);
        expect(war.alarm.count).toBe(0);
    });

    test('call the harder the worse the attack is', () => {
        const { war, me, objects, run, hit } = setUp();
        const houses = [26, 29, 32, 35, 38].map((at) => createHouse(me, {}, at, at));
        objects.push(...houses);
        run(1);
        hit(houses[2], undefined, 5);
        run(0.6);
        expect(war.alarm.count).toBe(1);
        hit(houses[2], undefined, 50);
        run(0.6);
        expect(war.alarm.count).toBe(5);
    });

    test('leave houses of the locals, walls and wrecks alone', () => {
        const { war, me, locals, objects, run, hit } = setUp();
        const house = createHouse(locals, {}, 32, 32);
        objects.push(house, createHouse(me, { rules: { wall: true } }, 30, 30), createHouse(me, { isSpawned: false }, 34, 34));
        hit(house);
        objects.slice(1).forEach((other) => hit(other));
        run(1);
        expect(war.alarm.count).toBe(0);
    });

    test('sweep the ground with searchlights at night', () => {
        const { war, ctx, me, objects, run } = setUp();
        objects.push(...[20, 28, 36, 44].map((at) => createHouse(me, {}, at, at)));
        run(2);
        expect(war.searchlights.count).toBe(0);
        Object.assign(ctx.weather, NIGHT);
        run(2);
        expect(war.searchlights.count).toBeWithin(1, 5);
        Object.assign(ctx.weather, { kind: 0, intensity: 0 });
        run(3);
        expect(war.searchlights.count).toBe(0);
    });

    test('lose dust and crumbs when something explodes near by', () => {
        const { ctx, me, objects, run, war } = setUp();
        run(1);
        const before = ctx.particles.count;
        war.tremor.shake(MIDDLE, 0, MIDDLE, 1.5);
        expect(ctx.particles.count).toBe(before);
        objects.push(createHouse(me, {}, 34, 34));
        run(0.5);
        war.tremor.shake(MIDDLE, 0, MIDDLE, 1.5);
        const after = ctx.particles.count;
        expect(after).toBeGreaterThan(before);
        war.tremor.shake(MIDDLE, 0, MIDDLE, 1.5);
        expect(ctx.particles.count).toBe(after);
    });
});

describe('A shock', () => {
    test('goes out from heavy guns only', () => {
        const { ctx, events, me, shroud } = setUp();
        const strengths: number[] = [];
        ctx.signals.shock.on(({ strength }) => void strengths.push(strength));
        const shoot = (gameObject: any, damage: number) => events.dispatch({ type: EventType.WeaponFire, gameObject, weapon: { rules: { damage } } } as any);
        const tank = createTank(me, {}, 32, 32);
        shoot(tank, 25);
        shoot({ ...tank, isVehicle: () => false }, 90);
        expect(strengths).toEqual([]);
        shoot(tank, 75);
        shoot(tank, 400);
        expect(strengths).toEqual([0.5, 1]);
        shroud.isDark = true;
        shoot(tank, 400);
        expect(strengths).toHaveLength(2);
    });

    test('makes the lamps of a base flicker, a weak one does not', () => {
        const { war, me, objects, run } = setUp();
        const house = createHouse(me, {}, 34, 34);
        objects.push(house);
        run(0.5);
        const watch = (power: number) => {
            war.tremor.shake(MIDDLE, 0, MIDDLE, power);
            const seen = new Set<number>();
            for (let i = 0; i < 90; i++) {
                run(1 / 30);
                seen.add(war.tremor.getLamp(house));
            }
            expect(war.tremor.getLamp(house)).toBe(1);
            return seen.size;
        };
        expect(watch(0.6)).toBe(1);
        expect(watch(1.5)).toBe(2);
    });
});

describe('Crows', () => {
    test('fly up out of the trees at the first shell only', () => {
        const { war, run, explode, place } = setUp();
        const tree: any = { isTerrain: () => true, isBuilding: () => false, isOverlay: () => false, name: 'TREE01' };
        for (let i = 0; i < 40; i++) {
            place({ ...tree }, [[28 + (i % 8), 28 + Math.floor(i / 8)]], true);
        }
        explode(1);
        const { count } = war.crows;
        expect(count).toBeWithin(2, 17);
        run(1);
        explode(1);
        expect(war.crows.count).toBe(count);
        run(20);
        expect(war.crows.count).toBe(0);
    });
});

describe('WarModule', () => {
    test('survives a long battle and gives everything back', () => {
        const { system, war, ctx, objects, me, enemy, run, explode, burn, hit, events } = setUp();
        const houses = [24, 30, 36].map((at) => createHouse(at > 30 ? enemy : me, {}, at, at));
        objects.push(...houses, createTank(me), createTank(enemy));
        for (let i = 0; i < 60; i++) {
            const at = MIDDLE + (i % 7) * 400 - 1200;
            explode(0.3 + (i % 5), at, MIDDLE);
            burn(1 + (i % 3), 6, at, MIDDLE + 500);
            hit(houses[i % 3]);
            events.dispatch({ type: EventType.WeaponFire, gameObject: objects[3], weapon: { rules: { damage: 90 } } } as any);
            Object.assign(ctx.weather, i % 20 > 10 ? NIGHT : { kind: 0, intensity: 0 });
            if (i === 40) {
                objects.forEach((object) => (object.isSpawned = false));
            }
            run(1, 20);
        }
        expect(war.map.tension).toBeGreaterThan(0.05);
        const drawn = ctx.root.children.length;
        system.dispose();
        expect(ctx.root.children.length).toBeLessThan(drawn);
    });

    test('stays bounded while the tab is hidden', () => {
        const { war, explode, burn } = setUp();
        for (let i = 0; i < 3000; i++) {
            explode(1.5);
            burn(1, 30, (i % 60) * TILE, MIDDLE);
        }
        expect(war.columns.count).toBeLessThan(21);
        expect((war.cinders as any).fires.length).toBeLessThan(50);
        expect((war.light as any).lamps.length).toBeLessThan(MAX_LAMPS + 1);
    });

    test('does next to nothing on the weakest devices', () => {
        const { war, far, objects, me, run, explode, burn, hit } = setUp({ tier: EffectsQuality.Minimal });
        const house = createHouse(me, {}, 32, 32);
        objects.push(house);
        explode(4);
        burn(2);
        hit(house);
        run(60);
        expect(far).toHaveLength(0);
        expect([war.columns.count, war.alarm.count, war.searchlights.count, war.crows.count, war.flares.count]).toEqual([0, 0, 0, 0, 0]);
        expect((war.light as any).layer.count).toBe(0);
        expect((war.scars as any).layers.size).toBe(0);
    });

    test('follows a change of the quality in the middle of a match', () => {
        const { war, burn, run } = setUp({ tier: EffectsQuality.Ultra });
        for (let i = 0; i < 12; i++) {
            burn(1, 60, 2000 + (i % 4) * 2000, 2000 + Math.floor(i / 4) * 2000);
        }
        run(1);
        expect(war.columns.count).toBe(12);
        getVisualQuality().setDeviceTier(EffectsQuality.Low);
        run(1);
        expect(war.columns.count).toBe(2);
    });

    test('notices nothing of a fight under the shroud', () => {
        const { war, shroud, events, me, run } = setUp();
        shroud.isDark = true;
        for (let i = 0; i < 50; i++) {
            events.dispatch({ type: EventType.WeaponFire, gameObject: createTank(me), weapon: { rules: { damage: 90 } } } as any);
        }
        run(1);
        expect(war.map.peak).toBe(0);
        expect(war.map.tension).toBe(0);
    });
});
