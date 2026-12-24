import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { TheaterType } from '@/engine/TheaterType';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { TerrainType } from '@/engine/type/TerrainType';
import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import type { VfxSignals } from '@/engine/vfx/core/VfxSignals';
import { BuildingLooks, BuildingState, getBuildingState } from '@/engine/vfx/life/BuildingLooks';
import { readMood } from '@/engine/vfx/life/nature/Mood';
import { Pictures } from '@/engine/vfx/life/Pictures';
import { Purse } from '@/engine/vfx/life/Purse';
import { Schedule } from '@/engine/vfx/life/Schedule';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { EventType } from '@/game/event/EventType';
import { BuildStatus } from '@/game/gameobject/Building';
import { FactoryStatus } from '@/game/gameobject/trait/FactoryTrait';
import { HealthLevel } from '@/game/gameobject/unit/HealthLevel';
import { FactoryType } from '@/game/rules/TechnoRules';
import { PowerupType } from '@/game/type/PowerupType';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { createBuilding } from './fixture';
import { createFile, createHouse, createImage, createLife, createPlayer, createTank, startLife } from './lifeFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    getVisualQuality().setDeviceTier(EffectsQuality.High);
    expect(errors).not.toHaveBeenCalled();
    errors.mockClear();
});

const blast = { x: 2048, y: 0, z: 2048, power: 1.5, kind: 'shell' as const };
const numbers = (count: number) => Array.from({ length: count }, (_, i) => i);

describe('construction', () => {
    test('work goes on from the placement until the building is ready', () => {
        const { send, run, life, ctx, objects, game } = startLife();
        const house = createHouse(createPlayer(), { buildStatus: BuildStatus.BuildUp });
        objects.push(house);
        send(EventType.BuildingPlace, { target: house });
        expect(life.works.has(house)).toBe(true);
        game.currentTick = 20;
        run(0.5);
        expect(ctx.particles.count).toBeGreaterThan(0);
        house.buildStatus = BuildStatus.Ready;
        send(EventType.BuildStatusChange, { target: house, status: BuildStatus.Ready });
        expect(life.works.count).toBe(0);
    });

    test('buildings that are on the map from the start are not built again', () => {
        const { send, run, life, objects } = startLife();
        const house = createHouse(createPlayer(), { buildStatus: BuildStatus.BuildUp });
        objects.push(house);
        run(1);
        send(EventType.BuildStatusChange, { target: house, status: BuildStatus.Ready });
        expect(life.works.count).toBe(0);
    });

    test('selling is work as well and ends with the building', () => {
        const { send, run, life, ctx } = startLife();
        const house = createHouse(createPlayer());
        send(EventType.BuildStatusChange, { target: house, status: BuildStatus.BuildDown });
        expect(life.works.has(house)).toBe(true);
        run(0.2);
        house.isSpawned = false;
        send(EventType.ObjectUnspawn, { gameObject: house });
        send(EventType.ObjectSell, { target: house });
        expect(life.works.count).toBe(0);
        expect(ctx.bodies.count).toBeGreaterThan(0);
    });

    test('nobody works forever or on a building that is gone', () => {
        const { run, life } = startLife();
        const [slow, lost] = [createHouse(undefined), createHouse(undefined)];
        life.works.start(slow, false, () => 0.5);
        life.works.start(lost, false, () => 0.5);
        lost.isSpawned = false;
        run(0.1);
        expect(life.works.count).toBe(1);
        run(20);
        expect(life.works.count).toBe(0);
    });
});

describe('running buildings', () => {
    test('are looked after while they are on the screen', () => {
        const { objects, run, life } = startLife();
        const houses = numbers(3).map(() => createHouse(createPlayer(), { rules: { refinery: true } }));
        objects.push(...houses);
        run(0.5);
        expect(life.running.count).toBe(3);
        houses[0].isSpawned = false;
        houses[1].buildStatus = BuildStatus.BuildDown;
        run(2);
        expect(life.running.count).toBe(1);
    });

    test('smoke stops with the power', () => {
        const owner = createPlayer();
        const { objects, run, ctx } = startLife({ localPlayer: owner });
        objects.push(createHouse(owner, { rules: { refinery: true } }));
        run(2);
        expect(ctx.particles.count).toBeGreaterThan(0);
        owner.isLow = true;
        run(8);
        expect(ctx.particles.count).toBe(0);
        owner.isLow = false;
        run(2);
        expect(ctx.particles.count).toBeGreaterThan(0);
    });

    test('a gale tears the smoke off at the chimney, in calm air it rises', () => {
        const smoke = (speed: number, gale: number) => {
            const { objects, run, ctx } = startLife();
            objects.push(createHouse(createPlayer(), { rules: { refinery: true } }));
            Object.assign(ctx.weather, { gale });
            Object.assign(ctx.wind, { x: speed, z: 0 });
            const spawn = spyOn(ctx.particles, 'spawn');
            run(3);
            return spawn.mock.calls.map(([, , y, , flight, rise]) => ({ y, flight, rise }));
        };
        const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
        const [calm, breeze, storm] = [smoke(20, 0), smoke(200, 0), smoke(900, 0.9)];
        expect(mean(calm.map(({ rise }) => rise))).toBeGreaterThan(mean(breeze.map(({ rise }) => rise)) * 1.3);
        expect(storm.length).toBeGreaterThan(breeze.length * 1.5);
        storm.forEach(({ flight }) => expect(flight).toBeGreaterThan(600));
        expect(Math.max(...storm.map(({ y }) => y))).toBeLessThanOrEqual(Math.min(...breeze.map(({ y }) => y)) + 10);
    });

    test('steam comes out of the gate when a vehicle is delivered', () => {
        const { objects, run, count } = startLife();
        const factory = { status: FactoryStatus.Idle };
        objects.push(createHouse(createPlayer(), { rules: { factory: FactoryType.UnitType }, factoryTrait: factory }));
        run(0.5);
        expect(count().jobs).toBe(0);
        factory.status = FactoryStatus.Delivering;
        run(0.1);
        expect(count().jobs).toBeGreaterThan(0);
        run(3);
        expect(count().jobs).toBe(0);
    });

    test('nothing changes while the match is paused', () => {
        const { system, objects, run, ctx } = startLife();
        objects.push(createHouse(createPlayer(), { rules: { refinery: true } }));
        run(1);
        const before = ctx.particles.count;
        (system as any).source.speed.value = Number.EPSILON;
        run(5);
        expect(ctx.particles.count).toBe(before);
    });
});

describe('limits', () => {
    test('a flood of events cannot pile up', () => {
        const { send, life, count, run } = startLife();
        for (const i of numbers(100)) {
            const house = createHouse(createPlayer());
            send(EventType.BuildingPlace, { target: house });
            send(EventType.BuildingCapture, { target: house });
            send(EventType.BuildingGarrison, { target: house });
            send(EventType.BuildingRepairFull, { target: house });
            send(EventType.UnitPromote, { target: createTank(createPlayer()) });
            life.notices.showMoney(1000 + i, 2048, 0, 2048);
        }
        const { signs, waves, jobs, works } = count();
        expect([signs, waves, jobs, works]).toEqual([48, 6, 96, 12]);
        run(20);
        expect(count()).toMatchObject({ signs: 0, waves: 0, jobs: 0, works: 0 });
    });

    test('only some buildings run at the same time, and walls take none of the places', () => {
        const { objects, run, life } = startLife();
        objects.push(...numbers(60).map(() => createHouse(createPlayer(), { rules: { wall: true } })));
        run(1);
        expect(life.running.count).toBe(0);
        objects.push(...numbers(70).map(() => createHouse(createPlayer())));
        run(3);
        expect(life.running.count).toBe(40);
    });

    test('animals and tumbleweeds are few', () => {
        const { life, ctx } = startLife({ theater: TheaterType.Desert, terrainType: TerrainType.Clear });
        ctx.wind.x = 200;
        const { flocks, butterflies, tumbleweeds } = life.nature;
        for (let i = 0; i < 400; i++) {
            flocks.send(i % 2 === 0);
            butterflies.add();
            tumbleweeds.enter();
        }
        expect(flocks.count).toBe(2);
        expect(butterflies.count).toBeLessThanOrEqual(4);
        expect(tumbleweeds.count).toBe(3);
    });

    test('nothing but signals on the weakest devices', () => {
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        const { send, objects, run, life, ctx, count, readMoney } = startLife();
        const house = createHouse(createPlayer(), { rules: { refinery: true } });
        objects.push(house);
        life.nature.flocks.send(false);
        send(EventType.BuildingPlace, { target: house });
        ctx.signals.blast.emit(blast);
        run(3);
        expect(count()).toEqual({ signs: 0, waves: 0, jobs: 0, works: 0, running: 0 });
        expect(life.nature.flocks.count).toBe(0);
        expect(ctx.particles.count + ctx.bodies.count).toBe(0);
        life.notices.showMoney(500, 2048, 0, 2048);
        send(EventType.BuildingCapture, { target: house });
        expect(readMoney()).toBe('+$500');
        expect(count().waves).toBe(1);
    });

    test('running buildings are given up when the device gets too slow', () => {
        const { objects, run, life } = startLife();
        objects.push(createHouse(createPlayer()));
        run(0.5);
        expect(life.running.count).toBe(1);
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        run(0.1);
        expect(life.running.count).toBe(0);
    });
});

describe('missing data', () => {
    test('unknown objects do not stop the module', () => {
        const { send, objects, run, life, count } = startLife();
        const bare = createHouse(undefined, { rules: {}, traits: { find: () => undefined }, art: { imageName: undefined, useTheaterExtension: true, foundation: { width: 1, height: 1 } } });
        const tank = createTank(undefined, { veteranLevel: undefined });
        objects.push(bare, tank);
        send(EventType.BuildingPlace, { target: bare });
        send(EventType.ObjectMorph, { from: tank, to: bare });
        send(EventType.ObjectMorph, { from: bare, to: tank });
        send(EventType.BuildStatusChange, { target: bare, status: BuildStatus.BuildDown });
        send(EventType.BuildingCapture, { target: { ...bare, owner: {} } });
        send(EventType.BuildingInfiltration, { target: bare, source: { owner: {} } });
        send(EventType.BuildingGarrison, { target: bare });
        send(EventType.BuildingRepairFull, { target: bare });
        send(EventType.PrimaryFactoryChange, { target: bare });
        send(EventType.RallyPointChange, { target: bare });
        send(EventType.HealthChange, { target: bare, currentHealth: 5, prevHealth: 1 });
        send(EventType.HealthChange, { target: tank, currentHealth: 5, prevHealth: 1 });
        send(EventType.UnitPromote, { target: tank });
        send(EventType.ObjectUnspawn, { gameObject: { isBuilding: () => false, isOverlay: () => false, rules: {} } });
        send(EventType.ObjectSell, { target: bare });
        for (const type of [...Object.values(PowerupType).filter((value) => typeof value === 'number'), 99]) {
            send(EventType.CratePickup, { target: { type }, player: undefined, tile: { rx: 7, ry: 7 } });
        }
        life.nature.startle(blast);
        run(2);
        expect(count().running).toBe(1);
    });

    test('pictures are cut out of the files of the player where they exist', () => {
        const shed = createFile([createImage(['..aa..', '.aaaa.', 'aaaaaa'], 117, 100)]);
        const { life } = startLife({ files: { SHED: shed } });
        const looks = new BuildingLooks(life.pictures);
        const facade = looks.getFacade(createHouse(undefined, { art: { imageName: 'SHED', useTheaterExtension: false, foundation: { width: 2, height: 2 } } }), BuildingState.Occupied);
        expect(facade.outline.highest()).toEqual({ x: 119, y: 100 });
        const block = looks.getFacade(createHouse(undefined), BuildingState.Intact);
        expect(block.outline.highest()).toEqual({ x: 0, y: -45 });
    });

    test('a picture is only looked for once', () => {
        let searches = 0;
        const pictures = new Pictures();
        expect(pictures.find('A', false)).toBeUndefined();
        pictures.open({ imageFinder: { tryFind: () => void searches++ } });
        for (let i = 0; i < 3; i++) {
            expect(pictures.getOutline('A', false, i)).toBeUndefined();
        }
        expect(pictures.find(undefined, false)).toBeUndefined();
        expect(searches).toBe(1);
    });
});

describe('getBuildingState', () => {
    test('follows damage and soldiers like the picture of the game', () => {
        const state = (level: HealthLevel, options = {}) => getBuildingState(createHouse(undefined, { healthTrait: { level }, ...options }));
        expect([HealthLevel.Green, HealthLevel.Yellow, HealthLevel.Red].map((level) => state(level)))
            .toEqual([BuildingState.Intact, BuildingState.Damaged, BuildingState.Damaged]);
        const house = { rules: { canBeOccupied: true } };
        expect(state(HealthLevel.Yellow, house)).toBe(BuildingState.Intact);
        expect(state(HealthLevel.Red, house)).toBe(BuildingState.Damaged);
        expect(state(HealthLevel.Red, { ...house, garrisonTrait: { isOccupied: () => true } })).toBe(BuildingState.Occupied);
        expect(getBuildingState(createHouse(undefined))).toBe(BuildingState.Intact);
    });
});

describe('nature', () => {
    const TREE = {
        ...createBuilding(0), isBuilding: () => false, isTerrain: () => true, rules: { name: 'TREE05' },
        art: { imageName: 'TREE05', useTheaterExtension: true, paletteType: 1 },
    } as any;

    const countLeaves = (object: any, shake: (signals: VfxSignals) => void) => {
        const picture = createFile([createImage(Array(60).fill('a'.repeat(40)), 100, 60)]);
        const { life, place, run, ctx } = startLife({ files: { TREE05: picture } });
        (life.pictures as any).source.theater = { getPalette: () => ({ getColorAsHex: () => 0x486a21 }) };
        place(object, [[8, 8]], true);
        shake(ctx.signals);
        run(0.5);
        return ctx.particles.count;
    };

    test('an explosion shakes leaves off a tree, and none off a building', () => {
        const explode = ({ blast: signal }: VfxSignals) => signal.emit(blast);
        expect(countLeaves(TREE, explode)).toBeGreaterThan(5);
        expect(countLeaves(createBuilding(3), explode)).toBe(0);
    });

    test('so does the shot of a heavy gun', () => {
        const { x, y, z } = blast;
        expect(countLeaves(TREE, ({ shock }) => shock.emit({ x, y, z, strength: 1 }))).toBeGreaterThan(3);
        expect(countLeaves(TREE, ({ shock }) => shock.emit({ x: x + 1500, y, z, strength: 1 }))).toBeLessThan(3);
    });

    test('feeding birds flee from an explosion', () => {
        const { life, run, ctx } = startLife();
        const { flocks } = life.nature;
        let flock: any;
        while (!flock?.plan.landing) {
            flocks.clear();
            flocks.send(true);
            [flock] = (flocks as any).flocks;
        }
        for (let i = 0; i < 60 && !flock.isFeeding; i++) {
            run(0.5);
        }
        expect(flock.isFeeding).toBe(true);
        ctx.signals.blast.emit(blast);
        expect(flock.isFeeding).toBe(false);
        run(20);
        expect((flocks as any).flocks).not.toContain(flock);
    });

    test('a storm takes the birds along', () => {
        const { life, ctx, run } = startLife();
        const { flocks } = life.nature;
        flocks.send(false);
        const { birds } = (flocks as any).flocks[0];
        run(0.5);
        Object.assign(ctx.weather, { kind: WeatherKind.Storm, intensity: 1, rain: 1 });
        Object.assign(ctx.wind, { x: 0, z: -900 });
        run(2);
        birds.forEach(({ vx, vz }: { vx: number; vz: number }) => {
            expect(vz).toBeLessThan(0);
            expect(-vz).toBeGreaterThan(Math.abs(vx) * 0.8);
        });
    });

    test('animals keep away from a fire', () => {
        const { life, ctx } = startLife();
        const { butterflies } = life.nature;
        while (!butterflies.count) {
            butterflies.add();
        }
        const [butterfly] = (butterflies as any).butterflies;
        ctx.signals.fire.emit({ x: butterfly.x + 5000, y: 0, z: butterfly.z, seconds: 5, size: 1 });
        expect(butterfly.isScared).toBe(false);
        ctx.signals.fire.emit({ x: butterfly.x + 200, y: 0, z: butterfly.z, seconds: 5, size: 1 });
        expect(butterfly.isScared).toBe(true);
    });

    test('animals dislike every rough weather', () => {
        const { ctx } = startLife();
        const look = (kind: WeatherKind, intensity = 0.8) => {
            Object.assign(ctx.weather, { kind, intensity });
            return readMood(ctx, blast.x, blast.z).isRough;
        };
        for (const kind of [WeatherKind.Storm, WeatherKind.Gale, WeatherKind.Hail, WeatherKind.Blizzard, WeatherKind.FreezingRain, WeatherKind.Tornado]) {
            expect(look(kind)).toBe(true);
            expect(look(kind, 0.1)).toBe(false);
        }
        for (const kind of [WeatherKind.Clear, WeatherKind.Heat, WeatherKind.Aurora, WeatherKind.SunShower]) {
            expect(look(kind)).toBe(false);
        }
    });

    test('nothing lives on the moon', () => {
        const { life, run } = startLife({ theater: TheaterType.Lunar });
        run(120, 10);
        expect(life.nature.flocks.count + life.nature.butterflies.count + life.nature.tumbleweeds.count).toBe(0);
    });
});

describe('the changed ground', () => {
    const CENTER = 2048;
    /** A hollow around the middle of the map, 90 deep and two tiles wide. */
    const dig = ({ ground }: { ground: GroundModel }) => {
        ground.relief = (x, z) => -90 * Math.max(0, 1 - Math.hypot(x - CENTER, z - CENTER) / 256);
    };

    test('a light wind leaves a tumbleweed in a crater, a strong one drives it out', () => {
        const roll = (wind: number) => {
            const { life, ctx, run } = createLife(TheaterType.Desert);
            dig(ctx);
            ctx.wind.x = wind;
            const { tumbleweeds } = life.nature;
            const weed = { x: CENTER, y: -90, z: CENTER, vx: 0, vy: 0, vz: 0, rolled: 0, variant: 0, stuck: 0 };
            (tumbleweeds as any).weeds.push(weed);
            run(4);
            return weed.x - CENTER;
        };
        expect(roll(70)).toBeLessThan(200);
        expect(roll(450)).toBeGreaterThan(300);
    });

    test('what stands in a crater is not covered by the flat map', () => {
        const getDepth = (isDug: boolean) => {
            const { life, ctx, run } = createLife();
            isDug && dig(ctx);
            life.notices.plantFlag(CENTER, CENTER, 0xff0000);
            run(0.5);
            return (life as any).stage.solid.positions[3];
        };
        expect(getDepth(true) - getDepth(false)).toBeCloseTo(180, 3);
    });

    test('birds do not come down in a flooded crater', () => {
        const { life, ctx } = startLife();
        ctx.ground.pool = (x) => (x > CENTER ? 30 : 0);
        const { flocks } = life.nature;
        for (let i = 0; i < 60; i++) {
            flocks.clear();
            flocks.send(true);
            const { plan, birds } = (flocks as any).flocks[0];
            if (plan.landing) {
                expect(plan.landing.x).toBeLessThanOrEqual(CENTER);
                (flocks as any).flocks[0].land(plan.landing);
                birds.forEach(({ slotX }: { slotX: number }) => expect(slotX).toBeLessThan(CENTER + 31));
            }
        }
    });

    test('there is no dust where water stands', () => {
        const { life, ctx } = createLife();
        const { dust, types } = life.works as any;
        const raise = () => {
            ctx.particles.clear();
            numbers(40).forEach(() => dust.puff(CENTER, CENTER, 0, 50, 0));
            return (ctx.particles as any).types.slice(0, ctx.particles.count);
        };
        expect(raise()).toContain(types.haze);
        ctx.ground.pool = () => 12;
        const wet = raise();
        expect(wet).not.toContain(types.haze);
        expect(wet).toContain(ctx.kit.splashCrown);
        ctx.ground.pool = undefined;
        ctx.weather.wetness = 1;
        const damp = raise();
        expect(damp).not.toContain(types.haze);
        expect(damp).toContain(ctx.kit.droplet);
    });
});

describe('helpers', () => {
    test('Schedule runs its jobs in time and repeats them', () => {
        const schedule = new Schedule();
        const calls: string[] = [];
        schedule.after(0.2, () => calls.push('once'));
        schedule.repeat(0, 0.1, 3, () => calls.push('again'));
        schedule.repeat(0, 1, 0, () => calls.push('never'));
        schedule.update(0.05);
        expect(calls).toEqual(['again']);
        schedule.update(0.1);
        schedule.update(0.1);
        expect(calls.sort()).toEqual(['again', 'again', 'again', 'once']);
        expect(schedule.count).toBe(0);
    });

    test('Purse tells what came in since the last look, once', () => {
        const purse = new Purse();
        const player = createPlayer();
        purse.note([player]);
        player.credits += 70;
        expect(purse.take(player)).toBe(70);
        expect(purse.take(player)).toBe(0);
        expect(purse.take(createPlayer())).toBe(0);
    });
});

describe('LifeModule', () => {
    test('works without a match, for example on the test page', () => {
        const { life, ctx, run } = createLife();
        const house = createHouse(undefined, { rules: { refinery: true } });
        life.notices.plantFlag(2048, 2048, 0x00ff00);
        life.notices.capture(house, 0x0000ff);
        life.shutters.slam(house);
        life.notices.openCrate(PowerupType.Money, 2048, 2048);
        life.running.watch([house]);
        run(0.5);
        expect(life.running.count).toBe(1);
        expect(ctx.particles.count).toBeGreaterThan(20);
        expect(ctx.bodies.count).toBeGreaterThan(0);
    });

    test('leaves neither meshes nor listeners behind', () => {
        const { life, system, ctx, send, count } = startLife();
        const before = ctx.root.children.length;
        life.shutters.slam(createHouse(undefined));
        system.dispose();
        expect(before - ctx.root.children.length).toBe(3);
        send(EventType.BuildingCapture, { target: createHouse(createPlayer()) });
        expect(count()).toMatchObject({ waves: 0, jobs: 0 });
    });
});
