import { describe, expect, test } from 'bun:test';
import { Fittings } from '@/engine/view3d/things/Fittings';
import { Wings } from '@/engine/view3d/things/Wings';
import { AttackState } from '@/game/gameobject/trait/AttackTrait';
import { HarvesterStatus } from '@/game/gameobject/trait/HarvesterTrait';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { createDef, FRAME, look, Pose, stand } from './moving';

/** Seconds of driving, digging or waiting, then the pose. */
function work(def: ReturnType<typeof createDef>, unit: object, seconds: number, { fittings = new Fittings(unit, {}), ahead = 0, turned = 0, time = 0 } = {}) {
    const pose = new Pose(def);
    for (let i = 0; i <= Math.round(seconds / FRAME); i++) {
        fittings.run(def, time + i * FRAME, i ? FRAME : 0, ahead, turned);
    }
    pose.animate({ time, way: 0, timeOf: fittings.timeOf }, fittings.runs);
    fittings.apply(pose, 2);
    pose.compute();
    return { pose, fittings };
}
const angleOf = (pose: Pose, part: number): number => {
    const [x, , z] = look(pose, part, 1, 0, 0);
    return Math.atan2(-z, x);
};
describe('what belongs to a vehicle', () => {
    const car = createDef([['body'], ['steerR', 0, 60], ['wheelR0', 1], ['wheelR1', 0, -60], ['steerL', 0, 60], ['wheelL0', 4], ['wheelL1', 0, -60]]);
    test('front wheels point into the curve, and stay there while it stands', () => {
        const { pose, fittings } = work(car, { id: 1 }, 1, { ahead: 4, turned: 0.01 });
        // Its axles are 120 apart: on such a circle the front one stands across by this much.
        expect(angleOf(pose, 1)).toBeCloseTo(Math.atan(120 * 0.01 / 4), 3);
        expect(angleOf(pose, 4)).toBeCloseTo(angleOf(pose, 1), 6);
        expect(angleOf(pose, 3)).toBeCloseTo(0, 6);
        expect(angleOf(work(car, { id: 1 }, 2, { fittings }).pose, 1)).toBeCloseTo(angleOf(pose, 1), 6);
        expect(angleOf(work(car, { id: 1 }, 1, { fittings, ahead: 4 }).pose, 1)).toBeCloseTo(0, 3);
    });
    test('they go to the stop on the spot, and the other way when it goes backwards', () => {
        const left = angleOf(work(car, { id: 1 }, 1, { turned: 0.05 }).pose, 1);
        expect(left).toBeGreaterThan(0.5);
        expect(left).toBeLessThan(0.6);
        expect(angleOf(work(car, { id: 1 }, 1, { turned: -0.05 }).pose, 1)).toBeCloseTo(-left, 6);
        expect(angleOf(work(car, { id: 1 }, 1, { ahead: -4, turned: 0.01 }).pose, 1)).toBeLessThan(-0.2);
    });
    test('a second steered axle in front turns less, one at the back the other way', () => {
        const truck = createDef([['body'], ['steerR', 0, 90], ['steerR1', 0, 30], ['wheelR2', 0, -30], ['steerR3', 0, -90]]), { pose } = work(truck, { id: 1 }, 1, { ahead: 4, turned: 0.01 });
        expect(angleOf(pose, 2)).toBeCloseTo(angleOf(pose, 1) / 2, 6);
        expect(angleOf(pose, 4)).toBeCloseTo(-angleOf(pose, 1) / 2, 6);
    });
    test('a shot throws the barrel back', () => {
        const tank = createDef([['body'], ['turret', 0], ['barrel', 1, 30]]), fittings = new Fittings({ id: 1 }, { recoil: 20 }), { pose } = work(tank, {}, 0, { fittings });
        expect(pose.matrices[2 * 12 + 3]).toBeCloseTo(30 - 20 / 2, 4);
    });
    test('a miner digs softly, raises its bin and empties it bit by bit', () => {
        const def = createDef([['body'], ['bin', 0], ['load', 1], ['door', 1], ['cutter', 0]], {
            load: { kind: 'slide', part: 2, way: [0, -40, 0], seconds: 20 }, unload: { kind: 'swing', part: 1, axis: [0, 0, -1], angle: 0.42, seconds: 8 }, cutter: { kind: 'spin', part: 4, axis: [0, 0, -1], turnsPerSecond: 1 },
        });
        const harvesterTrait = { status: HarvesterStatus.Harvesting, ore: 20, gems: 0 }, unit = { id: 1, rules: { storage: 20 }, harvesterTrait };
        const { pose, fittings } = work(def, unit, 1);
        expect(look(pose, 1, 1, 0, 0)[1]).toBeCloseTo(0, 5);
        expect(pose.matrices[2 * 12 + 7]).toBeCloseTo(0, 5);
        const dug = fittings.timeOf('cutter');
        harvesterTrait.status = HarvesterStatus.MovingToRefinery;
        work(def, unit, 5, { fittings });
        const rest = fittings.timeOf('cutter');
        expect(rest - dug).toBeGreaterThan(0.2);
        expect(fittings.runs('cutter')).toBe(false);
        work(def, unit, 1, { fittings });
        expect(fittings.timeOf('cutter')).toBe(rest);
        harvesterTrait.status = HarvesterStatus.Unloading;
        const half = work(def, unit, 0.9, { fittings }).pose, sunk = half.matrices[2 * 12 + 7];
        expect(sunk).toBeLessThan(-20);
        expect(half.isShown(2)).toBe(true);
        const empty = work(def, unit, 1.2, { fittings }).pose;
        // The front goes up, and the load is gone before the match takes it away.
        expect(look(empty, 1, 1, 0, 0)[1]).toBeCloseTo(Math.sin(0.42), 4);
        expect(empty.isShown(2)).toBe(false);
        harvesterTrait.status = HarvesterStatus.MovingToOreSite;
        harvesterTrait.ore = 0;
        const gone = work(def, unit, 2, { fittings }).pose;
        expect(gone.isShown(2)).toBe(false);
        expect(look(gone, 1, 1, 0, 0)[1]).toBeCloseTo(0, 5);
    });
    test('the ramp of a boat only opens on land for those who come and go', () => {
        const def = createDef([['body'], ['ramp', 0]], { ramp: { kind: 'swing', part: 1, axis: [0, 0, -1], angle: 1.1, seconds: 6 } });
        const loadQueue: object[] = [], unit = { id: 1, zone: ZoneType.Water, isMoving: false, transportTrait: { loadQueue }, unitOrderTrait: { getCurrentTask: () => undefined } };
        const tip = (seconds: number, fittings?: Fittings) => work(def, unit, seconds, { fittings });
        const { fittings, pose } = tip(3);
        expect(look(pose, 1, 0, 1, 0)[0]).toBeCloseTo(0, 6);
        loadQueue.push({});
        expect(look(tip(3, fittings).pose, 1, 0, 1, 0)[0]).toBeCloseTo(0, 6);
        unit.zone = ZoneType.Ground;
        // Its upper edge goes ahead and down.
        const [x, y] = look(tip(3, fittings).pose, 1, 0, 1, 0);
        expect(x).toBeGreaterThan(0.9);
        expect(y).toBeLessThan(0.5);
        loadQueue.length = 0;
        expect(look(tip(3, fittings).pose, 1, 0, 1, 0)[0]).toBeCloseTo(0, 6);
    });
    test('planes that are away are not on the deck, and the cradle of a rocket rises with it and sinks without', () => {
        const def = createDef([['body'], ['spawn0', 0], ['spawn1', 0], ['cradle', 0]]), airSpawnTrait = { availableSpawns: 1, missileLaunches: [] as { missile: { pitch: number } }[] }, unit = { id: 1, rules: { spawnsNumber: 2 }, airSpawnTrait };
        const { pose, fittings } = work(def, unit, 0);
        expect([pose.isShown(1), pose.isShown(2)]).toEqual([true, false]);
        airSpawnTrait.missileLaunches = [{ missile: { pitch: 45 } }];
        expect(look(work(def, unit, 0.2, { fittings }).pose, 3, 1, 0, 0)[1]).toBeLessThan(0.2);
        expect(look(work(def, unit, 2, { fittings }).pose, 3, 1, 0, 0)[1]).toBeCloseTo(Math.SQRT1_2, 4);
        airSpawnTrait.missileLaunches = [];
        expect(look(work(def, unit, 3, { fittings }).pose, 3, 1, 0, 0)[1]).toBeCloseTo(0, 6);
    });
});
describe('what belongs to an aircraft', () => {
    const def = createDef([['body'], ['nacelleR', 0], ['flapR', 0], ['aileronR', 0], ['aileronL', 0], ['elevatorR', 0], ['rudder', 0], ['nozzle0', 0], ['bayR', 0], ['bayL', 0], ['ammo0', 0], ['ammo1', 0], ['gear', 0]], { gear: { kind: 'slide', part: 12, way: [0, 18, 0], seconds: 4 } });
    const [NACELLE, FLAP, AILERON_R, AILERON_L, ELEVATOR, RUDDER, NOZZLE, BAY_R, BAY_L, FIRST, SECOND, GEAR] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    /** The same without engines that tilt: their flaps hang down on the ground as well. */
    const JET = createDef(def.parts.map(({ name }) => [name === 'nacelleR' ? 'engine' : name, -1]), def.anims);
    function createPlane({ speed = 0, height = 0, zone = ZoneType.Air as ZoneType, model = def } = {}) {
        const unit = { zone, moveTrait: { velocity: { x: speed, y: 0, z: 0 } }, rules: { speed: 12 }, tileElevation: height / 104.5, attackTrait: { attackState: AttackState.Idle }, ammoTrait: { ammo: 2, maxAmmo: 2 } }, wings = new Wings(model);
        let now = 0;
        /** Radians per second to the left, upwards and to the right side. */
        const fly = (seconds: number, yaw = 0, climb = 0, bank = 0) => {
            const pose = new Pose(def);
            for (let i = 0; i <= Math.round(seconds / FRAME); i++) {
                wings.watch(stand({}, now * yaw, climb * (i * FRAME), bank * (i * FRAME)), unit, i ? FRAME : now ? FRAME : 0);
                now += FRAME;
            }
            wings.apply(pose);
            pose.compute();
            return pose;
        };
        return { unit, fly };
    }
    /** How high the rear edge of a flap has gone. */
    const edge = (pose: Pose, part: number) => look(pose, part, -1, 0, 0)[1];
    test('engines point upwards in the hover and ahead in flight', () => {
        const { unit, fly } = createPlane({ height: 700 });
        expect(look(fly(0), NACELLE, 0, 1, 0)[1]).toBeCloseTo(1, 5);
        unit.moveTrait.velocity.x = 12;
        const [x, y] = look(fly(6), NACELLE, 0, 1, 0);
        expect(x).toBeGreaterThan(0.99);
        expect(y).toBeGreaterThan(0);
        unit.moveTrait.velocity.x = 0;
        expect(look(fly(6), NACELLE, 0, 1, 0)[1]).toBeGreaterThan(0.99);
    });
    test('flaps go down and nozzles blow downwards when it is slow, on the ground they rest', () => {
        const slow = createPlane({ height: 700 }).fly(0), fast = createPlane({ height: 700, speed: 12 }).fly(0), parked = createPlane({ zone: ZoneType.Ground, model: JET }).fly(0);
        expect(edge(slow, FLAP)).toBeLessThan(-0.4);
        expect(edge(slow, NOZZLE)).toBeLessThan(-0.95);
        [fast, parked].forEach((pose) => [FLAP, NOZZLE].forEach((part) => expect(edge(pose, part)).toBeCloseTo(0, 5)));
    });
    test('rudders answer to the way it turns', () => {
        const left = createPlane({ speed: 12, height: 700 }).fly(1, 0.6), up = createPlane({ speed: 12, height: 700 }).fly(1, 0, 0.6), right = createPlane({ speed: 12, height: 700 }).fly(1, 0, 0, 0.6);
        // To the left lies −z.
        expect(look(left, RUDDER, -1, 0, 0)[2]).toBeLessThan(-0.2);
        expect(edge(up, ELEVATOR)).toBeGreaterThan(0.2);
        expect(edge(right, AILERON_R)).toBeGreaterThan(0.2);
        expect(edge(right, AILERON_L)).toBeLessThan(-0.2);
    });
    test('wheels are drawn in above the roofs, and out before it stands', () => {
        const { unit, fly } = createPlane({ zone: ZoneType.Ground });
        expect(fly(1).isShown(GEAR)).toBe(true);
        unit.zone = ZoneType.Air;
        unit.tileElevation = 2;
        expect(fly(3).matrices[GEAR * 12 + 7]).toBe(0);
        unit.tileElevation = 8;
        const half = fly(0.5);
        expect(half.matrices[GEAR * 12 + 7]).toBeGreaterThan(2);
        expect(half.isShown(GEAR)).toBe(true);
        expect(fly(1).isShown(GEAR)).toBe(false);
        unit.tileElevation = 3;
        expect(fly(2).matrices[GEAR * 12 + 7]).toBe(0);
    });
    test('a bomb bay opens outwards, and what has been dropped is gone', () => {
        const { unit, fly } = createPlane({ speed: 12, height: 700 });
        fly(0);
        unit.attackTrait.attackState = AttackState.FireUp;
        unit.ammoTrait.ammo = 1;
        const pose = fly(1);
        // Doors that lie flat, with their hinges at the outer sides: the inner edges go down.
        expect(look(pose, BAY_R, 0, 0, -1)[1]).toBeLessThan(-0.9);
        expect(look(pose, BAY_L, 0, 0, 1)[1]).toBeLessThan(-0.9);
        expect([pose.isShown(FIRST), pose.isShown(SECOND)]).toEqual([true, false]);
    });
});
