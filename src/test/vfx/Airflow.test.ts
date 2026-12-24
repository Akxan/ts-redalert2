import * as THREE from 'three';
import { describe, expect, test } from 'bun:test';
import { AirKind, type AirSource } from '@/engine/vfx/air/AirField';
import { Airflow } from '@/engine/vfx/traffic/Airflow';
import { Drive } from '@/engine/vfx/traffic/UnitProfile';
import { createAir, STEP } from './airFixture';

type Spin = { kind: 'spin'; part: number; axis: [number, number, number]; blades?: { radius: number } };
const spin = (part: number, axis: Spin['axis'], radius: number): Spin => ({ kind: 'spin', part, axis, blades: { radius } });
/** Where each part of these models lies, x to the front. */
const PLACES: Record<number, [number, number, number]> = { 1: [-150, 90, 0], 3: [0, 100, 130], 4: [0, 100, -130], 5: [60, 90, 120], 6: [60, 90, 220], 7: [60, 90, -120], 8: [60, 90, -220] };
/** A machine in the air, with a model that has these moving parts and engines. */
function createMachine(name: string, drive: Drive, anims: Record<string, Spin>, exhausts = 0) {
    const world = createAir(), figure = {
        model: { def: { anims } }, scale: 1, turn: new THREE.Quaternion(), place: new THREE.Vector3(),
        pose: { locate: (part: number, _at: unknown, target: THREE.Vector3) => target.set(...PLACES[part]) },
        count: () => exhausts, locate: (_name: string, target: THREE.Vector3, i: number) => !!target.set(-140, 40, i ? -20 : 20).add(figure.place),
    };
    const models = { find: () => figure }, view = { contains: () => true }, flow = new Airflow({ ...world.ctx, air: world.air, models, view } as any);
    const mover: any = {
        x: 0, y: 600, z: 0, vx: 0, vy: 0, vz: 0, dirX: 1, dirZ: 0, speed: 0, moving: false, revving: 0, traction: { effort: 0 },
        unit: { thing: { name }, profile: { drive, front: 160, rear: 160, side: 150, top: 110, middle: 60, heft: 0.6 } },
    };
    return {
        ...world, mover,
        /** @param speed World units per second along x */
        fly(seconds: number, speed: number): void {
            Object.assign(mover, { vx: speed, speed, moving: speed > 0 });
            world.run(seconds, () => {
                mover.x += speed * STEP;
                figure.place.set(mover.x, mover.y, mover.z);
                flow.update(mover);
            });
        },
        list(kind: AirKind): Readonly<AirSource>[] {
            const all: Readonly<AirSource>[] = [];
            world.air.forEachOf(kind, (source) => all.push(source));
            return all;
        },
    };
}
describe('machines in the air', () => {
    test('a helicopter has one rotor, not the one at its tail, also if it never lands', () => {
        for (const drive of [Drive.Rotor, Drive.None]) {
            const { fly, list } = createMachine('SHAD', drive, { tail: spin(1, [0, 0, -1], 40), rotor: spin(3, [0, -1, 0], 170) }, 4);
            fly(2, 0);
            expect(list(AirKind.Wash).map(({ x, y, z, radius }) => [x, y, z, radius])).toEqual([[0, 700, 130, 170]]);
            expect(list(AirKind.Jet)).toHaveLength(0);
        }
    });
    test('an Osprey keeps two rotors and two engines while it flies, frame after frame the same ones', () => {
        const { fly, list, air } = createMachine('ASW', Drive.Wings, { right: spin(3, [0, -1, 0], 61), left: spin(4, [0, -1, 0], 61) }, 2);
        fly(2, 900);
        const before = [...list(AirKind.Wash), ...list(AirKind.Jet)];
        expect([air.countOf(AirKind.Wash), air.countOf(AirKind.Jet), air.countOf(AirKind.Wake)]).toEqual([2, 2, 1]);
        fly(0.5, 900);
        expect([...list(AirKind.Wash), ...list(AirKind.Jet)].every((source, i) => source === before[i])).toBeTrue();
    });
    test('the air streams back from the propellers of a transport on both sides, and from those of an airship as long as it moves', () => {
        const propellers = { a: spin(5, [-1, 0, 0], 42), b: spin(6, [-1, 0, 0], 42), c: spin(7, [-1, 0, 0], 42), d: spin(8, [-1, 0, 0], 42) };
        const plane = createMachine('PDPLANE', Drive.Wings, propellers, 8);
        plane.fly(1, 800);
        expect(plane.list(AirKind.Jet).map(({ z }) => z).sort((a, b) => a - b)).toEqual([-220, -120, 120, 220]);
        expect(plane.list(AirKind.Jet).every(({ dirX, speed }) => dirX === -1 && speed > 700 && speed < 1200)).toBeTrue();
        const ship = createMachine('ZEP', Drive.None, { a: propellers.a, c: propellers.c });
        ship.fly(1, 200);
        expect(ship.air.countOf(AirKind.Jet)).toBe(2);
        ship.fly(4, 0);
        expect(ship.air.countOf(AirKind.Jet) + ship.air.countOf(AirKind.Wash)).toBe(0);
    });
    test('a jump jet stands on its gas and flies on its wings', () => {
        const { fly, list, air } = createMachine('ORCA', Drive.Jet, {}, 2);
        fly(1.5, 0);
        expect(list(AirKind.Wash)).toHaveLength(1);
        expect(air.countOf(AirKind.Jet)).toBe(0);
        fly(4, 1000);
        expect([air.countOf(AirKind.Wash), air.countOf(AirKind.Jet), air.countOf(AirKind.Wake)]).toEqual([0, 2, 1]);
        const [wake] = list(AirKind.Wake);
        expect(wake.span).toBeCloseTo((Math.PI / 4) * 300, 3);
        expect(wake.lift).toBeGreaterThan(0);
    });
});
