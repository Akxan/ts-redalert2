import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import * as THREE from 'three';
import { getVisualQuality } from '@/performance/quality/QualityManager';
import { EffectsQuality } from '@/performance/quality/VisualQuality';
import { EventType } from '@/game/event/EventType';
import { StanceType } from '@/game/gameobject/infantry/StanceType';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { LocomotorType } from '@/game/type/LocomotorType';
import { TerrainType } from '@/engine/type/TerrainType';
import { Surface } from '@/engine/vfx/core/GroundModel';
import { PIXEL_RISE } from '@/engine/vfx/core/SpriteBatch';
import type { Clatter } from '@/engine/vfx/core/VfxSignals';
import { viewFrame } from '@/engine/vfx/core/ViewFrame';
import { Traction } from '@/engine/vfx/traction/Traction';
import {
    createCannon, createPlane, createShip, createSoldier, createTank, createWeapon, getLean, getShift, isUntouched, placeAt, startMotion,
    tilt, type TestUnit,
} from './motionFixture';

const errors = spyOn(console, 'error').mockImplementation(() => { });
afterEach(() => {
    expect(errors).toHaveBeenCalledTimes(0);
    errors.mockClear();
    getVisualQuality().setDeviceTier(EffectsQuality.High);
    viewFrame.isSolid = false;
});
const DEGREES = 180 / Math.PI;
const cannon = createWeapon();
const middle = placeAt(12, 12);
const bowl = (depth: number, radius: number) => (x: number, z: number) =>
    -depth * Math.max(0, 1 - (Math.hypot(x - middle.x, z - middle.z) / radius) ** 2);

describe('shots', () => {
    test('kick the hull away from the shot, slide the barrel back and end at zero', () => {
        const tank = createTank({ direction: 90 });
        Object.assign(tank.drawn, { lastDirection: 90 });
        const { events, run } = startMotion([tank]);
        events.dispatch({ type: EventType.WeaponFire, gameObject: tank.unit, weapon: { ...cannon, getMuzzleFacing: () => 0 } } as any);
        run(0.08);
        // Shot to -z: the hull leans and slides to +z. In the turned hull this is the way to its left.
        const lean = getLean(tank.drawn);
        expect(lean.angle * DEGREES).toBeWithin(2, 8);
        expect(lean.z).toBeGreaterThan(Math.abs(lean.x) * 5);
        expect(tank.drawn.poseObj.position.z).toBeGreaterThan(1);
        expect(tank.drawn.barrel.position.x).toBeLessThan(-10);
        run(4);
        expect(isUntouched(tank.drawn)).toBe(true);
        expect(tank.drawn.barrel.position.length()).toBe(0);
    });

    test('look the same at every frame rate', () => {
        const [slow, fast] = [30, 120].map((fps) => {
            const tank = createTank();
            const { motion, run } = startMotion([tank]);
            motion.fire(tank.unit, cannon);
            run(0.3, fps);
            return { lean: getLean(tank.drawn).angle, barrel: tank.drawn.barrel.position.z };
        });
        expect(slow.lean).toBeCloseTo(fast.lean, 4);
        expect(slow.barrel).toBeCloseTo(fast.barrel, 0);
    });

    test('move light vehicles more than heavy ones and carriers not at all', () => {
        const [light, heavy, carrier] = [createTank({ rules: { weight: 1 } }), createTank({}, 13, 12), createTank({}, 14, 12)];
        const { motion, run } = startMotion([light, heavy, carrier]);
        motion.fire(light.unit, cannon);
        motion.fire(heavy.unit, cannon);
        motion.fire(carrier.unit, createWeapon({ spawner: true }));
        run(0.08);
        expect(getLean(light.drawn).angle).toBeGreaterThan(getLean(heavy.drawn).angle * 1.2);
        expect(isUntouched(carrier.drawn)).toBe(true);
    });

    test('a launcher feels its rocket when it lifts off, not when it is raised', () => {
        const launcher = createTank();
        const { events, run } = startMotion([launcher]);
        events.dispatch({ type: EventType.WeaponFire, gameObject: launcher.unit, weapon: createWeapon({ spawner: true }) } as any);
        run(0.1);
        expect(isUntouched(launcher.drawn)).toBe(true);
        events.dispatch({ type: EventType.ObjectLiftOff, gameObject: { direction: 0, missileSpawnTrait: { launcher: launcher.unit } } } as any);
        run(0.1);
        expect(getLean(launcher.drawn).angle).toBeGreaterThan(0.01);
    });

    test('push the barrel of a defence building back', () => {
        const gun = createCannon({ turretTrait: { facing: 45 } });
        const { motion, run } = startMotion([gun]);
        motion.fire(gun.unit, cannon);
        run(0.05);
        expect(gun.drawn.turretBarrel.position.z).toBeGreaterThan(10);
        expect(gun.drawn.turretRot.rotation.y * DEGREES).toBeCloseTo(45, 5);
        run(2);
        expect(gun.drawn.turretBarrel.position.z).toBe(0);
    });
});

describe('hits and blasts', () => {
    test('push away from the attacker and light the target up for a moment', () => {
        const target = createTank();
        const attacker = createTank({}, 6, 12);
        const { events, run } = startMotion([target, attacker]);
        events.dispatch({ type: EventType.InflictDamage, target: target.unit, attacker: { obj: attacker.unit, weapon: cannon }, damageHitPoints: 90 } as any);
        run(0.08);
        expect(getLean(target.drawn).x).toBeGreaterThan(0.02);
        expect(target.drawn.flashes).toEqual([0.75, 0]);
        expect(isUntouched(attacker.drawn)).toBe(true);
    });

    test('never throw a unit about, however heavy the fire is', () => {
        const [tank, soldier, house] = [createTank(), createSoldier({}, 13, 12), createCannon({}, 10, 10)];
        const { motion, ctx, run } = startMotion([tank, soldier, house]);
        run(3, 60, () => {
            for (const { unit } of [tank, soldier, house]) {
                motion.fire(unit, cannon);
                motion.hit(unit, house.unit, cannon, 900);
            }
            ctx.signals.blast.emit({ x: middle.x + 40, y: 0, z: middle.z, power: 12, kind: 'nuke' });
            for (const { drawn } of [tank, soldier, house]) {
                const { right, down, up } = getShift(drawn);
                expect(getLean(drawn).angle * DEGREES).toBeLessThan(16);
                expect(Math.hypot(right, down, up)).toBeLessThan(9);
            }
        });
        expect(tank.drawn.flashes.filter((amount: number) => amount > 0).length).toBeLessThan(10);
    });

    test('reach far with much power, later further away, and only what is near with little', () => {
        const [near, far] = [createTank({}, 13, 12), createTank({}, 16, 12)];
        const { ctx, run } = startMotion([near, far]);
        ctx.signals.blast.emit({ ...middle, power: 1, kind: 'shell' });
        run(0.2);
        expect(isUntouched(near.drawn)).toBe(false);
        expect(isUntouched(far.drawn)).toBe(true);
        run(4);
        ctx.signals.blast.emit({ ...middle, power: 6, kind: 'building' });
        run(0.1);
        expect(isUntouched(far.drawn)).toBe(true);
        run(0.5);
        expect(getLean(far.drawn).x).not.toBe(0);
    });

    test('push as hard at the bottom of a crater as on level ground, and hardly from the rim of a deep one', () => {
        const getPush = (relief: number, y: number) => {
            const tank = createTank({}, 13, 12);
            const { motion, ctx, run } = startMotion([tank]);
            ctx.ground.relief = () => relief;
            run(1);
            const { x } = getLean(tank.drawn);
            motion.blast(middle.x, y, middle.z, 1);
            let most = 0;
            run(0.5, 60, () => { most = Math.max(most, Math.abs(getLean(tank.drawn).x - x)); });
            return most;
        };
        const usual = getPush(0, 0);
        expect(usual).toBeGreaterThan(0.01);
        expect(getPush(-150, -150)).toBeCloseTo(usual, 5);
        expect(getPush(-150, 0)).toBeLessThan(usual * 0.9);
    });

    test('that are strong arrive, whatever else goes off meanwhile', () => {
        const lean = (alone: boolean) => {
            const tank = createTank({}, 16, 12);
            const { motion, run } = startMotion([tank]);
            motion.blast(middle.x, 0, middle.z, 6);
            if (!alone) {
                motion.blast(middle.x + 700, 0, middle.z, 1);
            }
            let most = 0;
            run(1.5, 60, () => { most = Math.max(most, getLean(tank.drawn).angle); });
            return most;
        };
        expect(lean(true)).toBeGreaterThan(0.01);
        expect(lean(false)).toBeGreaterThanOrEqual(lean(true) * 0.9);
    });

    test('shake a building for a moment by a pixel or two, sideways', () => {
        const house = createCannon();
        const { motion, run } = startMotion([house]);
        const shifts = new Set<number>();
        motion.hit(house.unit, undefined, cannon, 90);
        motion.blast(middle.x + 200, 0, middle.z, 3);
        run(1, 60, () => shifts.add(Math.round(getShift(house.drawn).right * 1000) / 1000));
        expect([...shifts].every((shift) => Number.isInteger(shift) && Math.abs(shift) <= 2)).toBe(true);
        expect(shifts.size).toBeGreaterThan(2);
        expect(isUntouched(house.drawn)).toBe(true);
    });
});

describe('ground', () => {
    test('wreckage below its tracks lifts a hull that drives on that side, not if it is soft or lies somewhere else', () => {
        const leanAfter = (changes: Partial<Clatter>, speed = 20) => {
            const [tank, soldier] = [createTank({ moveTrait: { velocity: { x: 0, y: 0, z: -speed } } }), createSoldier()];
            const { ctx, run } = startMotion([tank, soldier]);
            run(3);
            const before = getLean(tank.drawn).z;
            ctx.signals.clatter.emit({ x: middle.x, y: 0, z: middle.z - 100, speed: 400, material: 'metal', surface: Surface.Soil, ...changes });
            run(0.1);
            expect(isUntouched(soldier.drawn)).toBe(true);
            return getLean(tank.drawn).z - before;
        };
        // It faces 0 and drives to where z gets smaller.
        expect(leanAfter({})).toBeGreaterThan(0.02);
        expect(leanAfter({ z: middle.z + 100 })).toBeLessThan(-0.02);
        for (const changes of [{ material: 'flesh' }, { material: 'brass' }, { speed: 90 }, { x: middle.x + 80 }, { z: middle.z - 140 }, { y: 300 }] as const) {
            expect(Math.abs(leanAfter(changes))).toBeLessThan(0.02);
        }
        expect(leanAfter({}, 0)).toBe(0);
    });

    test('a vehicle is drawn where its tracks have slid to', () => {
        const tank = createTank({ direction: 270 });
        tank.drawn.lastDirection = 270;
        const { ctx, run } = startMotion([tank]);
        const { position, quaternion } = tank.drawn.poseObj;
        const show = (state: Partial<Traction>) => {
            ctx.traction.set(tank.raw.id, Object.assign(new Traction(1, 1), state));
            run(0.02);
        };
        // The nose points to where x grows, its left side to where z gets smaller.
        show({ slide: 40, drift: 20 });
        expect(position.x).toBeCloseTo(40, 1);
        expect(position.z).toBeCloseTo(-20, 1);
        show({ slide: -30, yaw: 0.05 });
        expect(position.x).toBeCloseTo(-30, 0);
        expect(2 * Math.atan2(quaternion.y, quaternion.w)).toBeCloseTo(0.05, 3);
        ctx.traction.clear();
        run(0.02);
        expect(isUntouched(tank.drawn)).toBe(true);
    });

    test('a hull that comes to a crater hangs over its edge, drops into it and swings on its springs', () => {
        const tank = createTank({ direction: 270 }, 10, 12);
        tank.drawn.lastDirection = 270;
        const { run, dig } = startMotion([tank]);
        // A trench with walls as steep as a shell leaves them.
        dig((x) => -Math.min(60, Math.max(0, (x - middle.x + 200) * 0.7)));
        const start = tank.raw.position.worldPosition.x;
        const leans: number[] = [];
        run(1, 60, (frame) => {
            leans.push(getLean(tank.drawn).x);
            tank.raw.position.worldPosition = { ...middle, x: Math.min(middle.x, start + frame * 12) };
        });
        const steepest = Math.max(...leans);
        expect(steepest * DEGREES).toBeWithin(15, 35);
        // From hanging to lying on the wall it takes no longer than a jerk.
        const [from, to] = [0.2, 0.8].map((share) => leans.findIndex((lean) => lean > steepest * share));
        expect(to - from).toBeWithin(2, 12);
        // The nose comes up further than the ground when it is down.
        expect(Math.min(...leans.slice(leans.indexOf(steepest)))).toBeLessThan(-0.01);
        run(3);
        expect(getLean(tank.drawn).angle).toBeCloseTo(0, 2);
        expect(getShift(tank.drawn).down * PIXEL_RISE).toBeCloseTo(60, 0);
    });

    test('a hover craft glides over a small crater and follows a wide hollow', () => {
        const depthIn = (radius: number) => {
            const craft = createTank({ rules: { locomotor: LocomotorType.Hover } });
            const { run, dig } = startMotion([craft]);
            dig(bowl(60, radius));
            run(3);
            return getShift(craft.drawn).down * PIXEL_RISE;
        };
        expect(depthIn(200)).toBeLessThan(25);
        expect(depthIn(900)).toBeGreaterThan(45);
    });

    test('a hover craft nearly touches the ground in the 3D view, and its health bar comes down with it', () => {
        const craft = createTank({ rules: { locomotor: LocomotorType.Hover } });
        const marks = new THREE.Object3D();
        craft.drawn.pipOverlay = { get3DObject: () => marks };
        craft.raw.position.worldPosition.y = 120;
        const { run } = startMotion([craft]);
        run(1);
        expect(Math.abs(craft.drawn.poseObj.position.y)).toBeLessThan(5);
        expect(marks.position.y).toBeCloseTo(0, 6);
        viewFrame.isSolid = true;
        run(0.1);
        expect(craft.drawn.poseObj.position.y).toBeWithin(-115, -95);
        expect(marks.position.y).toBeWithin(-115, -95);
    });

    test('a hull lies on every ramp the way the match tilts it', () => {
        for (let rampType = 1; rampType <= 16; rampType++) {
            const tank = createTank();
            tilt(tank, rampType);
            const match = getLean(tank.drawn);
            const { run } = startMotion([tank], () => ({ rampType }));
            run(1);
            const lean = getLean(tank.drawn);
            const across = (lean.x * match.z - lean.z * match.x) / (Math.sin(lean.angle) * Math.sin(match.angle));
            expect({ rampType, across: Math.abs(across) < 0.01, steep: Math.abs(lean.angle - match.angle) * DEGREES < 14 })
                .toEqual({ rampType, across: true, steep: true });
        }
    });

    test('drives over a ramp without the steps of the match', () => {
        const tank = createTank({ direction: 270 }, 11, 12);
        tank.drawn.lastDirection = 270;
        const { run } = startMotion([tank], (rx) => ({ z: rx > 12 ? 1 : 0, rampType: rx === 12 ? 1 : 0 }));
        let last = getLean(tank.drawn);
        let step = 0;
        let steepest = 0;
        run(1.5, 60, (frame) => {
            const lean = getLean(tank.drawn);
            step = Math.max(step, Math.hypot(lean.x - last.x, lean.z - last.z));
            steepest = Math.max(steepest, lean.angle);
            last = lean;
            const x = middle.x - 256 + Math.min(512, frame * 9);
            tank.raw.position.worldPosition = { ...middle, x };
            tilt(tank, x >= 12 * 256 && x < 13 * 256 ? 1 : 0);
        });
        expect(steepest * DEGREES).toBeWithin(12, 25);
        expect(step * DEGREES).toBeLessThan(5);
        run(5);
        expect(isUntouched(tank.drawn)).toBe(true);
    });

    test('a tank sinks into a crater, leans down its wall and never goes below the pictures of the map', () => {
        const [inside, onWall] = [createTank(), createTank({}, 13, 12)];
        const { run, dig } = startMotion([inside, onWall]);
        dig(bowl(60, 420));
        run(2);
        const { right, down, up } = getShift(inside.drawn);
        expect(up).toBeGreaterThanOrEqual(0);
        expect(down - up).toBeWithin(3, 9);
        expect(right).toBeCloseTo(0, 5);
        expect(getLean(onWall.drawn).x).toBeLessThan(-0.05);
        dig(() => 0);
        run(3);
        expect(isUntouched(inside.drawn)).toBe(true);
        expect(isUntouched(onWall.drawn)).toBe(true);
    });

    test('water in a crater covers the tracks up to its surface, but never more than half of the hull', () => {
        const tank = createTank();
        const { waterline, run, dig } = startMotion([tank]);
        const getSurface = () => waterline.instanceMatrix.array[13] - tank.drawn.poseObj.position.y;
        dig(() => -50);
        run(1);
        expect(waterline.visible).toBe(false);
        dig(() => -50, 20);
        run(1);
        expect(waterline).toMatchObject({ visible: true, count: 1 });
        expect(getSurface()).toBeCloseTo(20, 1);
        expect(waterline.instanceMatrix.array[12]).toBeCloseTo(middle.x + tank.drawn.poseObj.position.x, 1);
        expect(getShift(tank.drawn).down * PIXEL_RISE).toBeCloseTo(50, 1);
        dig(() => -50, 400);
        run(1);
        expect(getSurface()).toBeCloseTo(35, 1);
        // In the 3D view the pool itself covers the hull, so it stands higher than the bottom.
        expect(getShift(tank.drawn).down * PIXEL_RISE).toBeCloseTo(35, 1);
    });

    test('snow around a tank that stands buries it, it comes up when it drives', () => {
        const tank = createTank();
        const { waterline, run, dig } = startMotion([tank]);
        const getDepth = () => getShift(tank.drawn).down * PIXEL_RISE;
        dig(() => -50);
        run(1);
        dig(() => -20);
        run(2);
        expect(getDepth()).toBeCloseTo(50, 1);
        expect(waterline.visible).toBe(true);
        let last = getDepth();
        run(1, 60, () => {
            expect(getDepth()).toBeGreaterThan(last - 8);
            last = getDepth();
            const { x, z } = tank.raw.position.worldPosition;
            tank.raw.position.worldPosition = { x, y: 0, z: z - 6 };
        });
        expect(getDepth()).toBeCloseTo(20, 1);
        expect(waterline.visible).toBe(false);
    });

    test('a hover craft stays on top of the water', () => {
        const craft = createTank({ rules: { locomotor: LocomotorType.Hover } });
        const { waterline, run, dig } = startMotion([craft]);
        dig(() => -50, 30);
        run(3);
        expect(getShift(craft.drawn).down * PIXEL_RISE).toBeWithin(15, 25);
        expect(waterline.visible).toBe(false);
    });

    test('a soldier wades, and keeps his head up when he lies down', () => {
        const soldier = createSoldier();
        const { waterline, run, dig } = startMotion([soldier]);
        dig(() => -40, 30);
        run(0.5);
        expect(soldier.drawn.hidden).toBeCloseTo(5, 6);
        soldier.raw.stance = StanceType.Prone;
        run(0.1);
        expect(soldier.drawn.hidden).toBeCloseTo(3, 6);
        soldier.raw.onBridge = true;
        run(0.1);
        expect(soldier.drawn.hidden).toBe(0);
        // Only hulls need a box in front of them, it would hide smoke and shadows as well.
        expect(waterline.visible).toBe(false);
    });

    test('a soldier sinks into mud over the soles of his boots, but not on a bridge', () => {
        const soldier = createSoldier();
        const { run, dig } = startMotion([soldier]);
        dig(() => 0, 0, 0.3);
        run(0.5);
        expect(isUntouched(soldier.drawn)).toBe(true);
        dig(() => 0, 0, 1);
        run(0.5);
        const { down, up } = getShift(soldier.drawn);
        expect(down - up).toBeCloseTo(1, 6);
        expect(soldier.drawn.hidden).toBeCloseTo(1, 6);
        soldier.raw.onBridge = true;
        run(0.1);
        expect(isUntouched(soldier.drawn)).toBe(true);
        expect(soldier.drawn.hidden).toBe(0);
    });

    test('a vehicle that is a picture wades as well, but it is lower than a soldier', () => {
        const [drone, soldier] = [createTank({ art: { isVoxel: false } }), createSoldier({}, 13, 12)];
        const { run, dig } = startMotion([drone, soldier]);
        dig(() => -90, 80);
        run(0.5);
        expect(drone.drawn.hidden).toBeCloseTo(5, 6);
        expect(soldier.drawn.hidden).toBeCloseTo(9, 6);
    });

    test('no hull bends over a cliff', () => {
        const tank = createTank({ direction: 90 });
        tank.drawn.lastDirection = 90;
        const { run } = startMotion([tank], (rx) => ({ z: rx < 12 ? 4 : 0 }));
        run(1);
        expect(isUntouched(tank.drawn)).toBe(true);
    });

    test('a soldier who climbs leans into the slope around his feet, a dog lies along it, and their remains do not', () => {
        const slope = Object.assign(new Traction(1, 1), { trackL: 200, trackR: 200 });
        slope.bed.slope = 0.5;
        const soldier = createSoldier({ direction: 270 });
        const dog = createSoldier({ direction: 270, rules: { isHuman: false } });
        for (const { drawn } of [soldier, dog]) {
            drawn.mainObject = { position: new THREE.Vector3(45, 52, 45) };
        }
        const { ctx, run } = startMotion([soldier, dog]);
        ctx.traction.set(soldier.raw.id, slope).set(dog.raw.id, slope);
        run(0.5);
        const see = ({ drawn }: TestUnit, right: number, up: number) =>
            new THREE.Vector3(45 + right, 52 + up, 45 - right).applyMatrix4(drawn.poseObj.matrix).sub(new THREE.Vector3(45, 52, 45));
        expect(see(soldier, 0, 0).length()).toBeCloseTo(0, 6);
        expect(see(soldier, 0, 200).x).toBeWithin(30, 45);
        expect(see(soldier, 0, 200).z).toBeCloseTo(0, 6);
        expect(see(soldier, 30, 0).y).toBeCloseTo(0, 6);
        // The dog looks to the right: its nose goes up as far as the ground does, its tail down.
        expect(see(dog, 0, 0).length()).toBeCloseTo(0, 6);
        expect(see(dog, 30, 0).y).toBeWithin(25, 32);
        expect(see(dog, -30, 0).y).toBeWithin(-32, -25);
        expect(see(dog, 0, 100).x).toBeCloseTo(0, 6);
        soldier.raw.isSpawned = dog.raw.isSpawned = false;
        run(0.1);
        expect(isUntouched(soldier.drawn) && isUntouched(dog.drawn)).toBe(true);
    });

    test('his legs work as hard as the ground wants it, and as usual where nobody moves him', () => {
        const soldier = createSoldier({ direction: 270 });
        const { ctx, run } = startMotion([soldier]);
        run(0.1);
        expect(soldier.drawn.stepPace).toBe(1);
        const slipping = Object.assign(new Traction(1, 1), { slip: 0.5 });
        ctx.traction.set(soldier.raw.id, slipping);
        run(0.1);
        expect(soldier.drawn.stepPace).toBe(1.5);
        ctx.traction.clear();
        run(0.1);
        expect(soldier.drawn.stepPace).toBe(1);
        ctx.traction.set(soldier.raw.id, slipping);
        run(0.1);
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        expect(soldier.drawn.stepPace).toBe(1);
    });

    test('a soldier goes down by whole pixels, and his body stays down there', () => {
        const soldier = createSoldier({}, 10, 12);
        const { run, dig } = startMotion([soldier]);
        dig(bowl(50, 380));
        let deepest = 0;
        run(1, 60, (frame) => {
            const { right, down, up } = getShift(soldier.drawn);
            expect(Math.abs(down - up - Math.round(down - up))).toBeLessThan(1e-9);
            expect(right).toBeCloseTo(0, 9);
            deepest = Math.max(deepest, down - up);
            soldier.raw.position.worldPosition = { ...middle, x: middle.x - 512 + Math.min(512, frame * 10) };
        });
        expect(deepest).toBeCloseTo(7, 1);
        soldier.raw.isSpawned = false;
        run(1);
        expect(getShift(soldier.drawn).down).toBeCloseTo(7, 1);
    });

    test('a model stands in the mud at the bottom of a crater and leans as a whole, the picture of the classic view does not', () => {
        const climbing = Object.assign(new Traction(1, 1), { trackL: 200, trackR: 200, slide: -10.4, slip: 0.5 });
        climbing.bed.slope = 0.5;
        const soldier = createSoldier({ direction: 270 });
        const { drawn, raw } = soldier;
        const { ctx, run, dig } = startMotion([soldier]);
        dig(() => -40, 0, 1);
        ctx.traction.set(raw.id, climbing);
        viewFrame.isSolid = true;
        run(0.5);
        expect(drawn.poseObj.position.x).toBeCloseTo(-10.4, 6);
        expect(drawn.rise).toBeWithin(-10, -5);
        expect(drawn.poseObj.position.y).toBeCloseTo(drawn.rise - 40, 6);
        expect(drawn.duck).toBeWithin(0.1, 0.25);
        const { x, z, angle } = getLean(drawn);
        expect(angle).toBeWithin(0.15, 0.62);
        expect(x).toBeCloseTo(Math.sin(angle), 6);
        expect(z).toBeCloseTo(0, 6);
        viewFrame.isSolid = false;
        run(0.1);
        expect(drawn.poseObj.quaternion.equals(new THREE.Quaternion())).toBe(true);
        viewFrame.isSolid = true;
        run(0.1);
        expect(getLean(drawn).angle).toBeGreaterThan(0.15);
        viewFrame.isSolid = false;
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        expect(isUntouched(drawn)).toBe(true);
        expect(drawn).toMatchObject({ rise: 0, duck: 0 });
    });
});

describe('driving', () => {
    test('lifts the nose at the start, dips it when braking and gets used to the speed', () => {
        const truck = createTank();
        const { run } = startMotion([truck]);
        // Facing 0 drives to -z.
        truck.raw.moveTrait.velocity = { x: 0, y: 0, z: -30 };
        run(0.15);
        expect(getLean(truck.drawn).z).toBeGreaterThan(0.02);
        run(2);
        expect(getLean(truck.drawn).angle * DEGREES).toBeLessThan(1.5);
        truck.raw.moveTrait.velocity = { x: 0, y: 0, z: 0 };
        run(0.15);
        expect(getLean(truck.drawn).z).toBeLessThan(-0.02);
        run(8);
        expect(isUntouched(truck.drawn)).toBe(true);
    });

    test('a turn in steps of the match is drawn in small ones', () => {
        const tank = createTank();
        const { run } = startMotion([tank]);
        const headings: number[] = [];
        run(0.6, 60, (frame) => {
            const forward = tank.drawn.lastDirection + (2 * Math.atan2(tank.drawn.poseObj.quaternion.y, tank.drawn.poseObj.quaternion.w)) * DEGREES;
            headings.push(forward);
            tank.raw.direction = tank.drawn.lastDirection = 8 * Math.floor(frame / 2);
        });
        const steps = headings.slice(1).map((heading, i) => heading - headings[i]);
        expect(Math.max(...steps)).toBeLessThan(6);
        expect(Math.min(...steps)).toBeGreaterThanOrEqual(-0.001);
    });
});

describe('water and air', () => {
    const sea = () => ({ terrainType: TerrainType.Water });

    test('ships roll with the waves, more in a storm, and nothing bobs on a beach', () => {
        const [ship, swimmer] = [createShip(), createSoldier({ zone: ZoneType.Water }, 14, 12)];
        const { ctx, run } = startMotion([ship, swimmer], sea);
        const getMost = () => {
            let most = 0;
            run(8, 30, () => most = Math.max(most, getLean(ship.drawn).angle));
            return most;
        };
        const calm = getMost();
        expect(calm).toBeWithin(0.002, 0.03);
        ctx.wind.x = 500;
        run(15, 20);
        expect(getMost()).toBeWithin(calm * 2, 0.2);
        const walker = createSoldier({ zone: ZoneType.Water });
        const beach = startMotion([walker], () => ({ terrainType: TerrainType.Shore }));
        beach.run(2, 30, () => expect(isUntouched(walker.drawn)).toBe(true));
    });

    test('a plane that the match turns flat banks into the curve and levels out again', () => {
        const plane = createPlane({ rules: { pitchAngle: 0 } });
        plane.raw.moveTrait.velocity = { x: 0, y: 0, z: -60 };
        const { run } = startMotion([plane]);
        let last = getLean(plane.drawn).angle;
        run(1, 60, (frame) => {
            const { angle } = getLean(plane.drawn);
            expect(Math.abs(angle - last) * DEGREES).toBeLessThan(3);
            last = angle;
            plane.raw.yaw = 3 * Math.floor(frame / 2);
            plane.drawn.tiltObj.rotation.set(0, plane.raw.yaw / DEGREES, 0, 'YXZ');
        });
        expect(last * DEGREES).toBeGreaterThan(10);
        run(3);
        expect(getLean(plane.drawn).angle * DEGREES).toBeLessThan(5);
    });

    test('a paratrooper swings by whole pixels and stands still after the landing', () => {
        const jumper = createSoldier({ stance: StanceType.Paradrop });
        const { run } = startMotion([jumper]);
        const ways = new Set<number>();
        run(3, 60, () => ways.add(Math.round(getShift(jumper.drawn).right * 1000) / 1000));
        expect([...ways].every(Number.isInteger)).toBe(true);
        expect(ways.size).toBeGreaterThan(3);
        jumper.raw.stance = StanceType.None;
        run(2);
        expect(isUntouched(jumper.drawn)).toBe(true);
    });
});

describe('what must not happen', () => {
    test('nothing moves that the player does not see', () => {
        const hidden: Record<string, TestUnit> = {
            cloaked: createTank({ cloakableTrait: { isCloaked: () => true } }),
            submerged: createShip({ submergibleTrait: { isSubmerged: () => true } }),
            'off the screen': createTank({ position: { worldPosition: placeAt(12 - 90, 12 + 90) } }),
        };
        const { motion, ctx, shroud, run } = startMotion(Object.values(hidden));
        const everyone = Object.entries(hidden);
        const provoke = () => {
            for (const [, { unit }] of everyone) {
                motion.fire(unit, cannon);
                motion.hit(unit, undefined, cannon, 90);
            }
            ctx.signals.blast.emit({ ...middle, power: 12, kind: 'nuke' });
            run(0.1);
        };
        provoke();
        for (const [name, { drawn }] of everyone) {
            expect({ name, untouched: isUntouched(drawn), flashes: drawn.flashes }).toEqual({ name, untouched: true, flashes: [] });
        }
        hidden.cloaked.raw.cloakableTrait = undefined;
        shroud.isDark = true;
        run(1);
        provoke();
        expect(isUntouched(hidden.cloaked.drawn)).toBe(true);
        shroud.isDark = false;
        run(1);
        provoke();
        expect(isUntouched(hidden.cloaked.drawn)).toBe(false);
    });

    test('a unit that dives or leaves the screen goes back to its place', () => {
        const ship = createShip();
        const { motion, run } = startMotion([ship], () => ({ terrainType: TerrainType.Water }));
        motion.fire(ship.unit, cannon);
        run(0.2);
        expect(isUntouched(ship.drawn)).toBe(false);
        ship.raw.submergibleTrait = { isSubmerged: () => true };
        run(0.5);
        expect(isUntouched(ship.drawn)).toBe(true);
    });

    test.each([
        ['the match view is closed', ({ system }: ReturnType<typeof startMotion>) => system.dispose()],
        ['the quality drops to the lowest level', () => getVisualQuality().setDeviceTier(EffectsQuality.Minimal)],
    ])('no pose is left behind when %s', (_, end) => {
        const units = [createTank(), createSoldier({}, 13, 12), createPlane({}, 11, 12), createCannon({}, 10, 10)];
        const dead = createSoldier({}, 12, 13);
        const stage = startMotion([...units, dead]);
        stage.dig(() => -40, 30);
        stage.run(0.5);
        expect(stage.waterline.count).toBe(1);
        expect([units[1], dead].map(({ drawn }) => Math.round(drawn.hidden))).toEqual([5, 5]);
        dead.raw.isSpawned = false;
        stage.run(0.05);
        expect(dead.drawn.hidden).toBe(0);
        for (const { unit } of units) {
            stage.motion.fire(unit, cannon);
            stage.motion.hit(unit, dead.unit, cannon, 90);
        }
        stage.run(0.03);
        expect([...units, dead].some(({ drawn }) => isUntouched(drawn))).toBe(false);
        end(stage);
        stage.run(0.1);
        for (const { drawn } of [...units, dead]) {
            expect(isUntouched(drawn)).toBe(true);
            expect(drawn.barrel?.position.length() ?? 0).toBe(0);
            expect(drawn.turretBarrel?.position.length() ?? 0).toBe(0);
            expect(drawn.flashes.at(-1) ?? 0).toBe(0);
            expect(drawn.hidden).toBe(0);
        }
        expect(stage.waterline.visible).toBe(false);
        if (stage.spawnListeners.size > 0) {
            getVisualQuality().setDeviceTier(EffectsQuality.High);
            stage.run(1);
            expect(isUntouched(units[0].drawn)).toBe(false);
        }
    });

    test('the lowest level moves nothing, but in the 3D view units stand in the craters there too', () => {
        getVisualQuality().setDeviceTier(EffectsQuality.Minimal);
        const tank = createTank(), { run, dig } = startMotion([tank]);
        dig(() => -60);
        run(1);
        expect(isUntouched(tank.drawn)).toBe(true);
        viewFrame.isSolid = true;
        run(1);
        viewFrame.isSolid = false;
        const { down, up } = getShift(tank.drawn);
        expect((down - up) * PIXEL_RISE).toBeCloseTo(60, 1);
        run(0.1);
        expect(isUntouched(tank.drawn)).toBe(true);
    });

    test('units without a picture, bare rules and odd weapons are taken as they are', () => {
        const bare = createTank({ rules: { strength: undefined, weight: undefined, speedType: undefined, locomotor: undefined }, turretTrait: undefined, moveTrait: undefined });
        delete bare.drawn.bodyVxlBuilder;
        const unseen = createTank({}, 13, 12);
        unseen.drawn = undefined;
        const { motion, events, run } = startMotion([bare, unseen]);
        for (const { unit } of [bare, unseen]) {
            for (const weapon of [undefined, {}, { rules: {} }, createWeapon({ damage: NaN })]) {
                events.dispatch({ type: EventType.WeaponFire, gameObject: unit, weapon } as any);
                events.dispatch({ type: EventType.InflictDamage, target: unit, damageHitPoints: 5 } as any);
                motion.hit(unit, unit, weapon, NaN);
            }
            events.dispatch({ type: EventType.ObjectDestroy, target: unit } as any);
            events.dispatch({ type: EventType.ObjectLiftOff, gameObject: unit } as any);
        }
        motion.crush(undefined);
        run(1);
        motion.fire(bare.unit, cannon);
        run(0.1);
        expect(isUntouched(bare.drawn)).toBe(false);
    });

    test('nothing moves while the match is paused', () => {
        const tank = createTank();
        const { motion, speed, run } = startMotion([tank]);
        motion.fire(tank.unit, cannon);
        run(0.05);
        const before = getLean(tank.drawn);
        speed.value = Number.EPSILON;
        run(1);
        expect(getLean(tank.drawn)).toEqual(before);
        speed.value = 2;
        run(0.05);
        expect(getLean(tank.drawn)).not.toEqual(before);
    });
});
