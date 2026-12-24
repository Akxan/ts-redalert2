import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { TerrainType } from '@/engine/type/TerrainType';
import { Coords } from '@/game/Coords';
import { BridgeOverlayTypes } from '@/game/map/BridgeOverlayTypes';
import type { SpriteRef } from '@/engine/vfx/core/SpriteBank';
import type { Footfall, Rolling, Underfoot } from '@/engine/vfx/core/Underfoot';
import { Family } from '@/engine/vfx/core/VfxPalette';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { Mover } from '@/engine/vfx/traffic/Mover';
import { Matter } from '@/engine/vfx/traffic/splash/Landings';
import { getFlightTime, getForce, getReach, launch, surfacing } from '@/engine/vfx/traffic/splash/splashPhysics';
import { Drive, type UnitProfile } from '@/engine/vfx/traffic/UnitProfile';
import { EffectsQuality, getQualityProfile } from '@/performance/quality/VisualQuality';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { TestUnit, createProfile, createTraffic } from './trafficFixture';

type Traffic = ReturnType<typeof createTraffic>;
const WATER = ['splash:veil', 'splash:strand', 'splash:bead'];
/** Everything that is thrown up, without the marks where it lands. */
const THROWN = [...WATER, 'splash:gush', 'splash:crown', 'plop'];
const road = () => createTraffic(24, () => ({ terrainType: TerrainType.Pavement }));

function drive(traffic: Traffic, profile: UnitProfile, speed = 700, seconds = 2, fps = 60, id = 1): TestUnit {
    const unit = new TestUnit(id, profile);
    traffic.traffic.follow(unit);
    traffic.run(seconds, (dt) => { unit.position.x += speed * dt; }, fps);
    return unit;
}
function splash({ speed = 700, heft = 1, depth = 6, drive: kind = Drive.Tracks, fps = 60 } = {}): number {
    const traffic = road();
    traffic.ground.water = () => depth;
    drive(traffic, createProfile(kind, { heft }), speed, 2, fps);
    return traffic.count(...THROWN);
}

describe('the force of a splash', () => {
    test('grows with speed, weight and depth', () => {
        expect(getForce(700, 1, 8)).toBeGreaterThan(getForce(350, 1, 8));
        expect(getForce(700, 1, 8)).toBeGreaterThan(getForce(700, 0.2, 8));
        expect(getForce(700, 1, 8)).toBeGreaterThan(getForce(700, 1, 3));
        expect(getForce(0, 1, 8)).toBe(0);
        expect(getForce(700, 1, 0)).toBe(0);
        // No wheel moves more water than its own width, however deep it is.
        expect(getForce(700, 1, 60)).toBe(getForce(700, 1, 8));
    });

    test('makes a splash higher and wider with the square of the speed', () => {
        const height = (speed: number) => launch(getForce(speed, 1, 8), 1).rise ** 2;
        expect(height(600) / height(300)).toBeCloseTo(4, 5);
        expect(getReach(getForce(600, 1, 8)) / getReach(getForce(300, 1, 8))).toBeCloseTo(4, 5);
    });

    test('throws the water of a heavy tank wider than its hull, and a drop stays in the air as long as its height takes', () => {
        const force = getForce(700, 1, 8);
        expect(getReach(force)).toBeGreaterThan(128);
        // Nearly two metres high.
        expect(getFlightTime(launch(force, 1).rise)).toBeLessThan(1.35);
    });

    test('stays below the surface where the water is higher than the axles', () => {
        expect([2, 8, 20].map(surfacing)).toEqual([1, 1, 1]);
        expect(surfacing(60)).toBeLessThan(0.5);
        expect(surfacing(120)).toBeLessThan(surfacing(60));
    });
});

describe('vehicles in a puddle', () => {
    test('throw up more the faster, the heavier and the deeper', () => {
        const usual = splash();
        expect(usual).toBeGreaterThan(100);
        expect(splash({ speed: 300 })).toBeLessThan(usual / 2);
        expect(splash({ heft: 0.2, drive: Drive.Wheels })).toBeLessThan(usual * 0.8);
        expect(splash({ depth: 3 })).toBeLessThan(usual * 0.8);
        expect(splash({ depth: 0 })).toBe(0);
    });

    test('throw up the same at 30 and at 144 frames per second', () => {
        const [slow, fast] = [splash({ fps: 30 }), splash({ fps: 144 })];
        expect(Math.abs(slow - fast) / fast).toBeLessThan(0.12);
    });

    test('throw nothing while the match stands still', () => {
        const traffic = road();
        traffic.ground.water = () => 6;
        const unit = drive(traffic, createProfile(Drive.Tracks), 700, 1);
        traffic.spawned.length = 0;
        (traffic.system as any).source.speed.value = 0;
        traffic.run(1, () => { unit.position.x += 10; });
        expect(traffic.spawned).toHaveLength(0);
    });
});

/** What rises around a unit that crosses such a ground, and where, seen from the middle of its hull. */
function watchHull(kind: Drive, terrainType: TerrainType, speed: number, height = 0) {
    const traffic = createTraffic(24, () => ({ terrainType }));
    const unit = new TestUnit(1, createProfile(kind));
    unit.position.y = height;
    traffic.traffic.follow(unit);
    const { ctx: { particles, sprites } } = traffic;
    const spawn = particles.spawn.bind(particles);
    const places: { sprite: SpriteRef; along: number; across: number; rise: number }[] = [];
    particles.spawn = (...args) => {
        places.push({ sprite: args[0].sprite, along: args[1] - unit.position.x, across: args[3] - unit.position.z, rise: args[5] });
        return spawn(...args);
    };
    traffic.run(2, (dt) => { unit.position.x += speed * dt; });
    return (...names: string[]) => places.filter(({ sprite }) => names.some((name) => sprites.get(name.includes(':') ? name : 'traffic:' + name) === sprite));
}

describe('ships', () => {
    const sail = (speed: number, kind = Drive.Ship) => watchHull(kind, TerrainType.Water, speed)(...WATER).map(({ rise }) => rise);

    test('throw up sheets at the bow, the more the faster, those of a hovercraft stay low', () => {
        expect(sail(100)).toHaveLength(0);
        expect(sail(400).length).toBeGreaterThan(10);
        expect(sail(700).length).toBeGreaterThan(sail(400).length * 2);
        expect(Math.max(...sail(700, Drive.Hover))).toBeLessThan(Math.max(...sail(700)) * 0.8);
    });
});

describe('a hovercraft', () => {
    const HIGH = 120;
    const DUST = ['dust', 'dustCloud', 'whiff'];
    afterEach(() => { viewFrame.isSolid = false; });

    test('tears off the water at the edge of its hull all around, where the hull is seen', () => {
        for (const isSolid of [true, false]) {
            viewFrame.isSolid = isSolid;
            const pieces = watchHull(Drive.Hover, TerrainType.Water, 0, HIGH)('splash:veil');
            // In the classic view something so high above the ground hides what lies farther back.
            const back = isSolid ? 0 : HIGH * 1.22;
            const [along, across] = [pieces.map((piece) => piece.along + back), pieces.map((piece) => piece.across + back)];
            for (const [ways, edge] of [[along, 100], [across, 60]] as const) {
                expect(Math.min(...ways)).toBeWithin(-edge - 7, -edge * 0.85);
                expect(Math.max(...ways)).toBeWithin(edge * 0.85, edge + 7);
            }
        }
    });

    test.each([['mist', TerrainType.Water, ['splash:haze']], ['dust', TerrainType.Dirt, DUST]] as const)('does not run over its own %s', (_, terrainType, names) => {
        viewFrame.isSolid = true;
        const front = (speed: number) => Math.max(...watchHull(Drive.Hover, terrainType, speed, HIGH)(...names).map(({ along }) => along));
        expect(front(0)).toBeGreaterThan(90);
        expect(front(500)).toBeWithin(60, 106);
        expect(watchHull(Drive.Hover, terrainType, 500, HIGH)(...names).filter(({ along, across }) => along > 90 && Math.abs(across) < 45)).toHaveLength(0);
    });

    test('presses the water of a pool down', () => {
        const traffic = road();
        traffic.ground.water = () => 20;
        drive(traffic, createProfile(Drive.Hover), 300, 1);
        expect(traffic.waves.length).toBeGreaterThan(10);
    });
});

describe('blood', () => {
    const cross = (blood: number, gore = true, rain = 0) => {
        const traffic = road();
        traffic.settings.gore.value = gore;
        traffic.ground.blood = (x) => (x > 1300 && x < 1500 ? blood : 0);
        traffic.ctx.weather.rain = rain;
        const spawn = spyOn(traffic.ctx.particles, 'spawn');
        drive(traffic, createProfile(Drive.Tracks));
        drive(traffic, createProfile(Drive.Boots), 400, 2, 60, 2);
        const { calls } = spawn.mock;
        return { drops: traffic.count('splash:thickStrand', 'splash:thickBead'), thrown: calls.map(([type]) => type), rows: new Set(calls.map((call) => call[8])), traffic };
    };

    test('flies out of a fresh pool, not off a dry stain', () => {
        expect(cross(0.8).drops).toBeGreaterThan(10);
        expect(cross(0.1).drops).toBe(0);
    });

    test('is not seen when the setting is off', () => {
        const { drops, traffic } = cross(0.8, false);
        expect(drops).toBe(0);
        expect(traffic.kit.prints.count).toBe(0);
    });

    test('lets light through where it is a thin sheet, its strings and drops stay thick', () => {
        const { thrown, traffic: { ctx: { sprites, palette }, kit: { footing: { tones } } } } = cross(0.8);
        const families = (name: string) => [...new Set(thrown.filter(({ sprite }) => sprite === sprites.get(name)).map(({ palettes }) => palette.familyOf(palettes[0])))];
        expect(families('splash:veil')).toEqual([Family.Water]);
        expect(families('splash:thickStrand')).toEqual([Family.Blood]);
        expect(families('splash:thickBead')).toEqual([Family.Blood]);
        // Mixed with the water of a pool there is no more than a colour left of it.
        expect([tones.pink, tones.bloody].map((row) => palette.familyOf(row))).toEqual([Family.Water, Family.Water]);
    });

    test('is thinner in the rain', () => {
        const { bloody } = cross(0).traffic.kit.footing.tones;
        expect(cross(0.8).rows).not.toContain(bloody);
        expect(cross(0.8, true, 1).rows).toContain(bloody);
    });

    test('that is still in the air when somebody switches it off leaves no spots', () => {
        const traffic = road();
        traffic.ground.blood = () => 0.8;
        const unit = drive(traffic, createProfile(Drive.Tracks), 700, 0.5);
        traffic.settings.gore.value = false;
        const add = spyOn(traffic.kit.prints, 'add');
        traffic.run(1, (dt) => { unit.position.x += 700 * dt; });
        expect(add).not.toHaveBeenCalled();
    });
});

describe('snow', () => {
    /** The road is free of snow from 1500 on. */
    const cross = (weather: { snow: number; snowfall: number; rain?: number }) => {
        const traffic = road();
        Object.assign(traffic.ctx.weather, weather);
        traffic.ground.snow = (x) => (x < 1500 ? weather.snow : 0);
        const prints = spyOn(traffic.kit.prints, 'add');
        drive(traffic, createProfile(Drive.Tracks));
        const { wet, snowy } = traffic.kit.splash.sprites;
        const find = (sprite: SpriteRef) => prints.mock.calls.filter((call) => call[0] === sprite).map(([, , x, , , , , seconds]) => ({ x, seconds: seconds! }));
        return { traffic, wet: find(wet.tread), snowy: find(snowy.tread) };
    };

    test('is thrown up as powder and lumps while it freezes, and as heavy slush in a thaw', () => {
        const frozen = cross({ snow: 0.9, snowfall: 0 }).traffic;
        expect(frozen.count('splash:powder')).toBeGreaterThan(5);
        expect(frozen.count('splash:slab')).toBeGreaterThan(2);
        expect(frozen.count('splash:thickBead')).toBe(0);
        for (const weather of [{ snow: 0.4, snowfall: 0 }, { snow: 0.9, snowfall: 0, rain: 0.8 }]) {
            const thaw = cross(weather).traffic;
            expect(thaw.count('splash:powder', 'splash:flurry', 'splash:slab', 'splash:twinkle')).toBe(0);
            expect(thaw.count('splash:thickBead')).toBeGreaterThan(5);
        }
    });

    test('sticks to the tracks and melts on the road to a wet print', () => {
        const { wet, snowy } = cross({ snow: 0.9, snowfall: 0 });
        expect(snowy.length).toBeGreaterThan(4);
        expect(Math.min(...snowy.map(({ x }) => x))).toBeGreaterThan(1499);
        expect(wet.map(({ x }) => x)).toEqual(snowy.map(({ x }) => x));
        wet.forEach(({ seconds }, i) => expect(seconds).toBeGreaterThan(snowy[i].seconds + 4));
        const slush = cross({ snow: 0.4, snowfall: 0 });
        expect(slush.snowy).toHaveLength(0);
        expect(slush.wet.length).toBeGreaterThan(4);
    });
});

describe('somebody who stands beside a puddle', () => {
    const pass = (distance: number, speed: number) => {
        const traffic = road();
        traffic.ground.water = () => 6;
        const bystander = new TestUnit(2, createProfile(Drive.Boots, { front: 20, rear: 20, side: 20 }));
        bystander.position.x = 1700;
        bystander.position.z += distance;
        traffic.traffic.follow(bystander);
        drive(traffic, createProfile(Drive.Tracks), speed, 1400 / speed);
        return traffic.count('splash:burst');
    };

    test('is hit by the water of a fast vehicle only', () => {
        expect(pass(130, 700)).toBeGreaterThan(0);
        expect(pass(130, 250)).toBe(0);
        expect(pass(400, 700)).toBe(0);
    });
});

describe('what comes out of the water', () => {
    const BOTTOM = -80;
    /** The whole ground lies as low as the bottom of a crater, with a pool up to x = 1500. */
    const leave = (depth: number, profile: UnitProfile, blood = 0) => {
        const traffic = createTraffic(24, () => ({ terrainType: TerrainType.Dirt }));
        traffic.ctx.ground.relief = () => BOTTOM;
        Object.assign(traffic.ground, { relief: () => BOTTOM, water: (x: number) => (x < 1500 ? depth : 0), blood: () => blood });
        const spawn = spyOn(traffic.ctx.particles, 'spawn');
        drive(traffic, profile, 500, 2);
        const bead = traffic.ctx.sprites.get('splash:bead');
        // What is thrown up rises at first.
        const drips = spawn.mock.calls.filter(([{ sprite }, x, , , , rise]) => sprite === bead && !rise && x > 1600).map(([, , y, , , , , , row]) => ({ y, row }));
        return { drips, tones: traffic.kit.footing.tones };
    };
    const boots = createProfile(Drive.Boots, { top: 60 });

    test('drips for a while, where it stands and not where the match has it', () => {
        const { drips, tones } = leave(20, boots);
        expect(drips.length).toBeGreaterThan(2);
        for (const { y, row } of drips) {
            expect(y).toBeWithin(BOTTOM, BOTTOM + 30);
            expect(row).toBe(tones.murky);
        }
    });

    test('drips blood if that was in the water', () => {
        const { drips, tones } = leave(20, boots, 1);
        expect(new Set(drips.map(({ row }) => row))).toEqual(new Set([tones.bloody]));
    });

    test('is a hull as well, but not one that only got its tracks wet', () => {
        const tank = createProfile(Drive.Tracks);
        expect(leave(60, tank).drips.length).toBeGreaterThan(2);
        expect(leave(6, tank).drips).toHaveLength(0);
    });

    test('loses the water longest that it was in the deepest', () => {
        const mover = new Mover(new TestUnit(1, boots));
        mover.soak(2, 7);
        mover.soak(0.7, 9);
        expect(mover).toMatchObject({ dripping: 2, dripRow: 7 });
    });
});

describe('spray behind the wheels', () => {
    const count = (wetness: number, speed: number, water: (x: number) => number = () => 0) => {
        const traffic = road();
        traffic.ctx.weather.wetness = wetness;
        traffic.ground.water = water;
        drive(traffic, createProfile(Drive.Wheels), speed, 1400 / speed);
        return traffic.count('splash:haze');
    };

    test('hangs over wet roads, the more the faster', () => {
        expect(count(1, 700)).toBeGreaterThan(8);
        expect(count(1, 200)).toBe(0);
        expect(count(0, 700)).toBe(0);
    });

    test('comes for a moment from wheels that were in a puddle', () => {
        const puddle = (x: number) => (x > 1200 && x < 1500 ? 6 : 0);
        expect(count(0, 900, puddle)).toBeGreaterThan(0);
        expect(count(0, 900, puddle)).toBeLessThan(count(1, 900));
    });
});

describe('the ground that is reported', () => {
    const listen = (traffic: Traffic) => {
        const steps: Footfall[] = [];
        const rolls: Rolling[] = [];
        traffic.ctx.signals.step.on((step) => steps.push({ ...step }));
        traffic.ctx.signals.roll.on((roll) => rolls.push({ ...roll }));
        return { steps, rolls };
    };
    const grounds: [Underfoot, TerrainType, (traffic: Traffic) => void][] = [
        ['earth', TerrainType.Dirt, () => { }],
        ['paved', TerrainType.Pavement, () => { }],
        ['rock', TerrainType.Cliff, () => { }],
        ['sand', TerrainType.Shore, () => { }],
        ['water', TerrainType.Water, () => { }],
        ['puddle', TerrainType.Pavement, ({ ground }) => { ground.water = () => 5; }],
        ['blood', TerrainType.Pavement, ({ ground }) => { ground.blood = () => 0.8; }],
        ['mud', TerrainType.Dirt, ({ ground }) => { ground.mud = () => 1; }],
        ['snow', TerrainType.Pavement, ({ ground, ctx }) => { ground.snow = () => 1; ctx.weather.snow = 1; }],
        ['slush', TerrainType.Pavement, ({ ground, ctx }) => { ground.snow = () => 0.4; ctx.weather.snow = 0.4; }],
    ];
    test.each(grounds)('is %s', (on, terrainType, prepare) => {
        const traffic = createTraffic(24, () => ({ terrainType }));
        const { steps, rolls } = listen(traffic);
        prepare(traffic);
        drive(traffic, createProfile(Drive.Boots), 400, 1);
        drive(traffic, createProfile(Drive.Tracks), 400, 1, 60, 2);
        expect(new Set(steps.map((step) => step.on))).toEqual(new Set([on]));
        expect(new Set(rolls.map((roll) => roll.on))).toEqual(new Set([on]));
    });

    test.each([['wood', BridgeOverlayTypes.minHighBridgeWoodId], ['paved', BridgeOverlayTypes.minHighBridgeConcreteId]] as const)('is %s on such a bridge', (on, overlayId) => {
        const traffic = createTraffic(24, () => ({ terrainType: TerrainType.Water }));
        const { steps, rolls } = listen(traffic);
        const bridge = {
            isBuilding: () => false, isOverlay: () => true, isBridge: () => true, isHighBridge: () => true,
            rules: {}, art: {}, tile: { z: 0 }, tileElevation: 4, overlayId,
        };
        traffic.place(bridge, Array.from({ length: 48 }, (_, i): [number, number] => [i % 24, i < 24 ? 3 : 4]), true);
        const units = [Drive.Boots, Drive.Wheels].map((kind, i) => new TestUnit(i + 1, createProfile(kind)));
        units.forEach((unit) => {
            unit.position.y = Coords.tileHeightToWorld(4);
            traffic.traffic.follow(unit);
        });
        traffic.run(1, (dt) => units.forEach(({ position }) => { position.x += 400 * dt; }));
        expect(new Set(steps.map((step) => step.on))).toEqual(new Set([on]));
        expect(new Set(rolls.map((roll) => roll.on))).toEqual(new Set([on]));
    });

    test('says how heavy the foot is', () => {
        const traffic = road();
        const { steps } = listen(traffic);
        const weigh = (kind: Drive, heft: number, id: number) => {
            steps.length = 0;
            drive(traffic, createProfile(kind, { heft }), 300, 1, 60, id);
            return steps[0].weight;
        };
        expect(weigh(Drive.Paws, 0.2, 1)).toBeCloseTo(0.2, 5);
        expect(weigh(Drive.Boots, 0.2, 2)).toBe(1);
        expect(weigh(Drive.Legs, 0.2, 3)).toBeLessThan(1);
        expect(weigh(Drive.Legs, 1, 4)).toBeCloseTo(8, 5);
    });

    test('comes with every step, and about five times a second from a vehicle that moves', () => {
        const traffic = road();
        const { steps, rolls } = listen(traffic);
        drive(traffic, createProfile(Drive.Boots), 58 * 6, 2);
        expect(steps.length).toBeGreaterThan(10);
        expect(steps.length).toBeLessThan(14);
        expect(steps[0]).toMatchObject({ weight: 1, y: 0 });
        const tank = drive(traffic, createProfile(Drive.Tracks), 500, 2, 60, 2);
        expect(rolls.length).toBeGreaterThan(8);
        expect(rolls.length).toBeLessThan(12);
        expect(rolls[0]).toMatchObject({ id: 2, way: 'tracks', heft: 1, depth: 0 });
        rolls.length = 0;
        traffic.run(1, () => { tank.position.x += 0; });
        expect(rolls.length).toBeLessThan(2);
    });

    test('stays unknown out of view', () => {
        const traffic = road();
        const { steps, rolls } = listen(traffic);
        const { source } = traffic.system as any;
        source.scene.viewport.width = source.scene.viewport.height = 10;
        drive(traffic, createProfile(Drive.Boots), 400, 1);
        drive(traffic, createProfile(Drive.Tracks), 400, 1, 60, 2);
        expect(steps).toHaveLength(0);
        expect(rolls).toHaveLength(0);
    });

    test('is not told more than fifty times a second, however many march', () => {
        const traffic = road();
        const heard = mock(() => { });
        traffic.ctx.signals.step.on(heard);
        const units = Array.from({ length: 120 }, (_, i) => new TestUnit(i + 1, createProfile(Drive.Boots)));
        units.forEach((unit) => traffic.traffic.follow(unit));
        const march = (dt: number) => units.forEach(({ position }) => { position.x += 400 * dt; });
        traffic.run(1, march);
        heard.mockClear();
        traffic.run(2, march);
        expect(heard.mock.calls.length).toBeGreaterThan(50);
        expect(heard.mock.calls.length).toBeLessThan(130);
    });
});

describe('limits', () => {
    afterEach(() => getVisualQuality().setDeviceTier(EffectsQuality.High));

    test('only so many drops leave a mark, however many come down', () => {
        const traffic = road();
        const { landings } = traffic.kit.splash;
        const add = spyOn(traffic.kit.prints, 'add');
        traffic.run(1, () => {
            for (let i = 0; i < 20; i++) {
                landings.land(Matter.Blood, 1000 + i * 20, 0, 1000);
                landings.land(Matter.Water, 1000 + i * 20, 0, 1200);
            }
        });
        expect(add.mock.calls.length).toBeGreaterThan(4);
        expect(add.mock.calls.length).toBeLessThan(15);
        expect(traffic.count('splash:spot')).toBeGreaterThan(10);
        expect(traffic.count('splash:spot')).toBeLessThan(40);
    });

    test('nothing flies where nobody sees it', () => {
        const traffic = road();
        traffic.ground.water = () => 6;
        const { source } = traffic.system as any;
        source.scene.viewport.width = source.scene.viewport.height = 10;
        drive(traffic, createProfile(Drive.Tracks));
        expect(traffic.count(...THROWN)).toBe(0);
    });

    test('weak devices throw fewer drops, strings of them instead of single ones', () => {
        const traffic = road();
        traffic.ground.water = () => 6;
        const usual = splash();
        traffic.traffic.onQualityChange(getQualityProfile(EffectsQuality.Low));
        drive(traffic, createProfile(Drive.Tracks));
        expect(traffic.count('splash:bead')).toBe(0);
        expect(traffic.count('splash:strand')).toBeGreaterThan(10);
        expect(traffic.count('splash:veil')).toBeGreaterThan(20);
        expect(traffic.count(...THROWN)).toBeLessThan(usual * 0.75);
    });

    test('a hundred tanks in the water leave room for everything else', () => {
        for (const tier of [EffectsQuality.Minimal, EffectsQuality.Medium, EffectsQuality.High] as const) {
            getVisualQuality().setDeviceTier(tier);
            const traffic = road();
            traffic.ground.water = () => 8;
            const units = Array.from({ length: 100 }, (_, i) => new TestUnit(i + 1, createProfile(Drive.Tracks)));
            units.forEach((unit, i) => {
                unit.position.z = 300 + i * 50;
                traffic.traffic.follow(unit);
            });
            traffic.run(1.5, (dt) => units.forEach(({ position }) => { position.x += 700 * dt; }));
            expect(traffic.ctx.particles.count).toBeGreaterThan(50);
            expect(traffic.ctx.particles.count).toBeLessThanOrEqual(getQualityProfile(tier).maxParticles * 0.8 + 1);
        }
    });
});
