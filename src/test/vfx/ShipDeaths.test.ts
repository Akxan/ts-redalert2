import * as THREE from 'three';
import { afterEach, describe, expect, test } from 'bun:test';
import { VfxRandom } from '@/engine/vfx/core/VfxRandom';
import { Film } from '@/engine/vfx/core/OpenWater';
import { chooseFate } from '@/engine/vfx/wreck/death/ship/chooseFate';
import { breakInTwo, burnDown, capsize, ditch, dragUnder, holed, implode, somersault, swamp } from '@/engine/vfx/wreck/death/ship/fates';
import { Foundering, type Course } from '@/engine/vfx/wreck/death/ship/Foundering';
import { getYaw, readHull } from '@/engine/vfx/wreck/death/ship/HullShape';
import { Blow, Vessel } from '@/engine/vfx/wreck/death/ship/vessel';
import { WreckModule } from '@/engine/vfx/wreck/WreckModule';
import { WeaponType } from '@/game/WeaponType';
import { DeathType } from '@/game/gameobject/common/DeathType';
import { LocomotorType } from '@/game/type/LocomotorType';
import { SpeedType } from '@/game/type/SpeedType';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { createSea, createShip, SEA, TILE } from './seaFixture';
import { FAST, Stillness, WARM } from './stillness';

const SECONDS_OF_A_WRECK = 48;

function createHarbour() {
    const wreck = new WreckModule();
    const sea = createSea({ others: [wreck] });
    const deaths = (wreck.ships as any).deaths;
    return {
        ...sea, wreck, deaths, fires: (sea.module as any).fires,
        hulls: () => sea.ctx.root.children.filter(({ name }) => name === 'vfx_hulk').length,
        sink: (ship: any, attacker?: object) => sea.kill(ship, attacker),
    };
}
const COURSE: Course = { delay: 0, fill: 3, pitch: 0, roll: 0, settle: 8, holds: 8, dive: 60 };
function sail(course: Partial<Course>, seconds: number, fps = 30, start: Partial<Foundering> = {}): Foundering {
    const motion = Object.assign(new Foundering({ ...COURSE, ...course }, 1), start);
    for (let i = Math.round(seconds * fps); i > 0; i--) {
        motion.update(1 / fps);
    }
    return motion;
}

afterEach(() => getVisualQuality().setDeviceTier(EffectsQuality.High));

describe('Hulls that fill with water', () => {
    test('water on one side turns a ship over until its bottom is up', () => {
        expect(Math.abs(sail({ roll: 1, capsizes: true }, 1.5).roll)).toBeLessThan(0.8);
        expect(sail({ roll: 1, capsizes: true, holds: 20 }, 14).roll).toBeGreaterThan(2.4);
        expect(sail({ roll: -1, capsizes: true, holds: 20 }, 14).roll).toBeLessThan(-2.4);
    });
    test('the end with the hole goes down first', () => {
        expect(sail({ pitch: -0.4 }, 6).pitch).toBeLessThan(-0.25);
    });
    test('without air in it nothing holds it any more', () => {
        expect(sail({}, 7.5).heave).toBeGreaterThan(-20);
        expect(sail({}, 13).heave).toBeLessThan(-150);
    });
    test('what falls out of the air is caught by the water', () => {
        const falling = sail({}, 0.2, 60, { heave: 130 });
        expect(falling.isInAir).toBe(true);
        const swimming = sail({}, 1.2, 60, { heave: 130 });
        expect(swimming.isInAir).toBe(false);
        expect(swimming.heave).toBeGreaterThan(-90);
    });
    test('slow computers show the same motion', () => {
        const [slow, fast] = [12, 120].map((fps) => sail({ roll: 1, capsizes: true, pitch: 0.2 }, 6, fps));
        expect(Math.abs(slow.roll - fast.roll)).toBeLessThan(0.06);
        expect(Math.abs(slow.pitch - fast.pitch)).toBeLessThan(0.02);
        expect(Math.abs(slow.heave - fast.heave)).toBeLessThan(2);
    });
});
describe('The way a ship ends', () => {
    const count = (vessel: Vessel, blow: Blow) => {
        const random = new VfxRandom(5);
        return new Set(Array.from({ length: 200 }, () => chooseFate(vessel, blow, false, random)));
    };
    test('depends on the weapon and on chance', () => {
        expect(count(Vessel.Warship, Blow.Torpedo)).toEqual(new Set([holed, breakInTwo, capsize]));
        expect(count(Vessel.Warship, Blow.Shell)).toEqual(new Set([breakInTwo, burnDown, capsize]));
        expect(count(Vessel.Warship, Blow.Light).has(breakInTwo)).toBe(false);
        expect(count(Vessel.Liner, Blow.Shell).has(breakInTwo)).toBe(false);
        expect(count(Vessel.Carrier, Blow.Heat)).toEqual(new Set([burnDown]));
    });
    test('depends on the ship', () => {
        expect(count(Vessel.Submarine, Blow.Shell)).toEqual(new Set([implode]));
        expect(count(Vessel.Lander, Blow.Shell)).toEqual(new Set([swamp]));
        expect(count(Vessel.Boat, Blow.Shell)).toEqual(new Set([somersault]));
        expect(count(Vessel.Aircraft, Blow.Shell)).toEqual(new Set([ditch]));
        expect(chooseFate(Vessel.Warship, Blow.Light, true, new VfxRandom(1))).toBe(dragUnder);
    });
});
describe('Hulls taken over from the match', () => {
    test('are measured in the space of the ship, whichever way it heads', () => {
        const ship = createShip(10, 10);
        for (const direction of [0, 45, 180, 290]) {
            ship.drawn.mainObj.rotation.y = (direction * Math.PI) / 180;
            const shape = readHull(ship.drawn)!;
            expect(shape.front - shape.rear).toBeCloseTo(460, 0);
            expect(shape.half).toBeCloseTo(50, 0);
            expect(shape.top).toBeCloseTo(58, 0);
            expect(shape.parts.map(({ isOnDeck }) => isOnDeck)).toEqual([false, true]);
        }
        expect(getYaw(90) - getYaw(0)).toBeCloseTo(Math.PI / 2, 5);
    });
    test('keep their shape when the match is some steps ahead of its picture', () => {
        const { sink, deaths } = createHarbour();
        deaths.choose = () => capsize;
        const ship = createShip(12, 20);
        ship.direction = 100;
        ship.position.worldPosition.x += 180;
        sink(ship);
        const [{ shape, hulks: [hulk] }] = deaths.ships;
        expect(shape.half).toBeCloseTo(50, 0);
        expect([shape.front, shape.rear]).toEqual([expect.closeTo(230, 0), expect.closeTo(-230, 0)]);
        expect([hulk.x, hulk.z]).toEqual([expect.closeTo(12 * TILE + 180, 0), expect.closeTo(20 * TILE, 0)]);
        expect(hulk.yaw).toBeCloseTo(getYaw(100), 5);
    });
    test('start the way in which they were drawn: lifted and tilted by an explosion', () => {
        const { sink, deaths } = createHarbour();
        deaths.choose = () => burnDown;
        const ship = createShip(12, 20);
        const { mainObj } = ship.drawn;
        mainObj.parent.position.y = 70;
        mainObj.rotation.set(0.2, Math.PI, -0.1, 'YXZ');
        mainObj.updateWorldMatrix(true, true);
        const [bow, mast] = [[0, 30, -200], [40, 80, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z).applyMatrix4(mainObj.matrixWorld));
        sink(ship);
        const [{ shape, hulks: [hulk] }] = deaths.ships;
        expect(shape.half).toBeCloseTo(50, 0);
        expect(shape.top).toBeCloseTo(58, 0);
        expect(hulk.motion.pitch).toBeGreaterThan(0.1);
        for (const [place, point] of [[[200, 30, 0], bow], [[0, 80, 40], mast]] as const) {
            expect(hulk.toWorld(...place).distanceTo(point)).toBeLessThan(12);
        }
    });
    test('without a model there is nothing to take over', () => {
        const ship = createShip(10, 10);
        expect(readHull({ ...ship.drawn, mainObj: undefined })).toBeUndefined();
        ship.drawn.mainObj.children[0].material.palette = undefined;
        expect(readHull(ship.drawn)).toBeUndefined();
    });
    test('what another effect shows instead of the match stays with it', () => {
        const { sink, run, deaths, hulls, pieces, slicks } = createHarbour();
        const plane = createShip(12, 20, { isAircraft: () => true, isVehicle: () => false, length: 220 });
        plane.drawn.mainObj.parent.visible = false;
        sink(plane);
        run(12);
        expect([deaths.count, hulls()]).toEqual([0, 0]);
        expect(plane.isHandedOver).toBeUndefined();
        expect(pieces.length).toBeGreaterThan(0);
        expect(slicks.some(({ film }) => film === Film.Oil)).toBe(true);
    });
});
describe('Ships that go down', () => {
    test('a hull never stands still in a picture of a fast screen', () => {
        const { sink, run, deaths } = createHarbour(), seen = new Stillness();
        run(WARM, undefined, FAST);
        sink(createShip(12, 20));
        run(6, () => deaths.ships.forEach(({ hulks }: any) => hulks.forEach((hulk: any) => {
            const [middle, bow, mast] = [[0, 0, 0], [200, 0, 0], [0, 80, 0]].map(([x, y, z]) => hulk.toWorld(x, y, z).toArray());
            seen.note(hulk, [...middle, ...bow, ...mast]);
        })), FAST);
        const { moved, still } = seen.count();
        expect(moved).toBeGreaterThan(5 * FAST);
        expect(still).toBe(0);
    });
    test('the match stops to draw a ship, and in the end nothing is left of the hull', () => {
        const { sink, run, deaths, hulls, hasFailed } = createHarbour();
        const ship = createShip(12, 20);
        sink(ship);
        expect(ship.isHandedOver).toBe(true);
        expect(ship.drawn.mainObj.visible).toBe(false);
        run(1);
        expect(hulls()).toBeGreaterThan(0);
        run(SECONDS_OF_A_WRECK, undefined, 20);
        expect(hulls()).toBe(0);
        expect(deaths.count).toBe(0);
        expect(hasFailed()).toBe(false);
    });
    test('all kinds of ships go down after all kinds of hits', () => {
        const harbour = createHarbour();
        const { sink, run, hulls, hasFailed, deaths } = harbour;
        const weapon = (rules: object, projectileRules: object = {}) =>
            ({ obj: createShip(16, 24), weapon: { type: WeaponType.Primary, rules: { damage: 50, range: 8, rof: 60, ...rules }, projectileRules, warhead: { rules: {} } } });
        const attackers = [undefined, weapon({}, { iniRot: 10, level: true }), weapon({}, { vertical: true }), weapon({}, { iniRot: 10 }), weapon({ isLaser: true }), weapon({ isSonic: true })];
        const kinds = [
            {}, { rules: { underwater: true } }, { rules: { speedType: SpeedType.Hover } }, { length: 200 }, { armedTrait: undefined },
            { deathType: DeathType.Sink }, { isAircraft: () => true, isVehicle: () => false, length: 220 },
        ];
        for (const kind of kinds) {
            attackers.forEach((attacker, i) => sink(createShip(6 + i * 3, 20, kind), attacker));
            expect(deaths.count).toBe(6);
            run(SECONDS_OF_A_WRECK, undefined, 10);
            expect([hulls(), deaths.count, hasFailed()]).toEqual([0, 0, false]);
        }
    }, 30000);
    test('crew, cargo and oil stay on the water after an explosion', () => {
        const { sink, run, pieces, slicks } = createHarbour();
        sink(createShip(12, 20));
        run(12);
        expect(pieces.length).toBeGreaterThan(4);
        expect(slicks.some(({ film }) => film === Film.Oil)).toBe(true);
    });
    test('no planks swim where an aircraft fell into the water', () => {
        const { sink, run, pieces } = createHarbour();
        for (let i = 0; i < 6; i++) {
            sink(createShip(6 + i * 3, 20, { isAircraft: () => true, isVehicle: () => false, length: 220 }));
        }
        run(6);
        const names = new Set(pieces.map(({ sprite }) => sprite.name));
        expect(names.size).toBeGreaterThan(1);
        expect(['sea.plank', 'sea.brokenPlank', 'sea.oar', 'sea.crate'].filter((name) => names.has(name))).toEqual([]);
    });
    test('its fires say how long they burn: until the water puts them out', () => {
        const { ctx, sink, run, deaths, hulls } = createHarbour();
        deaths.choose = () => breakInTwo;
        let time = 0;
        let isGoneAt = 0;
        const ends: number[] = [];
        ctx.signals.fire.on(({ y, seconds }) => y > 0 && ends.push(time + seconds));
        sink(createShip(12, 20));
        run(SECONDS_OF_A_WRECK, () => {
            time += 1 / 30;
            isGoneAt = hulls() ? time : isGoneAt;
        });
        expect(ends.length).toBe(4);
        expect(Math.min(...ends)).toBeGreaterThan(3);
        expect(Math.max(...ends)).toBeLessThan(isGoneAt + 1);
    });
    test('the water swings with the hull, closes above it and comes to rest', () => {
        const { ctx, sink, run, deaths } = createHarbour();
        deaths.choose = () => capsize;
        const waves: { time: number; height: number }[] = [];
        let time = 0;
        ctx.signals.ripple.on(({ height }) => waves.push({ time, height }));
        sink(createShip(12, 20));
        run(SECONDS_OF_A_WRECK, () => {
            time += 1 / 30;
        });
        const between = (from: number, to: number) => waves.filter((wave) => wave.time >= from && wave.time < to);
        expect(between(0, 9).length).toBeGreaterThan(4);
        const highest = waves.reduce((most, wave) => (wave.height > most.height ? wave : most));
        expect(highest.time).toBeGreaterThan(9);
        expect(highest.time).toBeLessThan(17);
        expect(between(40, SECONDS_OF_A_WRECK + 1)).toEqual([]);
        // The painted water swings at 16 places at once, 1.5 seconds each.
        expect(Math.max(...waves.map((wave) => between(wave.time, wave.time + 1.5).length))).toBeLessThan(9);
    });
    test('a crew that has the time lets down its boats', () => {
        const { sink, run, pieces, deaths } = createHarbour();
        deaths.choose = () => burnDown;
        sink(createShip(12, 20, { armedTrait: undefined }));
        run(9);
        expect(pieces.filter(({ sprite }) => sprite.name === 'sea.lifeboat').length).toBeGreaterThan(1);
    });
    test('airships are no landing craft', () => {
        const { sink, deaths } = createHarbour();
        const seen: Vessel[] = [];
        deaths.choose = (vessel: Vessel) => {
            seen.push(vessel);
            return ditch;
        };
        sink(createShip(6, 20, { rules: { locomotor: LocomotorType.Jumpjet, passengers: 5 } }));
        sink(createShip(12, 20, { rules: { locomotor: LocomotorType.Hover, speedType: SpeedType.Hover } }));
        expect(seen).toEqual([Vessel.Aircraft, Vessel.Lander]);
    });
    test('too many ships at once end the short way', () => {
        const { sink, run, deaths, hulls } = createHarbour();
        getVisualQuality().setDeviceTier(EffectsQuality.Low);
        run(0.1);
        const ships = Array.from({ length: 5 }, (_, i) => createShip(5 + i * 4, 20));
        ships.forEach((ship) => sink(ship));
        expect(deaths.count).toBe(2);
        expect(ships.filter(({ isHandedOver }) => isHandedOver).length).toBe(2);
        run(1);
        expect(hulls()).toBeLessThanOrEqual(4);
    });
    test('a shipyard leaves burning oil and timber on the water, and nothing on land', () => {
        const { run, wreck, pieces, slicks, fires, hasFailed } = createHarbour();
        const yard = { y: 0, z: 18 * TILE, width: 4 * TILE, depth: 4 * TILE, levels: 3 };
        wreck.ships.docks.leave({ ...yard, x: (SEA + 3) * TILE }, undefined);
        run(6);
        expect(pieces.length + slicks.length + fires.count).toBe(0);
        wreck.ships.docks.leave({ ...yard, x: 8 * TILE }, undefined);
        run(6);
        expect(pieces.length).toBeGreaterThan(8);
        expect(slicks.some(({ film }) => film === Film.Oil)).toBe(true);
        expect(fires.count).toBeGreaterThan(1);
        run(400, undefined, 20);
        expect([pieces.length, slicks.length, fires.count, hasFailed()]).toEqual([0, 0, 0, false]);
    });
    test('oil burns on the water for a while, in the rain much shorter', () => {
        const { ctx, run, fires } = createHarbour();
        const burn = (rain: number) => {
            ctx.water.ignite(10 * TILE, 20 * TILE, 1, 20);
            ctx.weather.rain = rain;
            let seconds = 0;
            run(30, () => {
                ctx.weather.rain = rain;
                seconds += fires.count ? 1 / 30 : 0;
            });
            return seconds;
        };
        const dry = burn(0);
        expect(dry).toBeGreaterThan(15);
        expect(dry).toBeLessThan(21);
        expect(burn(1)).toBeLessThan(dry / 3);
        for (let i = 0; i < 40; i++) {
            ctx.water.ignite((5 + (i % 20)) * TILE, 20 * TILE, 1, 20);
        }
        expect(fires.count).toBeLessThanOrEqual(fires.limit);
        ctx.water.ignite(35 * TILE, 20 * TILE, 1, 20);
        expect(fires.count).toBeLessThanOrEqual(fires.limit);
    });
    test('closing the match gives everything back', () => {
        const { sink, run, system, ctx } = createHarbour();
        sink(createShip(12, 20));
        run(2);
        system.dispose();
        expect(ctx.root.children.filter(({ name }) => name === 'vfx_hulk').length).toBe(0);
    });
});
