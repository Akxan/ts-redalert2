import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { TerrainType } from '@/engine/type/TerrainType';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { BodyType } from '@/engine/vfx/core/BodyPool';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { CALM } from '@/engine/vfx/core/WeatherPose';
import { Elements, getGale, getPressure } from '@/engine/vfx/exposure/Elements';
import { measureHull } from '@/engine/vfx/exposure/machines/HullShape';
import { Act, Acts, type Situation } from '@/engine/vfx/exposure/people/Acts';
import { Balance } from '@/engine/vfx/exposure/people/Balance';
import { readFigure, readUniform } from '@/engine/vfx/exposure/people/Figure';
import { createTraits } from '@/engine/vfx/exposure/people/Traits';
import { findUniform } from '@/engine/vfx/exposure/people/uniforms';
import { Stoop } from '@/engine/vfx/motion/Stoop';
import { Traction } from '@/engine/vfx/traction/Traction';
import { createFlyer, createHull, createMachine, createPerson, createVessel, startExposure } from './exposureFixture';
import { createPools } from './fixture';
import { isUntouched, placeAt } from './motionFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    expect(errors).toHaveBeenCalledTimes(0);
    errors.mockClear();
    getVisualQuality().setDeviceTier(EffectsQuality.High);
});
const middle = placeAt(12, 12);
/** Lean along the wind, positive with it. */
const along = ({ leanX, leanZ }: { leanX: number; leanZ: number }, x: number, z: number) => (leanX * x + leanZ * z) / Math.hypot(x, z);
const SIXTH_OF_A_CELL = 256 / 6;

describe('the wind', () => {
    test('pushes harder the faster it is, up to a limit', () => {
        const pushes = [0, 200, 600, 1000, 4000].map(getPressure);
        expect(pushes).toEqual([...pushes].sort((a, b) => a - b));
        expect(pushes[0]).toBe(0);
        expect(pushes[4]).toBeLessThanOrEqual(1.25);
        expect(getGale(300)).toBe(0);
        expect(getGale(5000)).toBe(1);
    });

    test('is stronger where a gust has arrived', () => {
        const { ctx, blow } = startExposure([]);
        blow(600, 0);
        ctx.weather.gustAt = (x) => (x < middle.x ? 1 : 0);
        const elements = new Elements(ctx);
        elements.begin({ dt: 0.1, realDt: 0.1, time: 1 });
        const [before, behind] = [-900, 900].map((dx) => elements.airAt(middle.x + dx, middle.z, { x: 0, z: 0 }).x);
        expect(before).toBeGreaterThan(behind * 1.5);
        expect(behind).toBeGreaterThan(0);
    });

    test('turns around the tornado and points to its middle', () => {
        const { ctx } = startExposure([]);
        ctx.weather.whirl = { x: middle.x, z: middle.z, radius: 1000, strength: 1 };
        const elements = new Elements(ctx);
        elements.begin({ dt: 0.1, realDt: 0.1, time: 1 });
        const air = elements.airAt(middle.x + 400, middle.z, { x: 0, z: 0 });
        expect(air.x).toBeLessThan(-100);
        expect(Math.abs(air.z)).toBeGreaterThan(Math.abs(air.x));
        expect(elements.airAt(middle.x + 1100, middle.z, { x: 0, z: 0 })).toEqual({ x: 0, z: 0 });
        expect(elements.whirlAt(middle.x + 1100, middle.z)).toBe(0);
        expect(elements.whirlAt(middle.x, middle.z)).toBe(1);
    });
});

describe('somebody on his feet', () => {
    const step = (balance: Balance, seconds: number, pressure: number, hold = 1) => {
        for (let time = 0; time < seconds; time += 1 / 60) {
            balance.step(1 / 60, time, pressure, hold);
        }
        return balance.lean;
    };

    test('leans against a wind he expects, is thrown by a gust and stumbles forward when it ends', () => {
        const balance = new Balance(createTraits(5));
        const steady = step(balance, 5, 0.6);
        expect(steady).toBeLessThan(-0.1);
        expect(step(balance, 0.25, 1.2)).toBeGreaterThan(steady + 0.1);
        step(balance, 6, 1.2);
        expect(step(balance, 0.2, 0)).toBeLessThan(steady);
        expect(Math.abs(step(balance, 6, 0))).toBeLessThan(0.02);
    });

    test('does one thing at a time and only what the weather asks for', () => {
        const elements = { hail: 0, ice: 0, heat: 0, snowfall: 0, sand: 0 } as Elements;
        const calm: Situation = { pressure: 0, surprise: 0, whirl: 0, isMoving: false, hasHat: true, isAnimal: false, burden: 0, idle: 9 };
        const collect = (weather: Partial<Elements>, situation: Partial<Situation>) => {
            const acts = new Acts(new VfxRandom(7), createTraits(3));
            const seen = new Set<Act>();
            for (let i = 0; i < 30 * 1200; i++) {
                acts.step(1 / 30, { ...elements, ...weather } as Elements, { ...calm, ...situation });
                seen.add(acts.current);
            }
            seen.delete(Act.None);
            return [...seen].sort((a, b) => a - b);
        };
        expect(collect({}, {})).toEqual([]);
        expect(collect({}, { pressure: 0.8 })).toEqual([Act.HoldHat, Act.ShieldFace]);
        expect(collect({}, { pressure: 0.8, hasHat: false })).toEqual([Act.ShieldFace]);
        expect(collect({ hail: 0.8 } as Elements, {})).toEqual([Act.Cover]);
        expect(collect({ heat: 1 } as Elements, {})).toEqual([Act.WipeBrow, Act.Drink]);
        expect(collect({ ice: 1 } as Elements, {})).toEqual([]);
        expect(collect({ ice: 1 } as Elements, { isMoving: true })).toEqual([Act.Slip, Act.Fall]);
        expect(collect({}, { whirl: 0.9 })).toEqual([Act.PressDown]);
        expect(collect({}, { isAnimal: true, burden: 1 })).toEqual([Act.Shake]);
    });

    test('keeps his feet where they are when his picture is bent', () => {
        const stoop = new Stoop();
        expect(stoop.follow({ ...CALM, leanX: 0.3, leanZ: -0.2, duck: 0.2 }, 0)).toBe(true);
        const pose = new THREE.Object3D();
        stoop.apply(pose, 52);
        const feet = new THREE.Vector3(45, 52, 45).applyMatrix4(pose.matrix);
        const head = new THREE.Vector3(45, 152, 45).applyMatrix4(pose.matrix);
        expect(feet.distanceTo(new THREE.Vector3(45, 52, 45))).toBeLessThan(1e-4);
        expect(head.x).toBeGreaterThan(60);
        expect(head.z).toBeLessThan(40);
        expect(head.y).toBeCloseTo(132, 0);
        // Small changes do not move the pixels.
        expect(stoop.follow({ ...CALM, leanX: 0.31, leanZ: -0.19, duck: 0.21, wayX: 2 }, 0)).toBe(false);
        // He is moved by whole pixels.
        expect(stoop.follow({ ...CALM, wayX: 12, wayZ: -12 }, 0)).toBe(true);
        const moved = new THREE.Object3D();
        stoop.apply(moved, 52);
        expect(moved.position.x).toBeCloseTo((3 * 128) / 30, 5);
        expect(moved.position.z).toBeCloseTo((-3 * 128) / 30, 5);
    });

    test('is measured in his picture: head, hips and the colour of his uniform', () => {
        const { shpRenderable: { builder }, palette } = createPerson().drawn;
        const figure = readFigure(builder)!;
        expect(figure.top - figure.foot).toBe(20);
        expect(figure.headX).toBeCloseTo(0.5, 0);
        expect(figure.hip[1] - figure.hip[0]).toBe(6);
        expect(readUniform(builder, palette)).toBe(findUniform(0x9c, 0x86, 0x58));
        expect(readFigure(undefined)).toBeUndefined();
    });
});

describe('soldiers', () => {
    test('lean against a gale, everybody in his own way, and are as the match has them when it is over', () => {
        const men = [10, 11, 12, 13].map((rx) => createPerson({}, rx, 12));
        const { run, blow, getPose } = startExposure(men);
        blow(850, 0);
        run(5);
        const leans = men.map((man) => along(getPose(man), 1, 0));
        expect(Math.max(...leans)).toBeLessThan(-0.05);
        expect(new Set(leans.map((lean) => lean.toFixed(3))).size).toBe(4);
        men.forEach(({ drawn }) => expect(drawn.poseObj.matrix.elements[4]).toBeLessThan(0));
        blow(0, 0);
        run(12);
        men.forEach(({ drawn }) => expect(isUntouched(drawn)).toBe(true));
    });

    test('who kneel behind sandbags or shoot give way less', () => {
        const [standing, kneeling, shooting] = [{}, { stance: StanceType.Deployed }, { isFiring: true }].map((options, i) => createPerson(options, 11 + i, 12));
        const { run, blow, getPose } = startExposure([standing, kneeling, shooting]);
        blow(1000, 0);
        run(5);
        const [free, low, busy] = [standing, kneeling, shooting].map((man) => Math.abs(along(getPose(man), 1, 0)));
        expect(low).toBeLessThan(free * 0.4);
        expect(busy).toBeLessThan(free);
    });

    test('never get further than a few pixels from their place', () => {
        const men = Array.from({ length: 6 }, (_, i) => createPerson({ isMoving: i > 2 }, 10 + i, 12));
        const { ctx, run, blow, getPose } = startExposure(men);
        Object.assign(ctx.weather, { ice: 1, hail: 1, gustAt: (x: number) => Math.abs(Math.sin(x + ctx.weather.gale)) });
        let furthest = 0;
        run(20, 30, (frame) => {
            blow(500 + 500 * Math.sin(frame / 9), 300 * Math.sin(frame / 31));
            men.forEach((man) => (furthest = Math.max(furthest, Math.hypot(getPose(man).wayX, getPose(man).wayZ))));
        });
        expect(furthest).toBeWithin(3, 26);
    });

    test('lie down near the tornado with the pictures of the game and get up again', () => {
        const [near, far] = [createPerson(), createPerson({}, 20, 12)];
        const { ctx, run } = startExposure([near, far]);
        ctx.weather.whirl = { x: middle.x + 200, z: middle.z, radius: 1200, strength: 1 };
        run(12);
        expect(near.drawn.poseFrame).toBe(120 + 6 * 3);
        expect(far.drawn.poseFrame).toBeUndefined();
        ctx.weather.whirl = undefined;
        run(10);
        expect(near.drawn.poseFrame).toBeUndefined();
    });

    test('get the picture of the match back at once when they fire or leave the screen', () => {
        const man = createPerson();
        const { ctx, run, seen } = startExposure([man]);
        ctx.weather.whirl = { x: middle.x + 200, z: middle.z, radius: 1200, strength: 1 };
        run(12);
        expect(man.drawn.poseFrame).toBeDefined();
        man.raw.isFiring = true;
        run(0.1);
        expect(man.drawn.poseFrame).toBeUndefined();
        man.raw.isFiring = false;
        run(12);
        expect(man.drawn.poseFrame).toBeDefined();
        seen.length = 0;
        run(0.1);
        expect(man.drawn.poseFrame).toBeUndefined();
        expect(ctx.weatherPoses.size).toBe(0);
    });

    test('drift on their parachutes with the wind and land where the match wants', () => {
        const man = createPerson({ stance: StanceType.Paradrop, zone: ZoneType.Air });
        const canopy = new THREE.Object3D();
        canopy.position.y = 104;
        man.drawn.getParachute = () => canopy;
        const { run, blow, getPose } = startExposure([man]);
        man.raw.position.worldPosition.y = 900;
        blow(0, 900);
        run(2);
        expect(getPose(man).wayZ).toBeGreaterThan(60);
        expect(canopy.position.z).toBeGreaterThan(30);
        // The cords end in his hands, however far both lean over.
        const hands = new THREE.Vector3(0, 150, 0);
        const cords = hands.clone().setY(hands.y - canopy.position.y).applyMatrix4(canopy.matrix);
        expect(cords.distanceTo(hands.applyMatrix4(man.drawn.poseObj.matrix))).toBeLessThan(1);
        man.raw.position.worldPosition.y = 20;
        run(1);
        expect(Math.hypot(getPose(man).wayX, getPose(man).wayZ)).toBeLessThan(3);
    });

    test('are covered by snow, rain and ice after a while', () => {
        const man = createPerson();
        const { ctx, run, system } = startExposure([man]);
        run(1);
        const covers = () => system.get3DObject().children.filter(({ renderOrder, visible }) => renderOrder === 2.5 && visible).length;
        expect(covers()).toBe(0);
        Object.assign(ctx.weather, { snowfall: 1 });
        run(12);
        expect(covers()).toBe(1);
    });
});

describe('vehicles', () => {
    test('rock in a storm, light ones more than heavy ones', () => {
        const [car, tank] = [createMachine({ name: 'CAR', rules: { weight: 1, strength: 120 } }), createMachine({ name: 'APOC', rules: { weight: 8, strength: 800 } }, 14, 12)];
        const { run, blow, getPose } = startExposure([car, tank]);
        blow(1000, 0);
        const most = [0, 0];
        run(4, 60, () => [car, tank].forEach((unit, i) => (most[i] = Math.max(most[i], Math.hypot(getPose(unit).leanX, getPose(unit).leanZ)))));
        expect(most[0]).toBeGreaterThan(most[1] * 1.5);
        expect(most[1]).toBeGreaterThan(0);
        expect(most[0]).toBeLessThan(0.4);
    });

    test('swing their tails out when they slide on ice, and nowhere else', () => {
        const car = createMachine({ name: 'CAR', rules: { weight: 2 } });
        const { ctx, run, getPose } = startExposure([car]);
        const traction = new Traction(0.3);
        ctx.traction.set(car.raw.id, traction);
        const turnAt = (ice: number, drift: number) => {
            ctx.weather.ice = ice;
            traction.drift = drift;
            run(0.1);
            return getPose(car).turn;
        };
        expect(Math.abs(turnAt(0, 20))).toBe(0);
        expect(turnAt(1, 20)).toBeWithin(-0.3, -0.05);
        expect(turnAt(1, -20)).toBeWithin(0.05, 0.3);
        expect(Math.abs(turnAt(1, 0))).toBe(0);
    });

    test('are tugged towards the tornado, but not far', () => {
        const car = createMachine({ name: 'CAR', rules: { weight: 1, strength: 120 } });
        const { ctx, run, getPose } = startExposure([car]);
        ctx.weather.whirl = { x: middle.x + 500, z: middle.z, radius: 1500, strength: 1 };
        let [sum, furthest] = [0, 0];
        run(4, 60, () => {
            sum += getPose(car).wayX;
            furthest = Math.max(furthest, Math.hypot(getPose(car).wayX, getPose(car).wayZ));
        });
        expect(sum / 240).toBeGreaterThan(5);
        expect(furthest).toBeLessThan(SIXTH_OF_A_CELL);
    });

    test('are measured once: deck, edges and the foremost place', () => {
        const section = createHull();
        const shape = measureHull(section);
        expect(measureHull(section)).toBe(shape);
        expect(shape.deck.length % 3).toBe(0);
        expect(shape.deck.filter((_, i) => i % 3 === 2).every((height) => height === 40)).toBe(true);
        expect(shape.front).toBe(55);
        expect(shape.rear).toBe(55);
        expect(shape.side).toBe(25);
        expect(shape.tip[0]).toBe(55);
        for (const { x, y, outX, outY } of shape.rims) {
            expect(Math.abs(x) === 55 || Math.abs(y) === 25).toBe(true);
            expect(x * outX + y * outY).toBeGreaterThan(0);
        }
    });

    test('let rain, hail, snow and ice run, jump and fall off them', () => {
        const tank = createMachine();
        const { ctx, run, exposure, blow } = startExposure([tank]);
        blow(500, 200);
        const count = (weather: object) => {
            Object.assign(ctx.weather, { rain: 0, hail: 0, snowfall: 0, ice: 0, heat: 0 }, weather);
            ctx.particles.clear();
            let sum = 0;
            run(6, 60, () => (sum += ctx.particles.count + (exposure as any).kit.overlay.count));
            return sum;
        };
        const dry = count({});
        for (const weather of [{ rain: 1 }, { hail: 1 }, { snowfall: 1 }, { ice: 1 }]) {
            expect(count(weather)).toBeGreaterThan(dry);
        }
        exposure.watch({ vehicles: [], infantry: [], aircraft: [] }, () => undefined);
        run(0.1);
        expect((exposure as any).kit.overlay.count).toBe(0);
    });
});

describe('ships and aircraft', () => {
    test('water breaks over the bow of a ship in a storm', () => {
        const ship = createVessel();
        const { run, blow, ctx, exposure } = startExposure([ship], () => ({ terrainType: TerrainType.Water }));
        run(2);
        const calm = ctx.particles.count;
        blow(1000, 300);
        let most = 0;
        run(12, 60, () => (most = Math.max(most, ctx.particles.count)));
        expect(calm).toBe(0);
        expect(most).toBeGreaterThan(20);
        expect((exposure as any).entries.size).toBe(1);
    });

    test('a gust carries a helicopter off and the pilot corrects', () => {
        const plane = createFlyer();
        plane.raw.position.worldPosition.y = 1200;
        const { run, blow, getPose } = startExposure([plane]);
        blow(300, 0);
        run(4);
        const before = getPose(plane).wayX;
        blow(1100, 0);
        let furthest = 0;
        run(1, 60, () => (furthest = Math.max(furthest, getPose(plane).wayX)));
        expect(furthest).toBeWithin(before + 8, 47);
        expect(getPose(plane).lift).toBeLessThanOrEqual(0);
        run(8);
        expect(Math.abs(getPose(plane).wayX)).toBeLessThan(3);
        // It hangs against a wind that stays.
        expect(getPose(plane).leanX).toBeLessThan(0);
    });
});

describe('loose things', () => {
    test('light ones roll with the wind, heavy ones stay', () => {
        const { bodies, sprite, palette } = createPools(24);
        const [light, heavy] = [0.3, 9].map((weight) => new BodyType({ sprite, palette: palette.row('master'), radius: 8, weight, bounce: 0.3, friction: 0.4, rest: 60 }));
        const places = [light, heavy].map((type, i) => {
            bodies.spawn(type, middle.x, 20, middle.z + i * 400, 0, 0, 0);
            return i;
        });
        const step = (seconds: number, x: number) => {
            for (let time = 0; time < seconds; time += 1 / 60) {
                bodies.blow(1 / 60, () => ({ x, y: 0, z: 0 }));
                bodies.update(1 / 60);
            }
        };
        const { x: positions } = bodies as unknown as { x: Float32Array };
        step(2, 0);
        const before = places.map((i) => positions[i]);
        step(3, 1100);
        expect(positions[0] - before[0]).toBeGreaterThan(300);
        expect(Math.abs(positions[1] - before[1])).toBeLessThan(5);
    });

    test('a heavy one that slides comes to rest in the worst gale', () => {
        const { bodies, sprite, palette } = createPools(24);
        bodies.spawn(new BodyType({ sprite, palette: palette.row('master'), radius: 8, weight: 6, bounce: 0.1, friction: 0.5, rest: 60 }), middle.x, 12, middle.z, 260, 0, 0);
        const { x } = bodies as unknown as { x: Float32Array };
        const wait = (seconds: number) => {
            for (let time = 0; time < seconds; time += 1 / 60) {
                bodies.blow(1 / 60, () => ({ x: 1400, y: 0, z: 0 }));
                bodies.update(1 / 60);
            }
            return x[0];
        };
        expect(wait(4)).toBe(wait(4));
    });

    test('a tornado carries light ones round and up and throws them out, heavy ones stay on the ground', () => {
        const { ctx, run } = startExposure([]);
        const { bodies, palette, kit } = ctx;
        const [light, heavy] = [0.4, 6].map((weight) => new BodyType({
            sprite: kit.sprites.chip, palette: palette.row('master'), radius: 8, weight, bounce: 0.3, friction: 0.4, rest: 60,
        }));
        const whirl = { x: middle.x, z: middle.z, radius: 1300, strength: 1 };
        const { x, y, z, types } = bodies as unknown as Record<'x' | 'y' | 'z', Float32Array> & { types: BodyType[] };
        const find = (type: BodyType) => types.indexOf(type);
        const track = { way: 0, angle: 0, height: 0, out: 0, lift: 0 };
        run(0.1);
        ctx.weather.whirl = whirl;
        for (const type of [light, heavy]) {
            bodies.spawn(type, middle.x + 320, 10, middle.z, 0, 0, 0);
        }
        run(20, 60, () => {
            const [one, other] = [find(light), find(heavy)];
            const angle = Math.atan2(z[one] - middle.z, x[one] - middle.x);
            track.way += Math.atan2(Math.sin(angle - track.angle), Math.cos(angle - track.angle));
            track.angle = angle;
            track.height = Math.max(track.height, y[one]);
            track.out = Math.max(track.out, Math.hypot(x[one] - middle.x, z[one] - middle.z));
            track.lift = Math.max(track.lift, y[other]);
        });
        // Counterclockwise seen from above: from the x axis away from z.
        expect(track.way).toBeLessThan(-Math.PI * 3);
        expect(track.height).toBeGreaterThan(400);
        expect(track.out).toBeGreaterThan(800);
        expect(track.lift).toBeLessThan(40);
    });

    test('only those that are wanted are lifted from the ground', () => {
        const { decals, sprite, palette, ground } = createPools(24);
        const [light, heavy] = [0.3, 4].map((weight) => new BodyType({ sprite, palette: palette.row('master'), radius: 8, weight }));
        for (const loose of [light, heavy]) {
            decals.add({ sprite, image: 0, palette: palette.row('master'), x: middle.x, y: ground.groundY(middle.x, middle.z), z: middle.z, seconds: 60, loose });
        }
        const lifted: BodyType[] = [];
        decals.lift(middle.x, 0, middle.z, 100, (type) => void lifted.push(type), (type) => type.weight < 1);
        expect(lifted).toEqual([light]);
    });
});

describe('the module', () => {
    const crowd = () => Array.from({ length: 90 }, (_, i) => createPerson({}, 4 + (i % 16), 4 + Math.floor(i / 16)));

    test('does nothing on the lowest level and only poses on a low one', () => {
        const units = [createPerson(), createMachine({}, 14, 12)];
        const { ctx, run, blow, exposure } = startExposure(units);
        const { overlay } = (exposure as any).kit;
        blow(900, 0);
        Object.assign(ctx.weather, { rain: 1 });
        run(2);
        expect(overlay.count).toBeGreaterThan(0);
        getVisualQuality().setDeviceTier(EffectsQuality.Low);
        run(1);
        expect(overlay.count).toBe(0);
        expect(ctx.weatherPoses.size).toBe(2);
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        run(1);
        expect(ctx.weatherPoses.size).toBe(0);
        units.forEach(({ drawn }) => expect(drawn.poseFrame).toBeUndefined());
    });

    test('looks after a limited number of units', () => {
        getVisualQuality().setDeviceTier(EffectsQuality.Low);
        const { ctx, run } = startExposure(crowd());
        run(0.2);
        expect(ctx.weatherPoses.size).toBe(70);
    });

    test('ends without a trace', () => {
        const units = [createPerson(), createMachine({}, 14, 12)];
        const { system, ctx, run, blow } = startExposure(units);
        blow(900, 0);
        run(2);
        system.dispose();
        expect(ctx.weatherPoses.size).toBe(0);
    });
});
