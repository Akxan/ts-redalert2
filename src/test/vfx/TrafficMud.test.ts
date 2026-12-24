import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { ShroudType } from '@/game/map/MapShroud';
import { LocomotorType } from '@/game/type/LocomotorType';
import { SpeedType } from '@/game/type/SpeedType';
import { dampnessOf, Dirt, dirtOf } from '@/engine/vfx/traffic/Dirt';
import { Drive, type UnitProfile } from '@/engine/vfx/traffic/UnitProfile';
import { TestUnit, createProfile, createTraffic } from './trafficFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => errors.mockClear());

const DUST = ['dust', 'dustCloud', 'whiff'];
type Traffic = ReturnType<typeof createTraffic>;
/** Drives a unit along x after it has stood still for a moment. */
function drive(traffic: Traffic, profile: UnitProfile, speed = 700, seconds = 2): TestUnit {
    const unit = new TestUnit(1, profile);
    traffic.traffic.follow(unit);
    traffic.run(0.5);
    traffic.run(seconds, (dt) => { unit.position.x += speed * dt; });
    return unit;
}
/** A meadow that is soaked everywhere, or only up to `end`, with a road behind it. */
function createMeadow(end = Infinity, size = 24): Traffic {
    const traffic = createTraffic(size, (rx) => ({ terrainType: rx * 256 >= end ? TerrainType.Pavement : TerrainType.Clear }));
    traffic.ground.mud = (x) => (x < end ? 1 : 0);
    traffic.ctx.weather.wetness = 0;
    return traffic;
}
/** Velocity and place of the particles with one of these pictures. */
function watch(traffic: Traffic, ...sprites: string[]) {
    const { particles, sprites: bank } = traffic.ctx;
    const seen: { x: number; z: number; vx: number; vy: number; vz: number; palette: number | undefined }[] = [];
    const spawn = particles.spawn.bind(particles);
    particles.spawn = (...args) => {
        const [type, x, , z, vx = 0, vy = 0, vz = 0, , palette] = args;
        if (sprites.some((name) => bank.get('traffic:' + name) === type.sprite)) {
            seen.push({ x, z, vx, vy, vz, palette });
        }
        return spawn(...args);
    };
    return seen;
}
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

describe('vehicles in mud', () => {
    test('throw lumps and brown spray backwards and aside, and no dust', () => {
        const traffic = createMeadow();
        const clods = watch(traffic, 'clod');
        const spray = watch(traffic, 'spray');
        drive(traffic, createProfile(Drive.Tracks));
        expect(traffic.count(...DUST)).toBe(0);
        expect(clods.length).toBeGreaterThan(20);
        expect(spray.length).toBeGreaterThan(5);
        const { mud, spatter } = traffic.kit.footing.tones;
        expect(clods.every(({ palette }) => palette === mud || palette === spatter)).toBe(true);
        expect(spray.every(({ palette }) => palette === mud)).toBe(true);
        expect(mean(clods.map(({ vx }) => vx))).toBeLessThan(-150);
        expect(mean(clods.map(({ vy }) => vy))).toBeGreaterThan(150);
        expect(mean(clods.map(({ z, vz }) => vz * Math.sign(z - 1000)))).toBeGreaterThan(20);
    });

    test('throw more of it when they are fast', () => {
        const count = (speed: number) => {
            const traffic = createMeadow();
            drive(traffic, createProfile(Drive.Tracks), speed, 2100 / speed);
            return traffic.count('clod');
        };
        expect(count(900)).toBeGreaterThan(count(250) * 1.3);
    });

    test('dig themselves in when they start, heavy ones for longer', () => {
        const start = (heft: number, mud: number) => {
            const traffic = createMeadow();
            traffic.ground.mud = () => mud;
            const clods = watch(traffic, 'clod');
            drive(traffic, createProfile(Drive.Tracks, { heft }), 60, 1.5);
            return { clods: clods.length, smoke: traffic.count('soot', 'belch'), depth: traffic.presses.length };
        };
        const [heavy, light, dry] = [start(1, 1), start(0.2, 1), start(1, 0)];
        expect(heavy.clods).toBeGreaterThan(light.clods * 1.5);
        expect(heavy.smoke).toBeGreaterThan(dry.smoke * 1.5);
        expect(heavy.depth).toBeGreaterThan(dry.depth * 2);
        expect(dry.clods).toBe(0);
    });

    test('leave brown prints on a road that get weaker and end, and drop some lumps', () => {
        const traffic = createMeadow(1280);
        const prints = spyOn(traffic.kit.prints, 'add');
        const clods = watch(traffic, 'clod');
        drive(traffic, createProfile(Drive.Tracks), 700, 4);
        const { mud } = traffic.kit.footing.tones;
        const { z: middle } = new TestUnit(1, createProfile(Drive.Tracks)).position;
        const brown = prints.mock.calls
            .filter(([sprite, palette, x, , z]) => sprite === traffic.kit.sprites.tread && palette === mud && x >= 1280 && z < middle)
            .map(([, , x, , , , , seconds, , wear]) => ({ x, seconds, wear: wear! }));
        expect(brown.length).toBeGreaterThan(8);
        brown.slice(1).forEach(({ x, wear }, i) => {
            expect(x).toBeGreaterThan(brown[i].x);
            expect(wear).toBeGreaterThan(brown[i].wear);
        });
        const last = brown.at(-1)!.x;
        expect(last).toBeGreaterThan(1280 + 500);
        expect(last).toBeLessThan(1280 + 1800);
        expect(clods.some(({ x }) => x > 1500)).toBe(true);
        expect(clods.every(({ x }) => x < last + 200)).toBe(true);
    });

    test('leave prints that rain washes off a road', () => {
        const seconds = [0, 1].map((rain) => {
            const traffic = createMeadow(1280);
            traffic.ctx.weather.rain = rain;
            const prints = spyOn(traffic.kit.prints, 'add');
            drive(traffic, createProfile(Drive.Tracks), 700, 2);
            return Math.max(...prints.mock.calls.filter(([, , x]) => x >= 1280).map(([, , , , , , , time]) => time));
        });
        expect(seconds[1]).toBeLessThan(seconds[0] * 0.5);
        expect(seconds[1]).toBeGreaterThan(5);
    });
});

describe('lumps', () => {
    test('leave spots where they fall down, but only so many', () => {
        const traffic = createMeadow(1100);
        const spots = spyOn(traffic.kit.prints, 'addSpot');
        const { footing } = traffic.kit;
        for (let i = 0; i < 30; i++) {
            traffic.kit.clods(20, footing.read(1000, 0, 1000), 1000, 1000, 400, 0, 300);
            traffic.run(0.1);
        }
        traffic.run(1);
        expect(spots.mock.calls.length).toBeGreaterThan(50);
        expect(traffic.kit.prints.count).toBeGreaterThan(10);
        expect(traffic.kit.prints.count).toBeLessThan(8 + 5 * 12);
        // They sink into the mud where they came from.
        expect(spots.mock.calls.every(([, , x]) => x >= 1100)).toBe(true);
    });

    test('disappear in water', () => {
        const traffic = createMeadow(1100);
        traffic.ground.water = (x) => (x > 1100 ? 20 : 0);
        const spots = spyOn(traffic.kit.prints, 'addSpot');
        traffic.kit.clods(200, traffic.kit.footing.read(1000, 0, 1000), 1000, 1000, 400, 0, 300);
        traffic.run(1.5);
        expect(spots).not.toHaveBeenCalled();
    });
});

describe('soldiers in mud', () => {
    test('sink in with every step and splash a little', () => {
        const traffic = createMeadow();
        const prints = spyOn(traffic.kit.prints, 'add');
        const splashes = watch(traffic, 'plop', 'drop');
        drive(traffic, createProfile(Drive.Boots), 300, 4);
        expect(prints.mock.calls.length).toBeGreaterThan(15);
        expect(traffic.presses).toHaveLength(prints.mock.calls.length);
        expect(traffic.presses.every(({ halfWidth, strength }) => halfWidth < 8 && strength > 1)).toBe(true);
        expect(traffic.count(...DUST)).toBe(0);
        const { mud } = traffic.kit.footing.tones;
        expect(splashes.length).toBeGreaterThan(5);
        expect(splashes.every(({ palette }) => palette === mud)).toBe(true);
    });

    test('leave no holes in firm grass', () => {
        const traffic = createTraffic();
        drive(traffic, createProfile(Drive.Boots), 300, 3);
        expect(traffic.presses).toHaveLength(0);
    });
});

describe('a hovercraft above mud', () => {
    test('blows up brown spray instead of dust', () => {
        const traffic = createMeadow();
        const spray = watch(traffic, 'spray');
        drive(traffic, createProfile(Drive.Hover), 500, 2);
        expect(spray.length).toBeGreaterThan(5);
        expect(spray.every(({ palette }) => palette === traffic.kit.footing.tones.mud)).toBe(true);
        expect(traffic.count(...DUST)).toBe(0);
    });
});

describe('dirt on units', () => {
    const createDirt = (count = 1) => {
        const traffic = createTraffic(80);
        const paint = mock((_unit: object, _amount: number, _dampness: number) => { });
        const dirt = new Dirt(traffic.ctx, traffic.kit.footing, paint);
        const units = Array.from({ length: count }, () => ({
            isSpawned: true, isVehicle: () => true, isInfantry: () => false, position: { worldPosition: { x: 1000, y: 0, z: 1000 } },
        }));
        let time = 0;
        const run = (seconds: number, speed = 0, fps = 30) => {
            for (let i = 0; i < Math.round(seconds * fps); i++) {
                units.forEach(({ position }) => { position.worldPosition.x += speed / fps; });
                dirt.update(1 / fps, (time += 1 / fps), () => units);
            }
        };
        return { ...traffic, paint, units, unit: units[0], run };
    };
    /** A unit that is covered with mud and stands on dry ground now. */
    const createDirty = () => {
        const dirty = createDirt();
        dirty.ground.mud = () => 1;
        dirty.run(8, 500);
        dirty.ground.mud = () => 0;
        return dirty;
    };

    test('grows on the way through mud, not while standing in it and not on dry ground', () => {
        const { ground, unit, run } = createDirt();
        run(5, 500);
        run(1);
        ground.mud = () => 1;
        run(5);
        expect(dirtOf(unit)).toBe(0);
        run(2, 500);
        const some = dirtOf(unit);
        expect(some).toBeGreaterThan(0.2);
        run(8, 500);
        expect(dirtOf(unit)).toBeGreaterThan(Math.max(0.85, some));
        expect(dirtOf(unit)).toBeLessThanOrEqual(1);
        expect(dampnessOf(unit)).toBeGreaterThan(0.9);
        expect(dirtOf({})).toBe(0);
    });

    test('is the same at every frame rate', () => {
        const amounts = [15, 30, 60, 144].map((fps) => {
            const { ground, unit, run } = createDirt();
            ground.mud = () => 0.7;
            run(4, 500, fps);
            return dirtOf(unit);
        });
        amounts.forEach((amount) => expect(Math.abs(amount - amounts[0])).toBeLessThan(0.08));
    });

    test('dries to light dust within two minutes and falls off on the way', () => {
        const { unit, run } = createDirty();
        const fresh = dirtOf(unit);
        run(120);
        expect(dampnessOf(unit)).toBe(0);
        const dusty = dirtOf(unit);
        expect(dusty).toBeGreaterThan(fresh * 0.8);
        run(25, 500);
        expect(dirtOf(unit)).toBeLessThan(dusty * 0.75);
    });

    test('is washed off by heavy rain within minutes and by a ford at once', () => {
        const drizzle = createDirty();
        const storm = createDirty();
        const ford = createDirty();
        const fresh = dirtOf(ford.unit);
        drizzle.ctx.weather.rain = 0.2;
        storm.ctx.weather.rain = 1;
        ford.ground.water = () => 20;
        drizzle.run(60);
        storm.run(60);
        ford.run(8);
        expect(dirtOf(drizzle.unit)).toBeGreaterThan(fresh * 0.85);
        expect(dirtOf(storm.unit)).toBeLessThan(fresh * 0.5);
        expect(dampnessOf(storm.unit)).toBeGreaterThan(0.9);
        expect(dirtOf(ford.unit)).toBeLessThan(0.05);
        storm.run(400);
        expect(dirtOf(storm.unit)).toBe(0);
        // The last picture is a clean one, then there is nothing left to do.
        expect(storm.paint.mock.calls.at(-1)!.slice(1)).toEqual([0, dampnessOf(storm.unit)]);
        const { length } = storm.paint.mock.calls;
        storm.run(5);
        expect(storm.paint.mock.calls).toHaveLength(length);
    });

    test('does not reach whoever is in the air or was somewhere else for long', () => {
        const { ground, unit, run } = createDirt();
        run(1);
        ground.mud = () => 1;
        unit.position.worldPosition.y = 300;
        run(5, 500);
        expect(dirtOf(unit)).toBe(0);
        unit.position.worldPosition.y = 0;
        unit.isSpawned = false;
        run(30, 100);
        unit.isSpawned = true;
        run(1);
        expect(dirtOf(unit)).toBe(0);
    });

    test('is looked after by turns, however many units there are', () => {
        const { ground, units, run, kit } = createDirt(300);
        const read = spyOn(kit.footing, 'read');
        ground.mud = () => 1;
        run(3, 500);
        expect(units.every((unit) => dirtOf(unit) > 0.3)).toBe(true);
        // Everybody about every 0.4 seconds.
        expect(read.mock.calls.length).toBeLessThan((300 * 3) / 0.4 + 300);
    });

    test('is painted on units of the match, also when it gathered where nobody looked', () => {
        const traffic = createTraffic(60);
        traffic.connect(ShroudType.Unexplored);
        traffic.ground.mud = () => 1;
        const setDirt = mock((_amount: number, _dampness: number) => { });
        const type = { locomotor: LocomotorType.Vehicle, speedType: SpeedType.Track, weight: 3 };
        const tank = {
            id: 1, name: 'TANK', rules: type, art: {}, isSpawned: true, direction: 270, position: { worldPosition: { x: 1000, y: 0, z: 1000 } },
            isTechno: () => true, isBuilding: () => false, isInfantry: () => false, isAircraft: () => false, isVehicle: () => true, drawn: { setDirt },
        };
        const ghost = { ...tank, id: 2, drawn: undefined, position: { worldPosition: { x: 1000, y: 0, z: 2000 } } };
        traffic.objects.push(tank, ghost);
        traffic.run(4, (dt) => [tank, ghost].forEach(({ position }) => { position.worldPosition.x += 700 * dt; }));
        expect(dirtOf(tank)).toBeGreaterThan(0.6);
        expect(dirtOf(ghost)).toBeCloseTo(dirtOf(tank), 1);
        expect(setDirt.mock.calls.at(-1)).toEqual([dirtOf(tank), dampnessOf(tank)]);
        expect(traffic.presses).toHaveLength(0);
        expect(errors).not.toHaveBeenCalled();
    });
});

test('nothing happens in mud while the match is paused', () => {
    const traffic = createMeadow();
    const unit = drive(traffic, createProfile(Drive.Tracks));
    const { x } = unit.position;
    traffic.speed.value = Number.EPSILON;
    traffic.spawned.length = traffic.presses.length = 0;
    traffic.run(2);
    expect([traffic.spawned.length, traffic.presses.length, unit.position.x]).toEqual([0, 0, x]);
});
