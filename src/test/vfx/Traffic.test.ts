import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { EventType } from '@/game/event/EventType';
import { ShroudType } from '@/game/map/MapShroud';
import { LocomotorType } from '@/game/type/LocomotorType';
import { SpeedType } from '@/game/type/SpeedType';
import { getQualityProfile, EffectsQuality } from '@/performance/quality/VisualQuality';
import { Work } from '@/engine/vfx/traffic/TrafficUnit';
import { Drive, type UnitProfile } from '@/engine/vfx/traffic/UnitProfile';
import { TestUnit, createProfile, createTraffic, type Press } from './trafficFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => errors.mockClear());

const TILE = 256;
const DUST = ['dust', 'dustCloud', 'whiff'];
type Traffic = ReturnType<typeof createTraffic>;
/** Puts a unit on the map and drives it along x. */
function drive(traffic: Traffic, profile: UnitProfile, speed = 700, seconds = 2, fps = 60): TestUnit {
    const unit = new TestUnit(1, profile);
    traffic.traffic.follow(unit);
    traffic.run(0.5, undefined, fps);
    traffic.run(seconds, (dt) => { unit.position.x += speed * dt; }, fps);
    return unit;
}
const alongX = (presses: Press[], side: number) => presses.filter(({ z }) => Math.sign(z - 1000) === side).map(({ x }) => x);
function createMatchUnit(id: number, changes: object = {}) {
    const type = { locomotor: LocomotorType.Vehicle, speedType: SpeedType.Track, weight: 3 };
    return {
        id, name: 'TANK', rules: type, art: {}, isSpawned: true, direction: 270, position: { worldPosition: { x: 1000, y: 0, z: 1000 } },
        isTechno: () => true, isBuilding: () => false, isInfantry: () => false, isAircraft: () => false, isVehicle: () => true,
        ...changes,
    };
}

describe('tracks', () => {
    test('are pressed in even steps, the same at every frame rate', () => {
        const runs = [20, 30, 60, 144].map((fps) => {
            const traffic = createTraffic();
            drive(traffic, createProfile(Drive.Tracks), 700, 2, fps);
            return traffic.presses;
        });
        for (const presses of runs) {
            for (const side of [-1, 1]) {
                const marks = alongX(presses, side);
                expect(marks.length).toBeGreaterThan(50);
                marks.slice(1).forEach((x, i) => expect(x - marks[i]).toBeCloseTo(24, 3));
                alongX(runs[0], side).forEach((x, i) => expect(marks[i]).toBeCloseTo(x, 3));
            }
        }
    });

    test('of a tank have bars, those of wheels are smooth and narrower', () => {
        const [tank, car] = [Drive.Tracks, Drive.Wheels].map((kind) => {
            const traffic = createTraffic();
            drive(traffic, createProfile(kind));
            return traffic.presses.filter(({ z }) => z > 1000);
        });
        tank.slice(1).forEach(({ strength }, i) => {
            expect(Math.max(strength, tank[i].strength)).toBeGreaterThan(2 * Math.min(strength, tank[i].strength));
        });
        expect(new Set(car.map(({ strength }) => strength)).size).toBe(1);
        expect(car[0].halfWidth).toBeLessThan(tank[0].halfWidth);
    });

    test('have no bars on weak devices, which saves half of the work', () => {
        const count = (quality: Exclude<EffectsQuality, EffectsQuality.Auto>) => {
            const traffic = createTraffic();
            traffic.traffic.onQualityChange(getQualityProfile(quality));
            drive(traffic, createProfile(Drive.Tracks));
            return traffic.presses.length;
        };
        expect(count(EffectsQuality.Low)).toBeLessThan(count(EffectsQuality.Medium) * 0.55);
    });

    test('are not pressed into roads until snow lies on them', () => {
        const press = (snow: number) => {
            const traffic = createTraffic(24, () => ({ terrainType: TerrainType.Pavement }));
            traffic.ctx.weather.snow = snow;
            drive(traffic, createProfile(Drive.Tracks));
            return traffic.presses.length;
        };
        expect(press(0)).toBe(0);
        expect(press(0.8)).toBeGreaterThan(50);
    });

    test('end at the water', () => {
        const traffic = createTraffic(24, (rx) => ({ terrainType: rx > 6 ? TerrainType.Water : TerrainType.Dirt }));
        const unit = drive(traffic, createProfile(Drive.Tracks));
        expect(unit.position.x).toBeGreaterThan(8 * TILE);
        const last = Math.max(...traffic.presses.map(({ x }) => x));
        expect(last).toBeLessThan(7 * TILE);
        expect(last).toBeGreaterThan(7 * TILE - 25);
    });

    test('are left where a vehicle turns on the spot, but not while it rests', () => {
        const traffic = createTraffic();
        const unit = new TestUnit(1, createProfile(Drive.Tracks));
        traffic.traffic.follow(unit);
        traffic.run(1);
        expect(traffic.presses).toHaveLength(0);
        traffic.run(1, (dt) => { unit.direction = (unit.direction + 180 * dt) % 360; });
        expect(traffic.presses).toHaveLength(2 * (180 / 15));
    });
});

describe('what vehicles stir up', () => {
    const stir = (terrainType: TerrainType, wetness = 0) => {
        const traffic = createTraffic(24, () => ({ terrainType }));
        traffic.ctx.weather.wetness = wetness;
        drive(traffic, createProfile(Drive.Tracks));
        return traffic;
    };

    test('is dust on dry ground, little of it on a road', () => {
        const earth = stir(TerrainType.Dirt);
        const road = stir(TerrainType.Pavement);
        expect(earth.count('dustCloud')).toBeGreaterThan(5);
        expect(earth.count('clod', 'splash:haze', 'splash:bead')).toBe(0);
        expect(road.count(...DUST)).toBeLessThan(earth.count(...DUST) / 2);
        expect(road.count('dust', 'dustCloud')).toBe(0);
    });

    test('is only spray on wet ground, and neither dust nor mud', () => {
        const [earth, road] = [TerrainType.Dirt, TerrainType.Pavement].map((terrainType) => stir(terrainType, 1));
        for (const wet of [earth, road]) {
            expect(wet.count('clod', ...DUST)).toBe(0);
            expect(wet.count('splash:haze')).toBeGreaterThan(5);
        }
        expect(road.count('splash:haze')).toBeGreaterThan(earth.count('splash:haze'));
    });

    test('is water in a puddle, and the wheels stay wet for a few lengths', () => {
        const traffic = createTraffic(24, () => ({ terrainType: TerrainType.Pavement }));
        traffic.ground.water = (x) => (x > 1300 && x < 1600 ? 30 : 0);
        const prints = spyOn(traffic.kit.prints, 'add');
        drive(traffic, createProfile(Drive.Wheels));
        expect(traffic.count('splash:veil', 'splash:strand')).toBeGreaterThan(20);
        const places = prints.mock.calls.map(([, , x]) => x);
        expect(places.length).toBeGreaterThan(4);
        expect(Math.min(...places)).toBeGreaterThan(1599);
        expect(Math.max(...places)).toBeLessThan(2400);
    });

    test('can be heard when it plunges into deep water, once each time', () => {
        for (const [kind, isBig] of [[Drive.Tracks, true], [Drive.Boots, false]] as const) {
            const traffic = createTraffic();
            const heard = mock((_splash: { x: number; size: number }) => { });
            traffic.ctx.signals.splash.on(heard);
            traffic.ground.water = (x) => (x < 1200 ? 0 : x < 1500 ? 5 : x < 1900 ? 40 : x > 2200 && x < 2400 ? 40 : 0);
            drive(traffic, createProfile(kind), 700, 3);
            const splashes = heard.mock.calls.map(([splash]) => splash);
            expect(splashes.map(({ x }) => Math.floor(x / 100))).toEqual([15, 22]);
            splashes.forEach(({ size }) => expect(size > 1.6).toBe(isBig));
        }
    });

    test('is smoke at the start, and dust in front when it brakes', () => {
        const traffic = createTraffic(24, () => ({ terrainType: TerrainType.Dirt }));
        const unit = drive(traffic, createProfile(Drive.Tracks), 700, 0.6);
        const smoke = traffic.count('soot');
        expect(smoke).toBeGreaterThan(3);
        traffic.run(1, (dt) => { unit.position.x += 700 * dt; });
        expect(traffic.count('soot')).toBe(smoke);
        traffic.spawned.length = 0;
        traffic.run(0.3);
        expect(traffic.count('dust')).toBeGreaterThan(1);
        traffic.spawned.length = 0;
        traffic.run(1);
        expect(traffic.spawned).toHaveLength(0);
    });

    test('kicks loose pieces aside', () => {
        const traffic = createTraffic();
        const { bodies } = traffic.ctx;
        const meet = spyOn(bodies, 'meet');
        const stir = spyOn(bodies, 'stir');
        const weights = [Drive.Paws, Drive.Boots, Drive.Wheels, Drive.Tracks].map((kind) => {
            drive(traffic, createProfile(kind, { heft: kind === Drive.Wheels ? 0.2 : 1 }));
            traffic.traffic.leave(1);
            traffic.run(0.1);
            const [place, size, mass] = meet.mock.calls.at(-1)!;
            expect(place.vx).toBeCloseTo(700, -2);
            expect(size.side).toBe(60);
            return mass;
        });
        expect(weights).toEqual([...weights].sort((a, b) => a - b));
        expect(weights.at(-1)! / weights[1]).toBeGreaterThan(20);
        expect(stir.mock.calls.length).toBeGreaterThan(4 * 30);
    });

    test('reaches them where it stands: at the bottom of a crater, below the skirt of a hovercraft', () => {
        const reach = (kind: Drive, y: number, relief: number) => {
            const traffic = createTraffic();
            traffic.ctx.ground.relief = () => relief;
            const [meet, stir] = [spyOn(traffic.ctx.bodies, 'meet'), spyOn(traffic.ctx.bodies, 'stir')];
            const unit = new TestUnit(1, createProfile(kind));
            unit.position.y = y;
            traffic.traffic.follow(unit);
            traffic.run(0.2, (dt) => { unit.position.x += 400 * dt; });
            expect(stir.mock.calls.at(-1)![1]).toBe(meet.mock.calls.at(-1)![0].y);
            return meet.mock.calls.at(-1)![0].y;
        };
        expect(reach(Drive.Tracks, 0, 0)).toBe(0);
        expect(reach(Drive.Boots, 0, -60)).toBe(-60);
        expect(reach(Drive.Hover, 120, 0)).toBe(0);
        expect(reach(Drive.Jetpack, 400, 0)).toBe(400);
    });

    test('ships and planes leave them alone', () => {
        const traffic = createTraffic();
        const meet = spyOn(traffic.ctx.bodies, 'meet');
        for (const kind of [Drive.Ship, Drive.Fins, Drive.Rotor, Drive.Jet, Drive.None]) {
            drive(traffic, createProfile(kind));
            traffic.traffic.leave(1);
            traffic.run(0.1);
        }
        expect(meet).not.toHaveBeenCalled();
    });
});

describe('prints', () => {
    const bloody = (gore: boolean, profile: UnitProfile) => {
        const traffic = createTraffic(24, () => ({ terrainType: TerrainType.Pavement }));
        traffic.settings.gore.value = gore;
        traffic.ground.blood = (x) => (x > 1300 && x < 1500 ? 0.8 : 0);
        const prints = spyOn(traffic.kit.prints, 'add');
        drive(traffic, profile, 600, 3);
        return prints.mock.calls.filter(([sprite]) => sprite !== traffic.ctx.sprites.get('splash:spot'))
            .map(([, , x, , , , , , , wear]) => ({ x, wear: wear! }));
    };

    test('of blood get weaker with every step and end after a few lengths', () => {
        for (const kind of [Drive.Tracks, Drive.Boots]) {
            const prints = bloody(true, createProfile(kind)).filter((_, i) => i % 2 === 0);
            expect(prints.length).toBeGreaterThan(3);
            prints.slice(1).forEach(({ x, wear }, i) => {
                expect(x).toBeGreaterThan(prints[i].x);
                expect(wear).toBeGreaterThan(prints[i].wear);
            });
            expect(prints[0].x).toBeGreaterThan(1499);
        }
    });

    test('of blood wear off with the way, whoever makes them', () => {
        const ends = [Drive.Tracks, Drive.Wheels, Drive.Boots, Drive.Paws].map((kind) => bloody(true, createProfile(kind)).at(-1)!.x);
        expect(Math.min(...ends)).toBeGreaterThan(2300);
        expect(Math.max(...ends)).toBeLessThan(2700);
    });

    test('of blood follow the setting', () => {
        expect(bloody(false, createProfile(Drive.Tracks))).toHaveLength(0);
    });

    test('of blood are gone at once when somebody switches them off', () => {
        const traffic = createTraffic(24, () => ({ terrainType: TerrainType.Pavement }));
        traffic.ground.blood = (x) => (x > 1300 && x < 1500 ? 0.8 : 0);
        const unit = drive(traffic, createProfile(Drive.Tracks), 600, 1.2);
        expect(traffic.kit.prints.count).toBeGreaterThan(3);
        traffic.settings.gore.value = false;
        expect(traffic.kit.prints.count).toBe(0);
        traffic.run(0.6, (dt) => { unit.position.x += 600 * dt; });
        expect(traffic.kit.prints.count).toBe(0);
    });

    test('of a soldier lie left and right by turns, in snow but not on dry grass', () => {
        const walk = (snow: number) => {
            const traffic = createTraffic();
            traffic.ground.snow = () => snow;
            const prints = spyOn(traffic.kit.prints, 'add');
            drive(traffic, createProfile(Drive.Boots), 300);
            return prints.mock.calls.map(([, , x, , z]) => ({ x, side: Math.sign(z - 1000) }));
        };
        const steps = walk(1);
        expect(steps.length).toBeGreaterThan(8);
        steps.slice(1).forEach(({ x, side }, i) => {
            expect(side).toBe(-steps[i].side);
            expect(x - steps[i].x).toBeCloseTo(58, 3);
        });
        expect(walk(0)).toHaveLength(0);
    });

    test('are a furrow where somebody crawls', () => {
        const traffic = createTraffic();
        traffic.ground.snow = () => 1;
        const prints = spyOn(traffic.kit.prints, 'add');
        const unit = Object.assign(new TestUnit(1, createProfile(Drive.Boots)), { crawling: true });
        traffic.traffic.follow(unit);
        traffic.run(4, (dt) => { unit.position.x += 150 * dt; });
        expect(prints).not.toHaveBeenCalled();
        expect(traffic.presses.length).toBeGreaterThan(8);
    });

    test('never outnumber the marks a device may show', () => {
        const traffic = createTraffic(60);
        const { maxDecals } = getQualityProfile(EffectsQuality.Low);
        traffic.traffic.onQualityChange(getQualityProfile(EffectsQuality.Low));
        traffic.ground.snow = () => 1;
        traffic.ctx.weather.snow = 1;
        drive(traffic, createProfile(Drive.Paws), 900, 12);
        expect(traffic.kit.prints.count).toBe(maxDecals);
    });
});

describe('units on and above the water', () => {
    const lake = () => createTraffic(24, () => ({ terrainType: TerrainType.Water }));

    test('ships draw a wake only while they move', () => {
        const traffic = lake();
        drive(traffic, createProfile(Drive.Ship));
        expect(traffic.count('foam')).toBeGreaterThan(3);
        expect(traffic.count('crest0', 'crest1', 'crest7')).toBeGreaterThan(20);
        // It comes to rest and the last drops come down.
        traffic.run(2);
        traffic.spawned.length = 0;
        traffic.run(1);
        expect(traffic.spawned).toHaveLength(0);
    });

    test('a hovercraft changes from spray to dust on the beach', () => {
        const traffic = createTraffic(24, (rx) => ({ terrainType: rx > 8 ? TerrainType.Dirt : TerrainType.Water }));
        const unit = drive(traffic, createProfile(Drive.Hover), 500, 1);
        expect(traffic.count(...DUST)).toBe(0);
        expect(traffic.count('spray', 'foam')).toBeGreaterThan(3);
        unit.position.x = 12 * TILE;
        traffic.run(0.1);
        traffic.spawned.length = 0;
        traffic.run(1, (dt) => { unit.position.x += 500 * dt; });
        expect(traffic.count('spray', 'foam')).toBe(0);
        expect(traffic.count(...DUST)).toBeGreaterThan(3);
        expect(traffic.presses).toHaveLength(0);
    });

    test('a submarine pushes the water aside when it comes up, and the sea closes above it when it dives', () => {
        const move = (isSubmerged: boolean, terrainType: TerrainType, shroud?: ShroudType) => {
            const traffic = createTraffic(24, () => ({ terrainType }));
            traffic.connect(shroud);
            const heard = mock(() => { });
            traffic.ctx.signals.splash.on(heard);
            const target = createMatchUnit(1, {
                rules: { locomotor: LocomotorType.Ship }, submergibleTrait: { isSubmerged: () => isSubmerged }, cloakableTrait: { isCloaked: () => true },
            });
            traffic.events.dispatch({ type: EventType.ShipSubmergeChange, target } as any);
            return [traffic.count('foam') > 5, traffic.count('splash:veil', 'drop') > 5, traffic.count('wash'), heard.mock.calls.length];
        };
        expect(move(false, TerrainType.Water)).toEqual([true, true, 0, 1]);
        expect(move(true, TerrainType.Water)).toEqual([true, false, 1, 1]);
        expect(move(false, TerrainType.Water, ShroudType.Unexplored)).toEqual([false, false, 0, 0]);
        expect(move(false, TerrainType.Dirt)).toEqual([false, false, 0, 0]);
    });

    test('the wind of a rotor reaches the ground only from low above it', () => {
        const hover = (y: number) => {
            const traffic = lake();
            const unit = new TestUnit(1, createProfile(Drive.Rotor));
            unit.position.y = y;
            traffic.traffic.follow(unit);
            traffic.run(1, () => { unit.position.y += 0.02; });
            return traffic.count('wash', 'spray');
        };
        expect(hover(1500)).toBe(0);
        expect(hover(100)).toBeGreaterThan(hover(600));
        expect(hover(600)).toBeGreaterThan(0);
    });
});

describe('TrafficModule', () => {
    test('hidden units leave nothing, neither there nor on the way to where they come back', () => {
        const traffic = createTraffic();
        const unit = new TestUnit(1, createProfile(Drive.Tracks));
        unit.silent = true;
        traffic.traffic.follow(unit);
        traffic.run(1, (dt) => { unit.position.x += 700 * dt; });
        expect([traffic.presses.length, traffic.spawned.length]).toEqual([0, 0]);
        const start = unit.position.x;
        unit.silent = false;
        traffic.run(1, (dt) => { unit.position.x += 700 * dt; });
        expect(Math.min(...traffic.presses.map(({ x }) => x))).toBeGreaterThan(start);
    });

    test('follows only so many units and forgets those that leave the screen', () => {
        const traffic = createTraffic();
        traffic.connect();
        for (let i = 0; i < 400; i++) {
            traffic.objects.push(createMatchUnit(i));
        }
        const { roster } = traffic.traffic as any;
        traffic.run(0.5);
        expect(roster.movers.size).toBe(roster.limit);
        traffic.objects.splice(10);
        traffic.run(0.5);
        expect(roster.movers.size).toBe(10);
        traffic.objects[3].isSpawned = false;
        traffic.run(0.5);
        expect(roster.movers.size).toBe(9);
    });

    test('a teleport leaves no trail', () => {
        const traffic = createTraffic();
        traffic.connect();
        const unit = createMatchUnit(7);
        traffic.objects.push(unit);
        traffic.run(0.5);
        unit.position.worldPosition.x += 900;
        traffic.events.dispatch({ type: EventType.ObjectTeleport, target: unit } as any);
        traffic.run(0.5);
        expect(traffic.presses).toHaveLength(0);
    });

    test('a heavy gun shakes the dust off the ground, a machine gun does not', () => {
        const traffic = createTraffic(24, () => ({ terrainType: TerrainType.Dirt }));
        traffic.connect();
        const tank = createMatchUnit(1);
        const fire = (damage: number, arcing: boolean) => {
            traffic.spawned.length = 0;
            traffic.events.dispatch({ type: EventType.WeaponFire, weapon: { rules: { damage }, projectileRules: { arcing } }, gameObject: tank } as any);
            return traffic.count(...DUST);
        };
        expect(fire(90, true)).toBeGreaterThan(2);
        expect(fire(8, true)).toBe(0);
        expect(fire(90, false)).toBe(0);
        Object.assign(tank, { cloakableTrait: { isCloaked: () => true } });
        expect(fire(90, true)).toBe(0);
    });

    test('nothing gives away what happens in the shroud', () => {
        const traffic = createTraffic(24, () => ({ terrainType: TerrainType.Dirt }));
        traffic.connect(ShroudType.Unexplored);
        const unit = createMatchUnit(1);
        traffic.objects.push(unit);
        for (const type of [EventType.WeaponFire, EventType.ObjectLiftOff, EventType.ObjectLand]) {
            const weapon = { rules: { damage: 90 }, projectileRules: { arcing: true } };
            traffic.events.dispatch({ type, weapon, gameObject: unit } as any);
        }
        traffic.run(1, (dt) => { unit.position.worldPosition.x += 700 * dt; });
        expect([traffic.presses.length, traffic.spawned.length]).toEqual([0, 0]);
    });

    test('events and units with missing parts do no harm', () => {
        const traffic = createTraffic();
        traffic.connect();
        traffic.objects.push(createMatchUnit(1, { rules: {}, art: undefined, direction: undefined }), createMatchUnit(2, { name: undefined }));
        for (const type of [EventType.WeaponFire, EventType.ObjectLiftOff, EventType.ObjectLand, EventType.ObjectTeleport, EventType.ShipSubmergeChange]) {
            traffic.events.dispatch({ type } as any);
            traffic.events.dispatch({ type, weapon: {}, gameObject: traffic.objects[0], target: traffic.objects[0] } as any);
        }
        traffic.run(0.5, (dt) => traffic.objects.forEach((object) => { object.position.worldPosition.x += 500 * dt; }));
        expect(errors).not.toHaveBeenCalled();
    });

    test('a harvester throws up ore only while it works', () => {
        const traffic = createTraffic();
        const unit = Object.assign(new TestUnit(1, createProfile(Drive.Tracks)), { work: Work.None });
        traffic.traffic.follow(unit);
        traffic.run(1);
        expect(traffic.spawned).toHaveLength(0);
        unit.work = Work.Harvesting;
        traffic.run(1);
        expect(traffic.count('glint')).toBeGreaterThan(1);
        expect(traffic.count('clod')).toBeGreaterThan(3);
    });

    test('a harvester picks its ore up from the bottom of a crater', () => {
        const traffic = createTraffic();
        traffic.ground.relief = traffic.ctx.ground.relief = () => -70;
        const spawn = spyOn(traffic.ctx.particles, 'spawn');
        traffic.traffic.follow(Object.assign(new TestUnit(1, createProfile(Drive.Tracks)), { work: Work.Harvesting }));
        traffic.run(1);
        const glints = spawn.mock.calls.filter(([type]) => type === traffic.kit.glint);
        expect(glints.length).toBeGreaterThan(1);
        glints.forEach(([, , y]) => expect(y).toBeWithin(-70, -29));
    });

    test('takes its mesh along and stops listening when it is closed', () => {
        const { system, ctx, traffic, kit, settings } = createTraffic();
        const mesh = (kit.prints as any).batch.mesh;
        expect(ctx.root.children).toContain(mesh);
        traffic.follow(new TestUnit(1, createProfile(Drive.Tracks)));
        system.update(16);
        system.dispose();
        expect(ctx.root.children).not.toContain(mesh);
        const clear = spyOn(kit.prints, 'clear');
        settings.gore.value = false;
        expect(clear).not.toHaveBeenCalled();
        expect((traffic as any).roster.movers.size).toBe(0);
    });
});
