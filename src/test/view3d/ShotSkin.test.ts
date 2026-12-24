import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import type { Lamps } from '@/engine/view3d/light/Lamps';
import { Figure } from '@/engine/view3d/model/Figure';
import type { FigureField } from '@/engine/view3d/model/FigureField';
import type { LoadedModel, ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { findPersonScale } from '@/engine/view3d/things/proportions';
import { ShotSkin } from '@/engine/view3d/things/ShotSkin';
import { Wardrobe } from '@/engine/view3d/things/Skin';
import { getModel } from '../vfx/dollFixture';
import { createMachine } from '../vfx/pieceFixture';

const DT = 1 / 60;
const PLAYER = 0x2040ff;
const ROCKET = () => createMachine('DRAGON', [
    ['body', undefined, [0, 0, 0], { half: [20, 3, 3] }],
    ['flame', 'body', [-20, 0, 0], { half: [6, 2, 2], at: [-26, 0, 0] }],
]);

/** A shot that has just appeared and does not know its way yet. */
function launch(image: string, model?: LoadedModel, direction = 0) {
    const colors: (number | undefined)[] = [];
    const figures = { add: (_name: string, color?: number) => (colors.push(color), new Figure(model!, 1, 0)), remove: () => { }, team: () => 0 } as unknown as FigureField;
    const wardrobe = new Wardrobe(figures, { has: () => !!model } as unknown as ModelLibrary, {} as Lamps, { reliefAt: () => 0, waterAt: () => 0 },
        { press: () => { }, pressAlong: () => { } });
    const target = new THREE.Object3D(), vxlRotWrapper = new THREE.Object3D(), shadow = new THREE.Object3D();
    const shot = { id: 7, art: { imageName: image }, direction, velocity: new THREE.Vector3(), fromPlayer: { color: { asHex: () => PLAYER } } };
    const drawn = { gameObject: shot, vxlRotWrapper, blobShadow: { get3DObject: () => shadow }, get3DObject: () => target, getPosition: () => target.position };
    const skin = new ShotSkin(wardrobe, shot, drawn);
    let time = 0;
    /** @returns where its nose points */
    const pass = (seconds = DT) => {
        for (let left = seconds; left > 0.0001; left -= DT) {
            time += DT;
            target.position.addScaledVector(shot.velocity, DT * 15);
            skin.update({ time, dt: DT, tick: 0, progress: 0 });
        }
        return skin.model ? new THREE.Vector3(1, 0, 0).applyQuaternion(skin.model.turn) : new THREE.Vector3();
    };
    return { shot, target, vxlRotWrapper, shadow, skin, colors, pass };
}

describe('A shot of the 3D view', () => {
    test('leaves the barrel a little upwards and follows its way from then on', () => {
        // Directions of the match count clockwise from the top of the map.
        const { pass, shot } = launch('dragon', ROCKET(), 90), start = pass();
        expect(start.y).toBeCloseTo(Math.sin(0.22));
        expect(Math.abs(start.z)).toBeLessThan(0.001);
        shot.velocity.set(0, 0, 30);
        const early = pass(DT * 3);
        // It turns, it does not jump.
        expect(early.z).toBeGreaterThan(0.02);
        expect(early.z).toBeLessThan(0.8);
        expect(pass(1).z).toBeCloseTo(1, 2);
        shot.velocity.set(0, -30, 30);
        expect(pass(1).y).toBeCloseTo(-Math.SQRT1_2, 2);
    });

    test('is where the match has it, bare steel, and its fire is left to the effects', () => {
        const { pass, shot, skin, target, colors } = launch('DRAGON', ROCKET());
        shot.velocity.set(20, 5, 0);
        pass(0.5);
        const { place, pose } = skin.model!;
        expect(place.distanceTo(target.position)).toBeLessThan(0.001);
        expect(colors).toHaveLength(1);
        expect(colors[0]).not.toBe(PLAYER);
        const measure = (part: number) => {
            const [from, to] = [-30, -20].map((x) => {
                const point = new THREE.Vector3();
                pose.locate(part, [x, 0, 0], point);
                return point;
            });
            return from.distanceTo(to);
        };
        // A hidden part shrinks to a point.
        expect([measure(0), measure(1)]).toEqual([10, 0]);
    });

    test('takes the place of the picture, which stays if there is no model', () => {
        const rocket = launch('DRAGON', ROCKET());
        rocket.pass();
        expect([rocket.vxlRotWrapper.visible, rocket.shadow.visible]).toEqual([false, false]);
        const strange = launch('SOMETHING');
        strange.pass();
        expect(strange.skin.model).toBeUndefined();
        expect([strange.vxlRotWrapper.visible, strange.shadow.visible]).toEqual([true, true]);
    });

    test('stands upright if it is a missile that rises out of its silo', () => {
        const { pass, shot, skin } = launch('NKMSLUP', createMachine('NKMSLUP', [['body', undefined, [0, 0, 0], { half: [5, 60, 5] }]]));
        shot.velocity.set(0, 40, 0);
        pass(1);
        expect(skin.model!.turn.angleTo(new THREE.Quaternion())).toBeCloseTo(0);
    });

    test('is the dog itself while it leaps: in the colours of its player, and it does not dive head first', () => {
        const { pass, shot, skin, colors } = launch('DOGP', getModel('DOG'));
        shot.velocity.set(20, -20, 0);
        const nose = pass(1);
        expect(nose.y).toBeLessThan(-0.1);
        expect(nose.y).toBeGreaterThan(-0.45);
        expect(skin.model!.scale).toBeCloseTo(findPersonScale('DOG'));
        expect(colors).toEqual([PLAYER]);
    });
});
