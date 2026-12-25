import { afterEach, describe, expect, test } from 'bun:test';
import { EventType } from '@/game/event/EventType';
import { TerrainType } from '@/engine/type/TerrainType';
import { EffectsQuality, getQualityProfile, type QualityTier } from '@/performance/quality/VisualQuality';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { Color } from '@/util/Color';
import { Fluid } from '@/engine/vfx/core/Terrain';
import type { Clatter } from '@/engine/vfx/core/VfxSignals';
import type { FallingCraft } from '@/engine/vfx/wreck/damage/CrashTrails';
import { Crowding } from '@/engine/vfx/wreck/death/Crowding';
import { getStrength } from '@/engine/vfx/wreck/fire/GroundFires';
import { WheelKind } from '@/engine/vfx/wreck/pieces/RollingWheels';
import { Schedule } from '@/engine/vfx/wreck/Schedule';
import type { WreckTools } from '@/engine/vfx/wreck/WreckTools';
import { createBuilding } from './fixture';
import { createHouse, createObject, createWreckScene, expectNoErrors, restoreQuality, TILE } from './wreckFixture';

afterEach(() => {
    restoreQuality();
    expectNoErrors();
});
const X = 12.5 * TILE;
const Z = 12.5 * TILE;
const TANK = { imageName: 'tank', isVoxel: true, remapable: true, turretName: 'tanktur', barrelName: 'tankbarl' };
const BLUE = new Color(0, 0, 200);
const water = { spec: () => ({ terrainType: TerrainType.Water }) };
const createTank = (extra = {}) => ({
    x: X, y: 0, z: Z, direction: 0, size: 1, undercarriage: 'tracks' as const, look: TANK, color: BLUE, hasBlast: true, ...extra,
});

describe('Schedule', () => {
    test('runs everything once at its time', () => {
        const schedule = new Schedule();
        const log: string[] = [];
        schedule.after(0.3, () => log.push('late'));
        schedule.after(0.1, () => {
            log.push('early');
            schedule.after(0.1, () => log.push('follow-up'));
        });
        schedule.update(0.05);
        expect(log).toEqual([]);
        schedule.update(0.1);
        expect(log).toEqual(['early']);
        schedule.update(0.12);
        expect(log).toEqual(['early', 'follow-up']);
        schedule.update(5);
        schedule.update(5);
        expect(log).toEqual(['early', 'follow-up', 'late']);
        expect(schedule.count).toBe(0);
    });

    test('repeats something for a while, however long the frames are', () => {
        for (const dt of [1 / 144, 1 / 60, 1 / 12]) {
            const schedule = new Schedule();
            const seen: number[] = [];
            schedule.during(2, 10, (progress) => seen.push(progress));
            for (let time = 0; time < 3; time += dt) {
                schedule.update(dt);
            }
            expect(seen.length).toBeGreaterThanOrEqual(19);
            expect(seen.length).toBeLessThanOrEqual(22);
            expect(seen[0]).toBeLessThan(0.1);
            expect(seen[seen.length - 1]).toBeGreaterThan(0.9);
            expect(schedule.count).toBe(0);
        }
    });

    test('does not grow without end', () => {
        const schedule = new Schedule();
        for (let i = 0; i < 1000; i++) {
            schedule.after(1, () => { });
        }
        expect(schedule.count).toBe(260);
        schedule.clear();
        expect(schedule.count).toBe(0);
    });
});

describe('fires', () => {
    const fire = { x: X, y: 0, z: Z, size: 1, seconds: 10 };
    const burnSeconds = (scene: ReturnType<typeof createWreckScene>, options = {}) => {
        const { fires } = scene.tools as WreckTools;
        fires.add({ ...fire, ...options });
        let seconds = 0;
        for (; fires.count && seconds < 30; seconds += 0.1) {
            scene.run(0.1);
        }
        return seconds;
    };

    test('flare up, burn down and smoulder', () => {
        const strength = (age: number) => getStrength({ age, seconds: 10 });
        expect(strength(0)).toBe(0);
        expect(strength(2)).toBe(1);
        expect(strength(6)).toBeLessThan(0.5);
        expect(strength(7)).toBe(0);
    });

    test('burn shorter in rain and falling snow and go out with steam in standing water', () => {
        const scene = createWreckScene({ hasTerrain: true });
        const dry = burnSeconds(scene);
        expect(dry).toBeGreaterThan(9);
        scene.ctx.weather.rain = 1;
        expect(burnSeconds(scene)).toBeLessThan(dry * 0.5);
        scene.ctx.weather.rain = 0;
        scene.ctx.weather.snowfall = 1;
        expect(burnSeconds(scene)).toBeLessThan(dry * 0.5);
        scene.ctx.weather.snowfall = 0;
        scene.ctx.terrain.dig(X, Z, 200, 70);
        scene.ctx.terrain.spill(Fluid.Water, X, Z, 40);
        scene.run(4);
        expect(scene.ctx.terrain.waterAt(X, Z)).toBeGreaterThan(5);
        const announced: number[] = [];
        scene.ctx.signals.fire.on(({ seconds }) => announced.push(seconds));
        expect(burnSeconds(scene)).toBeLessThan(0.3);
        expect(scene.count().particles).toBeGreaterThan(2);
        expect(announced).toEqual([]);
        // Burning oil swims.
        expect(burnSeconds(scene, { isOnWater: true, seconds: 3 })).toBeGreaterThan(2.5);
        expect(announced).toHaveLength(1);
    });

    test('tell others for how long there are flames', () => {
        const { tools, ctx } = createWreckScene();
        const announced: unknown[] = [];
        ctx.signals.fire.on((one) => announced.push(one));
        tools.fires.add(fire);
        expect(announced).toEqual([{ x: X, y: 0, z: Z, seconds: 6.5, size: 1 }]);
        expect(getStrength({ age: 6.4, seconds: 10 })).toBeGreaterThan(0);
        expect(getStrength({ age: 6.6, seconds: 10 })).toBe(0);
    });

    test('go out when something new is built on them, but burn on in a ruin', () => {
        const { tools, world, run } = createWreckScene();
        const building = createBuilding(3);
        world.place(building, [[12, 12]], true);
        tools.fires.add(fire);
        run(0.1);
        expect(tools.fires.count).toBe(1);
        tools.fires.add({ ...fire, x: X + TILE });
        world.place(building, [[13, 12]], true);
        run(0.1);
        expect(tools.fires.fires.map(({ x }: { x: number }) => x)).toEqual([X]);
    });

    test('of other wrecks beside a new one die down sooner', () => {
        const { tools, run } = createWreckScene();
        const ages = () => tools.fires.fires.map(({ age }: { age: number }) => Math.round(age));
        tools.fires.add(fire);
        tools.fires.add({ ...fire, x: X + 100 });
        // Both belong to the same wreck.
        expect(ages()).toEqual([0, 0]);
        run(4);
        tools.fires.add({ ...fire, x: X + 4 * TILE });
        expect(ages()).toEqual([4, 4, 0]);
        tools.fires.add({ ...fire, z: Z + 100 });
        expect(ages()).toEqual([6, 6, 0, 0]);
    });

    test('are limited for each quality level, the oldest goes out first', () => {
        const { tools } = createWreckScene({ tier: EffectsQuality.Low });
        for (let i = 0; i < 20; i++) {
            tools.fires.add({ ...fire, size: i });
        }
        expect(tools.fires.fires.map(({ size }: { size: number }) => size)).toEqual([12, 13, 14, 15, 16, 17, 18, 19]);
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        expect(tools.fires.count).toBe(4);
    });
});

describe('scrap', () => {
    test('has less and less room where a lot is destroyed', () => {
        const crowding = new Crowding();
        const shares = Array.from({ length: 60 }, () => crowding.claim(X, Z, 1));
        expect(shares[0]).toBe(1);
        expect(shares[1]).toBeLessThan(0.8);
        expect(shares).toEqual([...shares].sort((a, b) => b - a));
        expect(shares[59]).toBeGreaterThan(0.1);
        expect(crowding.claim(X + 4 * TILE, Z, 1)).toBe(1);
        crowding.update(600);
        expect(crowding.claim(X, Z, 1)).toBeGreaterThan(0.9);
    });

    test('of many wrecks does not bury a place', () => {
        // How many pieces one wreck leaves is chance, so it takes the average of some of them.
        const count = (places: number, distance: number) => {
            let sum = 0;
            for (const seed of [11, 222, 3333, 44444]) {
                const scene = createWreckScene();
                Object.assign(scene.ctx.random, { state: seed });
                for (let i = 0; i < places; i++) {
                    scene.module.wreckVehicle(createTank({ x: X + i * distance }));
                    scene.run(1);
                }
                scene.run(3);
                sum += scene.count().decals;
            }
            return sum / 4;
        };
        const single = count(1, 0);
        expect(single).toBeGreaterThan(9);
        expect(count(3, 3.5 * TILE)).toBeGreaterThan(single * 2);
        expect(count(8, 0)).toBeLessThan(single * 7);
    });
});

describe('wheels', () => {
    test('roll away and fall over', () => {
        const { tools, run, count } = createWreckScene();
        tools.wheels.add(WheelKind.Tyre, X, 0, Z, 500, 0, 0);
        run(0.5);
        const [wheel] = tools.wheels.wheels;
        expect(wheel.x - X).toBeGreaterThan(120);
        expect(wheel.way).toBeCloseTo(Math.hypot(wheel.x - X, wheel.z - Z), -2);
        run(9);
        expect(tools.wheels.count).toBe(0);
        expect(count().decals).toBe(1);
    });

    test('stop sooner in a puddle and go under in a lake', () => {
        const reach = (hasPuddle: boolean) => {
            const { tools, run, ctx } = createWreckScene({ hasTerrain: true });
            if (hasPuddle) {
                ctx.ground.pool = () => 8;
            }
            tools.wheels.add(WheelKind.Tyre, X, 0, Z, 500, 0, 0);
            let farthest = 0;
            for (let i = 0; i < 60 && tools.wheels.count; i++) {
                farthest = Math.hypot(tools.wheels.wheels[0].x - X, tools.wheels.wheels[0].z - Z);
                run(0.1);
            }
            return farthest;
        };
        expect(reach(true)).toBeLessThan(reach(false) * 0.6);
        const { tools, run, listen, ctx, count } = createWreckScene(water);
        const splashes = listen(ctx.signals.splash);
        tools.wheels.add(WheelKind.Tyre, X, 60, Z, 300, 0, 0);
        run(1);
        expect(splashes).toHaveLength(1);
        expect(tools.wheels.count + count().decals).toBe(0);
    });

    test('are turned back by a wall', () => {
        const { tools, run, world } = createWreckScene();
        world.place(createBuilding(3), [[13, 12], [13, 11], [13, 13]], true);
        tools.wheels.add(WheelKind.Road, X, 0, Z, 700, 0, 0);
        for (let i = 0; i < 30 && tools.wheels.count; i++) {
            expect(tools.wheels.wheels[0].x).toBeLessThan(13 * TILE + 1);
            run(0.05);
        }
    });
});

describe('a turret that is blown off', () => {
    const throwOff = (scene: ReturnType<typeof createWreckScene>) => {
        const { art, turrets } = scene.tools as WreckTools;
        const { turret } = art.getVehicle(TANK)!;
        turrets.throwOff({ art: turret!, row: art.getRow(TANK, BLUE)!, x: X, y: 60, z: Z, vx: 120, vy: 540, vz: 0, direction: 30 });
    };

    test('comes down with a bang and burns where it lies', () => {
        const scene = createWreckScene();
        const clatter = scene.listen<Clatter>(scene.ctx.signals.clatter);
        throwOff(scene);
        scene.run(0.5);
        const [flight] = scene.tools.turrets.flights;
        expect(flight.y).toBeGreaterThan(250);
        expect(flight.flip).toBeGreaterThan(0.5);
        scene.run(4);
        expect(scene.tools.turrets.count).toBe(0);
        expect(clatter.length).toBeGreaterThan(1);
        expect(clatter[0].speed).toBeGreaterThan(clatter[1].speed);
        expect(scene.count().decals).toBe(1);
        expect(scene.tools.fires.count).toBe(1);
    });

    test('sinks in deep water without a fire', () => {
        const scene = createWreckScene(water);
        const splashes = scene.listen(scene.ctx.signals.splash);
        throwOff(scene);
        scene.run(4);
        expect(splashes).toHaveLength(1);
        expect(scene.tools.fires.count + scene.count().decals).toBe(0);
    });
});

describe('trees', () => {
    test('fall the way they are pushed and turn around their foot', () => {
        const { tools, run, count } = createWreckScene();
        const { art, trees } = tools as WreckTools;
        const look = { imageName: 'tree01' };
        const places: number[][] = [];
        trees.fell({ art: art.getTree(look)!, row: art.getRow(look)!, x: X, y: 0, z: Z, dirX: 0, dirZ: 1, push: 1, onLanded: (...place) => places.push(place) });
        // The picture starts upright where the game showed it.
        const { x } = tools.trees.place(tools.trees.falls[0]);
        expect(x).toBeCloseTo(X, -1);
        expect(tools.trees.pose.rotation).toBeCloseTo(0, 1);
        run(3);
        expect(trees.count).toBe(0);
        expect(count().decals).toBe(1);
        expect(places).toHaveLength(1);
        expect(places[0][0]).toBe(X);
        expect(places[0][2]).toBeGreaterThan(Z + 100);
    });
});

describe('falling aircraft', () => {
    const createCraft = (extra: Partial<FallingCraft> = {}) => ({
        place: { x: X, y: 900, z: Z }, direction: 0, isFalling: true, length: 30, size: 1, isHidden: false, ...extra,
    });

    test('leave a trail and tell how fast they were', () => {
        const { module, run, count } = createWreckScene();
        const craft = createCraft();
        module.crashes.follow(craft, craft);
        for (let i = 0; i < 40; i++) {
            craft.place = { x: X + i * 8, y: 900 - i * 10, z: Z - i * 4 };
            run(1 / 60);
        }
        expect(count().particles).toBeGreaterThan(15);
        const { vx, vz } = module.crashes.land(craft)!;
        expect(vx).toBeGreaterThan(400);
        expect(vx).toBeLessThan(520);
        expect(vz).toBeCloseTo(-vx / 2, -1);
        expect(module.crashes.count).toBe(0);
        expect(module.crashes.land(craft)).toBeUndefined();
    });

    test('are hidden over unseen ground, limited in number and forgotten when they are gone', () => {
        const { module, run, count } = createWreckScene();
        const crafts = Array.from({ length: 30 }, () => createCraft({ isHidden: true }));
        crafts.forEach((craft) => module.crashes.follow(craft, craft));
        expect(module.crashes.count).toBe(16);
        run(3);
        expect(count().particles).toBe(0);
        crafts.forEach((craft, i) => {
            craft.isHidden = false;
            craft.place = { x: X + 60, y: 700 + i, z: Z };
        });
        run(0.1);
        expect(count().particles).toBeGreaterThan(0);
        crafts.forEach((craft) => craft.isFalling = false);
        run(0.1);
        expect(module.crashes.count).toBe(0);
    });

    test('burst where they hit the ground and slide on', () => {
        const { events, kill, run, tools } = createWreckScene({ tier: EffectsQuality.Minimal });
        const plane = createObject('Aircraft', 8, 12, { isCrashing: true, rules: { strength: 150 } });
        const { worldPosition } = plane.position as { worldPosition: { x: number; y: number } };
        worldPosition.y = 900;
        events.dispatch({ type: EventType.ObjectCrashing, gameObject: plane } as any);
        for (let i = 0; i < 90; i++) {
            worldPosition.x += 10;
            worldPosition.y -= 10;
            run(1 / 60);
        }
        kill(plane);
        run(0.2);
        // One below the wreck and the fuel it spilled in front of it.
        const xs = tools.fires.fires.map(({ x }: { x: number }) => x);
        expect(xs.length).toBeGreaterThan(1);
        expect(Math.max(...xs)).toBeGreaterThan(worldPosition.x + 100);
    });
});

describe('limits', () => {
    test('hold when everything blows up in the same moment', () => {
        for (const tier of [EffectsQuality.Minimal, EffectsQuality.Low, EffectsQuality.Medium, EffectsQuality.High, EffectsQuality.Ultra] as QualityTier[]) {
            const { kill, run, count, tools, system } = createWreckScene({ tier, hasTerrain: true });
            const { maxParticles, maxBodies, maxDecals } = getQualityProfile(tier);
            for (let i = 0; i < 60; i++) {
                const rx = 9 + (i % 7);
                const ry = 9 + (i % 5);
                kill(i % 3 ? createObject('Vehicle', rx, ry, { turretTrait: { facing: i } })
                    : i % 2 ? createHouse(rx, ry) : createObject('Terrain', rx, ry, { name: 'TREE01' }));
            }
            for (let i = 0; i < 40; i++) {
                run(0.05);
                const { particles, bodies, decals } = count();
                expect(particles).toBeLessThanOrEqual(maxParticles);
                expect(bodies).toBeLessThanOrEqual(maxBodies);
                expect(decals).toBeLessThanOrEqual(maxDecals);
                expect([tools.slabs.count <= 72, tools.wheels.count <= 40, tools.turrets.count <= 12, tools.trees.count <= 24, tools.schedule.count <= 260,
                    tools.solids.count <= 200 + 24])
                    .toEqual([true, true, true, true, true, true]);
            }
            system.dispose();
        }
    }, 30000);

    test('nothing moves while the match is paused', () => {
        const { module, run, speed, tools, count } = createWreckScene();
        module.wreckVehicle(createTank());
        run(0.2);
        speed.value = 0;
        run(0.05);
        const before = JSON.stringify([count(), tools.wheels.wheels, tools.schedule.count]);
        run(2);
        expect(JSON.stringify([count(), tools.wheels.wheels, tools.schedule.count])).toBe(before);
    });

    test('nothing flies around far outside the screen', () => {
        const { module, run, count, tools } = createWreckScene({ size: 60 });
        module.wreckVehicle(createTank({ x: 5 * TILE, z: 55 * TILE }));
        module.collapseBuilding({
            x: 4 * TILE, y: 0, z: 54 * TILE, width: 512, depth: 512, levels: 3, look: { imageName: 'house' }, fabric: 'concrete',
            isPowered: true, leavesRuin: false, hasBlast: true,
        });
        expect(count().bodies + count().particles + tools.slabs.count + tools.turrets.count + tools.wheels.count).toBe(0);
        run(1);
        // What stays is there when the player looks later.
        expect(count().decals).toBeGreaterThan(0);
    });
});

describe('surroundings', () => {
    test('the deck of a bridge falls into the water or onto the land below, also on weak devices', () => {
        const drop = (terrainType: TerrainType) => {
            const scene = createWreckScene({ spec: () => ({ terrainType }), tier: EffectsQuality.Low });
            const splashes = scene.listen(scene.ctx.signals.splash);
            const deck = {
                x: 12 * TILE, y: 418, z: 11 * TILE, width: TILE, depth: 3 * TILE, look: { imageName: 'bridge' }, fabric: 'concrete' as const,
                isHigh: true, isAlongX: true,
            };
            // Their pictures are cut between the frames when the first piece falls.
            scene.module.dropDeck(deck);
            scene.run(4);
            scene.module.dropDeck(deck);
            expect(scene.tools.slabs.count).toBeGreaterThan(5);
            scene.run(4);
            expect(scene.tools.slabs.count).toBe(0);
            return { splashes: splashes.length, decals: scene.count().decals };
        };
        expect(drop(TerrainType.Water)).toMatchObject({ splashes: expect.any(Number), decals: 0 });
        expect(drop(TerrainType.Water).splashes).toBeGreaterThan(3);
        expect(drop(TerrainType.Clear)).toMatchObject({ splashes: 0 });
        expect(drop(TerrainType.Clear).decals).toBeGreaterThan(3);
    });

    test('wet ground and rain bind the dust of a collapse', () => {
        const dust = (rain: number) => {
            const { module, ctx, run } = createWreckScene();
            Object.assign(ctx.weather, { rain, wetness: rain });
            let puffs = 0;
            const { spawn } = ctx.particles;
            const { rollingDust } = (module as any).tools.debris;
            ctx.particles.spawn = (...args) => {
                puffs += args[0] === rollingDust ? 1 : 0;
                return spawn.apply(ctx.particles, args);
            };
            module.collapseBuilding({
                x: 11 * TILE, y: 0, z: 11 * TILE, width: 768, depth: 768, levels: 3, fabric: 'concrete',
                isPowered: false, leavesRuin: true, hasBlast: true,
            });
            run(1.5);
            return puffs;
        };
        expect(dust(1)).toBeLessThan(dust(0) * 0.35);
    });

    test('a blast shakes leaves off the trees around it', () => {
        const { ctx, world, run, count, tools } = createWreckScene();
        const tree = createObject('Terrain', 13, 12, { name: 'TREE01', art: { imageName: 'tree01' } });
        world.place(tree as any, [[13, 12]], true);
        const shake = (power: number) => {
            ctx.signals.blast.emit({ x: X, y: 0, z: Z, power, kind: 'shell' });
            run(0.4);
            return count().particles;
        };
        expect(shake(0.2)).toBe(0);
        expect(shake(1)).toBeGreaterThan(2);
        expect(tools.trees.count).toBe(0);
    });
});
