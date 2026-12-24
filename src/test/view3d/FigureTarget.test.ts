import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { Figure } from '@/engine/view3d/model/Figure';
import { FigureTarget } from '@/engine/view3d/things/FigureTarget';
import { createMachine } from '../vfx/pieceFixture';

/** A tank that looks along +x: a hull, a turret on it and its barrel. */
const TANK = createMachine('TANK', [
    ['body', undefined, [0, 0, 0], { half: [100, 25, 50], at: [0, 30, 0] }],
    ['turret', 'body', [0, 55, 0], { half: [40, 15, 30], at: [0, 15, 0] }],
    ['barrel', 'turret', [40, 15, 0], { half: [60, 4, 4], at: [60, 0, 0] }],
]);
function setup() {
    const figure = new Figure(TANK, 1, 0), caster = new THREE.Raycaster(), target = new FigureTarget(() => figure);
    figure.isInView = true;
    /** Points at a place of the ground from straight above. */
    const point = (x: number, z: number) => {
        caster.set(new THREE.Vector3(x, 2000, z), new THREE.Vector3(0, -1, 0));
        return caster.intersectObject(target)[0]?.point.toArray().map(Math.round);
    };
    return { figure, target, caster, point };
}

describe('the mouse', () => {
    test('meets a thing where one sees it, and nothing beside it', () => {
        const { point } = setup();
        expect([point(90, 40), point(0, 0), point(90, 60), point(130, 0), point(130, 20)]).toEqual([[90, 55, 40], [0, 85, 0], undefined, [130, 74, 0], undefined]);
    });

    test('finds it wherever it stands, turned and larger than its model', () => {
        const { figure, point } = setup();
        figure.place.set(1000, 50, -600);
        figure.face(Math.PI / 2);
        figure.scale = 2;
        // Now it looks along -z.
        expect([point(1000, -600), point(1000, -600 - 280), point(1090, -600 + 190), point(1190, -600)]).toEqual([[1000, 220, -600], [1000, 198, -880], [1090, 160, -410], undefined]);
    });

    test('meets its parts where they are now', () => {
        const { figure, point } = setup();
        expect(point(0, -120)).toBeUndefined();
        figure.pose.turn(1, 0, 1, 0, Math.PI / 2);
        figure.pose.compute();
        expect([point(0, -120), point(130, 0)]).toEqual([[0, 74, -120], undefined]);
    });

    test('tells how far away it is, so that what stands in front wins', () => {
        const { figure, target, caster } = setup(), other = new Figure(TANK, 2, 0), behind = new FigureTarget(() => other);
        other.isInView = true;
        other.place.set(0, -400, 0);
        caster.set(new THREE.Vector3(0, 2000, 0), new THREE.Vector3(0, -1, 0));
        const meetings = caster.intersectObjects([behind, target]);
        expect(meetings.map(({ object }) => object)).toEqual([target, behind]);
        expect(meetings.map(({ distance }) => Math.round(distance))).toEqual([1915, 2315]);
        figure.isInView = false;
        expect(caster.intersectObjects([behind, target])).toHaveLength(1);
    });

    test('meets no model of a thing that has none yet', () => {
        const caster = new THREE.Raycaster(new THREE.Vector3(0, 2000, 0), new THREE.Vector3(0, -1, 0));
        expect(caster.intersectObject(new FigureTarget(() => undefined))).toEqual([]);
    });

    test('still meets the picture of a vehicle that has got a model', () => {
        const { target } = setup(), drawn = { get3DObject: () => wrap, modelTarget: undefined as unknown }, wrap = new THREE.Object3D();
        target.hangOn(drawn, true);
        expect([drawn.modelTarget, target.parent]).toEqual([target, wrap]);
        target.hangOn(drawn, false);
        expect([drawn.modelTarget, target.parent]).toEqual([undefined, null]);
    });
});
